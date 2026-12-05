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
  apiUrl: string;
}
