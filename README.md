# Phone Numbers Web

![CI](https://github.com/qsweber/phone-numbers-web/actions/workflows/production.yml/badge.svg)

This is the front-end for https://github.com/qsweber/phone-numbers. Enter a phone number and get a
memorable, alphanumeric representation of it.

Prod: https://phonenumbers.quinnweber.com/ (dev: https://phonenumbers-dev.quinnweber.com/)

Built with [Next.js](https://nextjs.org/) (App Router) as a fully static export, following the CI
and CDK patterns from [website-template](https://github.com/qsweber/website-template) (without the
Cognito/auth pieces).

## API

The site calls `GET /api/v1/match?value=<phone number>` on its own origin. The CloudFront
distribution sends `/api/*` to the phone-numbers API's execute-api endpoint, uncached, with a
CloudFront Function that strips the `/api` prefix (the API serves `/v1/...`). The endpoint's
hostname is `apiHostname` in `cdk/config/*.json` (the phone-numbers stack's `ApiURL` output, without
`https://` and `/v1`); update it there if the API is ever replaced.

The API has no CORS configuration, so the browser must always call it on the page's own origin.
For local development, `npm run dev` proxies `/api/*` to the dev site
(`https://phonenumbers-dev.quinnweber.com/api/*`; see `next.config.js`), so no setup is needed.

## Available Scripts

- `npm run dev`: run the app in development mode at http://localhost:3000
- `npm run build`: build and export the static site to `out/`
- `npm run lint`: run ESLint (with Prettier) across the project
- `npm test`: run the unit tests (Vitest, `lib/**/*.test.ts`)
- `npm run test:smoke`: run the Playwright smoke tests against `out/` (run `npm run build` first)

## Deployment

AWS CDK (`cdk/`) manages the S3 + CloudFront + Route 53 infrastructure and the site's files. The
stack serves the `phone-numbers-web-{dev,prod}-site` bucket through CloudFront at the hostname in
`cdk/config/*.json` (`siteDomain`). A `BucketDeployment` uploads the static export (`out/`) to the
bucket, deletes files that are no longer in the build, and invalidates CloudFront, all as part of
`cdk deploy`. Synth packages `out/`, so build the site first:

```bash
npm run build
cd cdk
npm install
npx cdk diff phone-numbers-web-dev        # or phone-numbers-web-prod
npx cdk deploy phone-numbers-web-dev
```

CI (`.github/workflows/ci.yml`) is a reusable workflow that lints/type-checks, builds the site, runs
Playwright smoke tests against the build, synthesizes the stacks, runs `cdk deploy` with the build,
and then checks the live site and the API (through the site's `/api/*`) respond.

- Pull requests to `main` deploy `phone-numbers-web-dev` and show a CDK diff for prod.
- Pushes to `main` deploy `phone-numbers-web-prod` and cut a GitHub release.
- Deploys to one environment never overlap: each workflow is in a `deploy-dev` / `deploy-prod`
  concurrency group with `cancel-in-progress: false`.

No AWS secrets are needed: workflows assume the `github-actions-deploy` IAM role via GitHub OIDC
(defined in [qsweber/infrastructure](https://github.com/qsweber/infrastructure)). The `dev` and
`prod` GitHub environments are used for the deploy job.
