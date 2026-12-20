// Downloads the site's content before each build into src/data/content.json, which
// src/config/site.ts reads. Sources, in order:
//
// 1. CONTENT_URL, or <SITE_URL>/content.json: the live Worker reads the visible projects straight
//    from the D1 database (worker/index.ts). Every build therefore shows the database as it is.
// 2. content/site.json in the R2 bucket: the snapshot written by Publish in /admin.
// 3. Neither exists yet: the placeholder projects in src/config/site.ts.
//
// If a source can't be reached on Cloudflare's build servers, the build stops, so the last good
// version stays live. On your own computer it keeps the last downloaded copy and warns.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const out = new URL('src/data/content.json', root);
const inCI = !!(process.env.WORKERS_CI || process.env.CI);
const SITE_URL = process.env.SITE_URL || 'https://rachita-portfolio.rachitasulabh-work.workers.dev';

async function mediaBase() {
  if (process.env.PUBLIC_MEDIA_BASE_URL) return process.env.PUBLIC_MEDIA_BASE_URL;
  const config = await readFile(new URL('src/config/site.ts', root), 'utf8');
  const m = config.match(/export const MEDIA_BASE_URL\s*=\s*['"]([^'"]+)['"]/);
  if (!m) throw new Error('MEDIA_BASE_URL not found in src/config/site.ts');
  return m[1];
}

/** The snapshot at url, or null when it isn't there (404, or a page that isn't a snapshot). Throws when unreachable. */
async function get(url) {
  const res = await fetch(`${url}?t=${Date.now()}`, { headers: { 'cache-control': 'no-cache' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  const data = await res.json().catch(() => null);
  return data && Array.isArray(data.projects) ? data : null;
}

async function main() {
  await mkdir(new URL('src/data/', root), { recursive: true });
  const sources = [
    process.env.CONTENT_URL || `${SITE_URL.replace(/\/$/, '')}/content.json`,
    `${(await mediaBase()).replace(/\/$/, '')}/content/site.json`,
  ];
  for (const url of sources) {
    let data;
    try {
      data = await get(url);
    } catch (e) {
      return fail(`could not read ${url}: ${e.message}`);
    }
    if (!data) continue;
    await writeFile(out, JSON.stringify(data));
    console.log(`[content] ${data.projects.length} projects from ${url}`);
    return;
  }
  await writeFile(out, JSON.stringify({ version: 1, projects: null }));
  console.log('[content] no content source yet: building with the placeholder projects');
}

async function fail(msg) {
  if (inCI) {
    console.error(`[content] ${msg}. Stopping the build so the live site stays as it is.`);
    process.exit(1);
  }
  console.warn(`[content] ${msg}. Using the last downloaded copy, or the placeholders.`);
}

await main();
