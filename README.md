# Rachita portfolio

Astro site for Rachita's videography portfolio. This first cut is the landing page:
full-screen muted video loops behind large titles, switching to the next film as each
scene passes the middle of the screen, then selected work, about and contact.

## Run it

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # static site in dist/, ready for Cloudflare Pages
```

Node 22 or newer.

## Swap in real content

Most of what the page says is in `src/config/site.ts`: name, intro line,
services, social links and the list of scroll scenes. Each scene names a
**media folder**; the page loads these files from it:

| File | What |
|---|---|
| `loop-1080.webm` / `loop-720.webm` | AV1 in WebM, no audio |
| `loop-1080.mp4` / `loop-720.mp4` | H.264 with faststart, no audio (Safari, older browsers) |
| `poster.jpg` / `poster.webp` | first frame, shown while loading and for reduced-motion or data-saver visitors |

Phones and windows up to 900px wide get the 720p files.

### Quick option: one MP4 per scene

Upload your MP4s to the bucket as they are and give each scene `video` (and optionally `poster`)
instead of `media`:

```ts
{ kind: 'intro', video: 'intro.mp4', title: site.intro.headline },
{ kind: 'project', video: 'monsoon.mp4', poster: 'monsoon.jpg', title: 'Monsoon Notes', category: 'Short film', year: '2025' },
```

Values are file names in the bucket (under `PUBLIC_MEDIA_BASE_URL`) or full `https://` URLs.
Every screen then gets that one file, so keep them small (under 10 MB). Moving a scene to an
encoded `media` folder later gives phones lighter 720p files and AV1.

### Encode a film with sound

`bash scripts/encode-film.sh path/to/film.mov my-film` keeps the full length and sound, and writes
`film-1080.mp4`, `film-720.mp4` and posters. Use the folder as `film` in a project's gallery.

### Encode a loop

Needs ffmpeg with libsvtav1 and libx264.

```bash
bash scripts/encode-loop.sh path/to/clip.mov monsoon-notes            # writes public/media/monsoon-notes/
bash scripts/encode-loop.sh path/to/clip.mov monsoon-notes out/        # or anywhere else
```

Keep loops 8 to 15 seconds (`LOOP_SECONDS=12` by default, `LOOP_START=00:01:12` to start later in the clip).

On Windows (PowerShell), install ffmpeg with `winget install Gyan.FFmpeg`, then:

```powershell
.\scripts\encode-loop.ps1 -Source "D:\Footage\monsoon.mov" -Name monsoon-notes -Start 00:01:12 -Seconds 10
```

It writes `media-out\monsoon-notes\`, ready to upload.

### Serve video from Cloudflare R2

1. Upload each folder to the R2 bucket (same folder names).
2. Connect the bucket to a custom domain such as `media.example.com`.
3. Add a CORS rule allowing the site's domain (GET, HEAD).
4. Set `PUBLIC_MEDIA_BASE_URL=https://media.example.com` in Cloudflare Pages
   (Settings, Environment variables) and redeploy. Locally, put it in `.env`.

The bucket address is set in `MEDIA_BASE_URL` in `src/config/site.ts`
(currently the r2.dev test address); `PUBLIC_MEDIA_BASE_URL` overrides it.
Media folder names in the config are paths inside the bucket, e.g. `homepage/1`.
`npm run media:placeholders` can still generate test loops into `public/media/`.

### Project pages

Each project's row of films comes from its `gallery` in `src/config/site.ts`. Projects one to
three read the bucket's `projects/1/`, `projects/2/` and `projects/3/` folders (files named `1.mov`,
`2.mov`, ... in order); `.jpg`/`.png`/`.webp` files show as photos. Give each folder's picture shape
(e.g. `'3 / 2'`) so nothing is cropped. Projects without a `gallery` show placeholder clips.

## The home page on each screen size

- **Computers:** hovering a title changes the project (`src/components/ProjectsList.astro`).
- **iPad-size screens** (701 to 1024px wide, or any larger touch screen): scrolling changes the project,
  and so does hovering when there is a mouse (a small laptop window).
- **Phones** (up to 700px wide, or a phone on its side): clips stacked on white
  (`src/components/PhoneProjects.astro`). The one in the top spot plays by itself, in colour, and scrolling
  brings the next one up; the rest are black and white. iPhones in Low Power Mode refuse to start videos,
  so there the same MP4 is shown as a moving picture, which Safari allows.

## How the scroll switch works

`src/components/VideoScenes.astro`: one fixed `<video>` per scene stacked behind the
page. An `IntersectionObserver` with `rootMargin: -50% 0px -50% 0px` marks the scene
that covers the centre line of the screen as current; its video fades in and plays,
the next scene's video is preloaded, and others are paused. Videos get their
`<source>` tags only when they are current or next, so the rest cost nothing.
Playback pauses when the scenes are scrolled away or the tab is hidden.

## Deploy (Cloudflare Workers)

`wrangler.jsonc` serves `dist/` as static assets. In the Cloudflare dashboard:
Compute > Workers & Pages > Create application > Import a repository, pick this repo, set
build command `npm run build`, deploy command `npx wrangler deploy`, then Save and Deploy.
Every push to `main` redeploys. Node version comes from `.node-version`.

## Projects come from the content admin

Projects, their videos and pictures, their order and whether they show, and the About page's bio,
email and photo live in the D1 database and are managed at `/admin` (see [ADMIN.md](ADMIN.md) for setup). The live Worker serves the
visible projects at `/content.json`, straight from the database, and `npm run build` downloads it
first (`scripts/fetch-content.mjs`), so every build shows the database as it is. Publish in
/admin triggers that build. Until the database is reachable, the projects in `src/config/site.ts`
are used.
