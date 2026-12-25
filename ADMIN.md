# Content admin: setup

`/admin` is where projects, videos, pictures and the About page are managed. Projects, their order and the About page's text live in a
Cloudflare D1 database, files live in the R2 bucket, and **Publish** rebuilds the site from them.

```
Admin page ──► Worker API (/api/*) ──► D1 database (projects, media)
     │                 │
     │ files           ├─► R2: content/site.json (snapshot) ──► Workers Builds ──► live site
     ▼                 └─► GitHub Action: encodes each uploaded video, writes media/<id>/ to R2
R2: uploads/<id>/source.mov
```

The site is built from the database: the live Worker serves the visible projects at
`/content.json` and every build reads it. Until these steps are done, the site uses the projects
and About text in `src/config/site.ts`.
Every step is in the Cloudflare dashboard (dash.cloudflare.com) or GitHub, plus a few commands run
in this folder after `npx wrangler login`.

## 1. Database

Done: the database exists and its id is in `wrangler.jsonc`. To create the tables and load the
starting projects, either run `npm run db:migrate`, or paste `setup/d1-console.sql` into
Storage & Databases > D1 > portfolio > Console (it has no comments, which the Console rejects).

## 2. R2 bucket

The bucket is `rach-portfolio` (already set in `wrangler.jsonc`).

1. R2 Object Storage > Manage API tokens > Create API token: permission **Object Read & Write**,
   applied to this bucket only. Keep the Access Key ID and Secret Access Key, and note the account ID
   shown on the R2 overview page.
2. The bucket > Settings > CORS policy > Add, so browsers can upload straight to it:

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
   sent by email). If it isn't offered, add it first under Zero Trust > Integrations > Identity
   providers, then tick it in the application's Authentication tab.
4. Save, then copy the **Application Audience (AUD) tag** from the application's overview, and the
   team domain from Zero Trust > Settings (e.g. `rachita.cloudflareaccess.com`).
5. In `wrangler.jsonc`, fill `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`. Add `ADMIN_EMAILS` (the same
   emails, comma-separated) as a Worker secret, so the addresses stay out of this public repo.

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
npx wrangler secret put ADMIN_EMAILS             # from step 3
```

Commit the `wrangler.jsonc` changes and push to `main`; the site redeploys with the admin enabled.
Open `/admin/`, sign in with the email code, and press **Publish** once to switch the site from the
placeholders to the database.

## Using it

- **New project** adds a hidden project at the top of the list.
- Drag rows (or use the arrows) to set the order of the Works list (the home page). **Show** puts a
  project on the site. The first tag is the location shown on the Works list.
- While the scenes landing page is switched off (`LANDING` in `src/config/site.ts`), the **Home**
  switch and "Landing page order" are hidden; they come back if it is switched on again.
- **Cover video** has its own upload. The GitHub Action cuts it to a loop from the chosen start time
  and length, without sound. It replaces the current cover once it is ready.
- **Videos and pictures** is the project page's row. Videos (MP4 or MOV, up to 5 GB) keep their full
  length and their sound; the GitHub Action makes 1080p and 720p copies, which takes longer for long
  videos, and the tile says Processing until then. Pictures are resized in the browser and are ready
  at once.
- Each tile in the row has a caption, an "In the row" switch and Delete. A visible project needs a
  ready video for its cover; until a cover is uploaded, a video from the row stands in.
- **About** (under Pages) holds the About page's bio, contact email and background photo. An empty line
  in the bio starts a new paragraph. A new photo is resized in the browser into `about/<id>/` in R2 and
  is centred on screen; **Use the original photo** goes back to the one in `public/about/`. Replaced
  photos stay in R2. Anything not edited yet comes from `aboutDefaults` in `src/config/site.ts`.
- Edits save as you go, but the public site changes only on **Publish** (about two minutes).
  Every publish also keeps a dated copy in `content/history/` in R2.

## Running it locally

```bash
printf 'DEV_AUTH_BYPASS=1\n' > .dev.vars   # skips the login, only on localhost
npm run db:migrate:local
npm run worker:dev                          # http://localhost:8787/admin/
```

Uploads need the R2 keys in `.dev.vars` too; local publishes write to a local copy of the bucket.
