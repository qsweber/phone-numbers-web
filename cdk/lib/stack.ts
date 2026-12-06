import { App, CfnOutput, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { CfnBucket, CfnBucketPolicy } from "aws-cdk-lib/aws-s3";
import { CfnDistribution, CfnFunction } from "aws-cdk-lib/aws-cloudfront";
import { StringParameter } from "aws-cdk-lib/aws-ssm";
import { CfnRecordSet } from "aws-cdk-lib/aws-route53";
import { Construct } from "constructs";
import { EnvConfig } from "./config";

// IDs of AWS-managed CloudFront policies.
const managedCachePolicyCachingDisabled =
  "4135ea2d-6df8-44a3-9df3-4b5a84be39ad";
const managedOriginRequestPolicyAllViewerExceptHostHeader =
  "b689b0a8-53d0-40ab-baf2-68738e2966ac";

export class PhoneNumbersWebStack extends Stack {
  constructor(scope: App, id: string, cfg: EnvConfig, props: StackProps) {
    super(scope, id, props);

    const originId = `S3-Website-${cfg.bucketName}.s3-website-${cfg.region}.amazonaws.com`;

    const bucket = new CfnBucket(this, "Bucket", {
      bucketName: cfg.bucketName,
      versioningConfiguration: {
        status: "Enabled",
      },
      bucketEncryption: {
        serverSideEncryptionConfiguration: [
          {
            serverSideEncryptionByDefault: {
              sseAlgorithm: "AES256",
            },
          },
        ],
      },
      websiteConfiguration: {
        indexDocument: "index.html",
        errorDocument: "index.html",
      },
      ownershipControls: {
        rules: [{ objectOwnership: "ObjectWriter" }],
      },
      publicAccessBlockConfiguration: {
        blockPublicAcls: false,
        ignorePublicAcls: false,
        blockPublicPolicy: false,
        restrictPublicBuckets: false,
      },
    });
    bucket.applyRemovalPolicy(RemovalPolicy.RETAIN);

    const bucketPolicy = new CfnBucketPolicy(this, "BucketPolicy", {
      bucket: bucket.ref,
      policyDocument: {
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Principal: "*",
            Action: ["s3:GetObject"],
            Resource: [`arn:aws:s3:::${cfg.bucketName}/*`],
          },
        ],
      },
    });
    bucketPolicy.addDependency(bucket);

    // The phone-numbers API (qsweber/phone-numbers) is served at its execute-api endpoint. Its
    // hostname is read from SSM when this stack deploys, so redeploy this stack if the API is
    // ever replaced.
    const apiOriginId = "PhoneNumbersApi";
    const apiHostname = StringParameter.valueForStringParameter(
      this,
      cfg.apiHostnameParameter,
    );

    // The API serves /v1/...; strip the /api prefix the site uses for it. The /api/* behaviour
    // is the only one using this function, so every URI it sees starts with "/api/".
    const stripApiPrefix = new CfnFunction(this, "StripApiPrefixFunction", {
      name: `phone-numbers-web-${cfg.env}-strip-api-prefix`,
      autoPublish: true,
      functionConfig: {
        comment: "Strips the /api prefix before requests reach the API origin",
        runtime: "cloudfront-js-2.0",
      },
      functionCode: [
        "function handler(event) {",
        "  var request = event.request;",
        '  request.uri = request.uri.substring("/api".length);',
        "  return request;",
        "}",
      ].join("\n"),
    });

    const distribution = new CfnDistribution(this, "Distribution", {
      distributionConfig: {
        enabled: true,
        aliases: [cfg.siteDomain],
        defaultRootObject: "index.html",
        ipv6Enabled: true,
        comment: "",
        priceClass: "PriceClass_All",
        httpVersion: "http2",
        origins: [
          {
            id: originId,
            domainName: `${cfg.bucketName}.s3-website-${cfg.region}.amazonaws.com`,
            customOriginConfig: {
              httpPort: 80,
              httpsPort: 443,
              originProtocolPolicy: "http-only",
              originSslProtocols: ["TLSv1", "TLSv1.1", "TLSv1.2"],
            },
          },
          {
            id: apiOriginId,
            domainName: apiHostname,
            customOriginConfig: {
              httpsPort: 443,
              originProtocolPolicy: "https-only",
              originSslProtocols: ["TLSv1.2"],
            },
          },
        ],
        // /api/* goes to the API, uncached. The managed AllViewerExceptHostHeader policy forwards
        // the query string and headers but not Host: API Gateway needs its own hostname there.
        cacheBehaviors: [
          {
            pathPattern: "/api/*",
            targetOriginId: apiOriginId,
            viewerProtocolPolicy: "redirect-to-https",
            allowedMethods: ["GET", "HEAD", "OPTIONS"],
            cachedMethods: ["GET", "HEAD"],
            compress: true,
            cachePolicyId: managedCachePolicyCachingDisabled,
            originRequestPolicyId:
              managedOriginRequestPolicyAllViewerExceptHostHeader,
            functionAssociations: [
              {
                eventType: "viewer-request",
                functionArn: stripApiPrefix.attrFunctionArn,
              },
            ],
          },
        ],
        defaultCacheBehavior: {
          targetOriginId: originId,
          viewerProtocolPolicy: "redirect-to-https",
          allowedMethods: ["GET", "HEAD"],
          cachedMethods: ["GET", "HEAD"],
          compress: true,
          minTtl: 31536000,
          defaultTtl: 31536000,
          maxTtl: 31536000,
          forwardedValues: {
            queryString: false,
            cookies: {
              forward: "none",
            },
          },
        },
        restrictions: {
          geoRestriction: {
            restrictionType: "none",
          },
        },
        viewerCertificate: {
          acmCertificateArn: cfg.certificateArn,
          sslSupportMethod: "sni-only",
          minimumProtocolVersion: "TLSv1.2_2021",
        },
      },
    });

    distribution.applyRemovalPolicy(RemovalPolicy.RETAIN);
    distribution.addDependency(bucket);

    const cnameRecord = new CfnRecordSet(this, "CNameRecord", {
      name: cfg.siteDomain,
      type: "CNAME",
      hostedZoneId: cfg.zoneId,
      ttl: "3600",
      resourceRecords: [distribution.attrDomainName],
    });
    cnameRecord.applyRemovalPolicy(RemovalPolicy.RETAIN);
    cnameRecord.addDependency(distribution);

    new CfnOutput(this, "DistributionId", { value: distribution.ref });
    new CfnOutput(this, "SiteUrl", { value: `https://${cfg.siteDomain}` });
    new CfnOutput(this, "S3BucketUri", { value: `s3://${cfg.bucketName}` });
    new CfnOutput(this, "ApiUrl", {
      value: `https://${cfg.siteDomain}/api/v1`,
    });
  }
}
