// Downloads the published content snapshot (content/site.json in the R2 bucket) before each build,
// into src/data/content.json, which src/config/site.ts reads.
//
// - Not published yet (404): the site builds with the placeholder projects in src/config/site.ts.
// - Download fails on Cloudflare's build servers: the build stops, so the last good version stays live.
// - Download fails on your own computer: keeps the last downloaded copy (or the placeholders) and warns.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const out = new URL('src/data/content.json', root);
const inCI = !!(process.env.WORKERS_CI || process.env.CI);

async function mediaBase() {
  if (process.env.PUBLIC_MEDIA_BASE_URL) return process.env.PUBLIC_MEDIA_BASE_URL;
  const config = await readFile(new URL('src/config/site.ts', root), 'utf8');
  const m = config.match(/export const MEDIA_BASE_URL\s*=\s*['"]([^'"]+)['"]/);
  if (!m) throw new Error('MEDIA_BASE_URL not found in src/config/site.ts');
  return m[1];
}

async function main() {
  const url = `${(await mediaBase()).replace(/\/$/, '')}/content/site.json`;
  await mkdir(new URL('src/data/', root), { recursive: true });
  let res;
  try {
    res = await fetch(`${url}?t=${Date.now()}`, { headers: { 'cache-control': 'no-cache' } });
  } catch (e) {
    return fail(`could not reach ${url}: ${e.message}`);
  }
  if (res.status === 404) {
    await writeFile(out, JSON.stringify({ version: 1, projects: null }));
    console.log('[content] nothing published yet: building with the placeholder projects');
    return;
  }
  if (!res.ok) return fail(`${url} answered ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data.projects)) return fail(`${url} is not a content snapshot`);
  await writeFile(out, JSON.stringify(data));
  console.log(`[content] ${data.projects.length} projects, published ${data.generated_at}`);
}

async function fail(msg) {
  if (inCI) {
    console.error(`[content] ${msg}. Stopping the build so the live site stays as it is.`);
    process.exit(1);
  }
  console.warn(`[content] ${msg}. Using the last downloaded copy, or the placeholders.`);
}

await main();
