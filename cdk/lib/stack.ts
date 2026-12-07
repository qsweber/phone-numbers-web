import { App, CfnOutput, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import * as path from "path";
import {
  Bucket,
  BucketAccessControl,
  CfnBucket,
  CfnBucketPolicy,
} from "aws-cdk-lib/aws-s3";
import {
  CachePolicy,
  CfnDistribution,
  CfnFunction,
  Distribution,
  OriginRequestPolicy,
} from "aws-cdk-lib/aws-cloudfront";
import { BucketDeployment, Source } from "aws-cdk-lib/aws-s3-deployment";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { CfnRecordSet } from "aws-cdk-lib/aws-route53";
import { Construct } from "constructs";
import { EnvConfig } from "./config";

export class PhoneNumbersWebStack extends Stack {
  constructor(scope: App, id: string, cfg: EnvConfig, props: StackProps) {
    super(scope, id, props);

    const siteOriginId = "site";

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

    // The phone-numbers API (qsweber/phone-numbers) is served at its execute-api endpoint.
    const apiOriginId = "phone-numbers-api";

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
            id: siteOriginId,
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
            domainName: cfg.apiHostname,
            customOriginConfig: {
              httpsPort: 443,
              originProtocolPolicy: "https-only",
              originSslProtocols: ["TLSv1.2"],
            },
          },
        ],
        // Path-based routing (CloudFront calls these cache behaviors): /api/* goes to the API,
        // uncached, and every other path falls through to defaultCacheBehavior (the S3 site). The
        // AllViewerExceptHostHeader policy forwards the query string and headers but not Host:
        // API Gateway needs its own hostname there.
        cacheBehaviors: [
          {
            pathPattern: "/api/*",
            targetOriginId: apiOriginId,
            viewerProtocolPolicy: "redirect-to-https",
            allowedMethods: ["GET", "HEAD", "OPTIONS"],
            cachedMethods: ["GET", "HEAD"],
            compress: true,
            cachePolicyId: CachePolicy.CACHING_DISABLED.cachePolicyId,
            originRequestPolicyId:
              OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER
                .originRequestPolicyId,
            functionAssociations: [
              {
                eventType: "viewer-request",
                functionArn: stripApiPrefix.attrFunctionArn,
              },
            ],
          },
        ],
        defaultCacheBehavior: {
          targetOriginId: siteOriginId,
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

    // Uploads the static export (out/, built by `npm run build` before synth) to the bucket,
    // deleting files that are no longer in the build, then invalidates the distribution and waits
    // for the invalidation to finish.
    new BucketDeployment(this, "SiteDeployment", {
      sources: [Source.asset(path.join(__dirname, "../../out"))],
      destinationBucket: Bucket.fromBucketName(
        this,
        "SiteBucket",
        bucket.ref,
      ),
      accessControl: BucketAccessControl.PUBLIC_READ,
      prune: true,
      distribution: Distribution.fromDistributionAttributes(
        this,
        "SiteDistribution",
        {
          distributionId: distribution.ref,
          domainName: distribution.attrDomainName,
        },
      ),
      distributionPaths: ["/*"],
      // The deployment's Lambda logs here rather than to the automatic /aws/lambda/<function>
      // group, which never expires.
      logGroup: new LogGroup(this, "SiteDeploymentLogs", {
        logGroupName: `/phone-numbers-web-${cfg.env}/site-deployment`,
        retention: RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
    });

    new CfnOutput(this, "DistributionId", { value: distribution.ref });
    new CfnOutput(this, "SiteUrl", { value: `https://${cfg.siteDomain}` });
    new CfnOutput(this, "S3BucketUri", { value: `s3://${cfg.bucketName}` });
    new CfnOutput(this, "ApiUrl", {
      value: `https://${cfg.siteDomain}/api/v1`,
    });
  }
}
