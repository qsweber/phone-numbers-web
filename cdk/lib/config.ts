export interface EnvConfig {
  env: string;
  account: string;
  region: string;
  // S3 bucket holding the static site, named {repo}-{env}-site.
  bucketName: string;
  // Hostname the site is served at through CloudFront.
  siteDomain: string;
  zoneId: string;
  certificateArn: string;
  // SSM parameter holding the hostname of the phone-numbers API's execute-api endpoint, written by
  // the phone-numbers stack. CloudFront proxies /api/* to that host.
  apiHostnameParameter: string;
}
