# Content admin: setup

`/admin` is where projects, videos and pictures are managed. Projects and their order live in a
Cloudflare D1 database, files live in the R2 bucket, and **Publish** rebuilds the site from them.

```
Admin page ──► Worker API (/api/*) ──► D1 database (projects, media)
     │                 │
     │ files           ├─► R2: content/site.json (snapshot) ──► Workers Builds ──► live site
     ▼                 └─► GitHub Action: encodes each uploaded video, writes media/<id>/ to R2
R2: uploads/<id>/source.mov
```

Until these steps are done, the site keeps showing the placeholder projects in `src/config/site.ts`.
Every step is in the Cloudflare dashboard (dash.cloudflare.com) or GitHub, plus a few commands run
in this folder after `npx wrangler login`.

## 1. Database

```bash
npx wrangler d1 create portfolio
```

Copy the `database_id` it prints into `wrangler.jsonc` (replacing the zeros), then create the tables
and load the six placeholder projects:

```bash
npm run db:migrate
```

## 2. R2 bucket

1. In `wrangler.jsonc`, set `bucket_name` and `R2_BUCKET_NAME` to the bucket's real name
   (R2 Object Storage > Overview).
2. R2 Object Storage > Manage API tokens > Create API token: permission **Object Read & Write**,
   applied to this bucket only. Keep the Access Key ID and Secret Access Key, and note the account ID
   shown on the R2 overview page.
3. The bucket > Settings > CORS policy > Add, so browsers can upload straight to it:

```json
[
  {
    "AllowedOrigins": ["https://rachita-portfolio.rachitasulabh-work.workers.dev", "http://localhost:8787"],
    "AllowedMethods": ["GET", "HEAD", "PUT"],
    "AllowedHeaders": ["content-type"],
    "MaxAgeSeconds": 3600
  }
]
```

Add the real domain to `AllowedOrigins` once it is bought.

## 3. Login (Cloudflare Access, free up to 50 people)

1. Zero Trust > Access > Applications > Add an application > **Self-hosted**.
2. Name it "Portfolio admin". Add two public hostnames, both on
   `rachita-portfolio.rachitasulabh-work.workers.dev`: one with path `admin`, one with path `api/*`.
   (Not the Worker's own Access tab: that would lock the whole site.)
3. Policy: Allow, Include > Emails > the addresses that may edit. Login method: One-time PIN (a code
   sent by email).
4. Save, then copy the **Application Audience (AUD) tag** from the application's overview, and the
   team domain from Zero Trust > Settings (e.g. `rachita.cloudflareaccess.com`).
5. In `wrangler.jsonc`, fill `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, and `ADMIN_EMAILS` (the same emails,
   comma-separated).

## 4. Rebuild on Publish

Workers & Pages > rachita-portfolio > Settings > Builds > Deploy hooks > Create: branch `main`.
Copy the URL for the next step.

## 5. Video processing (GitHub Action, free on this public repo)

1. GitHub > Settings > Developer settings > Fine-grained tokens > Generate: repository access
   **only `rachita-portfolio`**, permission **Contents: Read and write** (needed to start a workflow
   with `repository_dispatch`). Expiry up to a year; renew it when it runs out.
2. Make a random callback secret, e.g. `openssl rand -hex 32`.
3. This repo > Settings > Secrets and variables > Actions > New repository secret, one each:
   `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`,
   `PROCESS_CALLBACK_URL` = `https://rachita-portfolio.rachitasulabh-work.workers.dev/hooks/processed`,
   `PROCESS_CALLBACK_SECRET` = the random secret.

## 6. Worker secrets

```bash
npx wrangler secret put R2_ACCOUNT_ID
npx wrangler secret put R2_ACCESS_KEY_ID
npx wrangler secret put R2_SECRET_ACCESS_KEY
npx wrangler secret put GITHUB_TOKEN             # the fine-grained token from step 5
npx wrangler secret put PROCESS_CALLBACK_SECRET  # the same random secret as in GitHub
npx wrangler secret put DEPLOY_HOOK_URL          # from step 4
```

Commit the `wrangler.jsonc` changes and push to `main`; the site redeploys with the admin enabled.
Open `/admin/`, sign in with the email code, and press **Publish** once to switch the site from the
placeholders to the database.

## Using it

- **New project** adds a hidden project at the top of the list.
- Drag rows (or use the arrows) to set the Projects page order. **Show** puts a project on the site;
  **Home** gives it a full-screen landing scene, ordered in "Landing page order".
- Drop videos and pictures on a project. Videos (MP4 or MOV, up to 5 GB) are cut to a loop from the
  chosen start time and length and encoded by the GitHub Action, which takes a few minutes; the tile
  says Processing until then. Pictures are resized in the browser and are ready at once.
- Each tile has a caption, an "In the row" switch, Make cover (videos), and Delete. A visible project
  needs one ready video as its cover.
- Edits save as you go, but the public site changes only on **Publish** (about two minutes).
  Every publish also keeps a dated copy in `content/history/` in R2.

## Running it locally

```bash
printf 'DEV_AUTH_BYPASS=1\n' > .dev.vars   # skips the login, only on localhost
npm run db:migrate:local
npm run worker:dev                          # http://localhost:8787/admin/
```

Uploads need the R2 keys in `.dev.vars` too; local publishes write to a local copy of the bucket.
