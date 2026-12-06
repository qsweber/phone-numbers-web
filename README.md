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
hostname is read at deploy time from the SSM parameter that the phone-numbers stack writes
(`apiHostnameParameter` in `cdk/config/*.json`, e.g. `/phone-numbers/prod/api-hostname`), so if the
API is ever replaced, redeploy this stack to pick up the new hostname.

For local development, point the client at the dev site's proxy (the API allows any origin) by
creating `.env.local`:

```
NEXT_PUBLIC_API_URL=https://phonenumbers-dev.quinnweber.com/api/v1
```

## Available Scripts

- `npm run dev`: run the app in development mode at http://localhost:3000
- `npm run build`: build and export the static site to `out/`
- `npm run lint`: run ESLint (with Prettier) across the project
- `npm test`: run the unit tests (Vitest, `lib/**/*.test.ts`)
- `npm run test:smoke`: run the Playwright smoke tests against `out/` (run `npm run build` first)

## Deployment

AWS CDK (`cdk/`) manages the S3 + CloudFront + Route 53 infrastructure. The phone-numbers stack
must be deployed first in each environment, since this stack reads the API hostname it publishes. The site is built into the
`phone-numbers-web-{dev,prod}-site` bucket and served by CloudFront at the hostname in
`cdk/config/*.json` (`siteDomain`). To work with it locally:

```bash
cd cdk
npm install
npx cdk diff phone-numbers-web-dev        # or phone-numbers-web-prod
npx cdk deploy phone-numbers-web-dev
```

CI (`.github/workflows/ci.yml`) is a reusable workflow that lints/type-checks, runs `cdk deploy`,
builds the site, runs Playwright smoke tests, syncs `out/` to S3,
invalidates CloudFront, and then checks the live site and the API (through the site's `/api/*`)
respond.

- Pull requests to `main` deploy `phone-numbers-web-dev` and show a CDK diff for prod.
- Pushes to `main` deploy `phone-numbers-web-prod` and cut a GitHub release.
- Deploys to one environment never overlap: each workflow is in a `deploy-dev` / `deploy-prod`
  concurrency group with `cancel-in-progress: false`.

No AWS secrets are needed: workflows assume the `github-actions-deploy` IAM role via GitHub OIDC
(defined in [qsweber/infrastructure](https://github.com/qsweber/infrastructure)). The `dev` and
`prod` GitHub environments are used for the deploy job.
