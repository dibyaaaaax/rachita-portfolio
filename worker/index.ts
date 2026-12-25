/**
 * The site's Worker. Static pages are served from dist/ without running this code; only
 * /api/* (the admin page's API, behind Cloudflare Access) and /hooks/* (the video processing
 * callback, behind a shared secret) come here.
 */
import { AwsClient } from 'aws4fetch';
import { createRemoteJWKSet, jwtVerify } from 'jose';

export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  MEDIA: R2Bucket;
  MEDIA_BASE_URL: string;
  R2_BUCKET_NAME: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  ADMIN_EMAILS?: string;
  GITHUB_REPO: string;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  GITHUB_TOKEN?: string;
  PROCESS_CALLBACK_SECRET?: string;
  DEPLOY_HOOK_URL?: string;
  /** Only in .dev.vars, and only honoured on localhost: skips the login check for `wrangler dev`. */
  DEV_AUTH_BYPASS?: string;
}

type Row = Record<string, unknown>;

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const now = () => new Date().toISOString();
const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 20);

export function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'project'
  );
}

// ---------------------------------------------------------------- login

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

/** Returns the signed-in email, or throws 401/403. Cloudflare Access puts a signed token on every request it lets through. */
async function requireAdmin(req: Request, env: Env): Promise<string> {
  const url = new URL(req.url);
  if (env.DEV_AUTH_BYPASS === '1' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')) return 'dev@localhost';

  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) throw new HttpError(503, 'Login is not set up yet (ACCESS_TEAM_DOMAIN / ACCESS_AUD).');
  const token = req.headers.get('cf-access-jwt-assertion');
  if (!token) throw new HttpError(401, 'Not signed in.');
  const issuer = `https://${env.ACCESS_TEAM_DOMAIN.replace(/^https?:\/\//, '').replace(/\/$/, '')}`;
  jwks ??= createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
  let email: string | undefined;
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer, audience: env.ACCESS_AUD });
    email = typeof payload.email === 'string' ? payload.email.toLowerCase() : undefined;
  } catch {
    throw new HttpError(401, 'Login expired. Reload the page.');
  }
  const allowed = (env.ADMIN_EMAILS ?? "").split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!email || (allowed.length && !allowed.includes(email))) throw new HttpError(403, 'This account cannot edit the site.');
  return email;
}

// ---------------------------------------------------------------- data helpers

/** Longest project description; the project page's Info panel is laid out to fit this (same limit in src/pages/admin). */
const DESCRIPTION_MAX = 1000;

const PROJECT_FIELDS = ['title', 'slug', 'year', 'category', 'tags', 'description', 'cover_media_id', 'featured', 'visible'] as const;
const MEDIA_FIELDS = ['caption', 'alt', 'in_gallery'] as const;

function parseProject(p: Row): Row & { tags: string[]; featured: boolean; visible: boolean } {
  return { ...p, tags: JSON.parse(String(p.tags || '[]')), featured: !!p.featured, visible: !!p.visible };
}
function parseMedia(m: Row): Row {
  return { ...m, in_gallery: !!m.in_gallery };
}

type ProjectWithMedia = Row & { tags: string[]; featured: boolean; visible: boolean; media: Row[] };

async function listAll(env: Env): Promise<ProjectWithMedia[]> {
  const [projects, media] = await env.DB.batch([
    env.DB.prepare('SELECT * FROM projects ORDER BY sort_order, created_at'),
    env.DB.prepare('SELECT * FROM media ORDER BY sort_order, created_at'),
  ]);
  const byProject = new Map<string, Row[]>();
  for (const m of media.results as Row[]) {
    const list = byProject.get(String(m.project_id)) ?? [];
    list.push(parseMedia(m));
    byProject.set(String(m.project_id), list);
  }
  return (projects.results as Row[]).map((p) => ({ ...parseProject(p), media: byProject.get(String(p.id)) ?? [] }) as ProjectWithMedia);
}

async function getProject(env: Env, id: string) {
  const p = await env.DB.prepare('SELECT * FROM projects WHERE id = ?').bind(id).first<Row>();
  if (!p) throw new HttpError(404, 'No such project.');
  return p;
}
async function getMedia(env: Env, id: string) {
  const m = await env.DB.prepare('SELECT * FROM media WHERE id = ?').bind(id).first<Row>();
  if (!m) throw new HttpError(404, 'No such file.');
  return m;
}

type AboutPhoto = { prefix: string; width: number | null; height: number | null; alt: string | null };
type AboutPage = { bio: string | null; email: string | null; photo: AboutPhoto | null };

/** Longest About bio (same limit in src/pages/admin). */
const BIO_MAX = 3000;

/** The About page's edits, kept in the settings table. Null = never edited: the site uses its default from src/config/site.ts. */
async function getAbout(env: Env): Promise<AboutPage> {
  const rows = await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('about_bio', 'about_email', 'about_photo')").all<{ key: string; value: string | null }>();
  const v = Object.fromEntries(rows.results.map((r) => [r.key, r.value]));
  return { bio: v.about_bio ?? null, email: v.about_email ?? null, photo: v.about_photo ? JSON.parse(v.about_photo) : null };
}

async function setSetting(env: Env, key: string, value: string | null) {
  await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, value).run();
}

async function patchAbout(env: Env, body: Row) {
  const changes: [string, string | null][] = [];
  if ('bio' in body) {
    const bio = String(body.bio ?? '').replace(/\r\n/g, '\n').trim();
    if (!bio) throw new HttpError(400, 'The bio cannot be empty.');
    if (bio.length > BIO_MAX) throw new HttpError(400, `The bio can be at most ${BIO_MAX} characters (it has ${bio.length}).`);
    changes.push(['about_bio', bio]);
  }
  if ('email' in body) {
    const email = String(body.email ?? '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a full email address, such as name@example.com.');
    changes.push(['about_email', email]);
  }
  if ('photo_alt' in body) {
    const { photo } = await getAbout(env);
    if (!photo) throw new HttpError(400, 'Upload a photo first.');
    changes.push(['about_photo', JSON.stringify({ ...photo, alt: String(body.photo_alt ?? '').trim() || null })]);
  }
  // Only null is accepted here: it goes back to the original photo. New photos come in through /api/about/photo.
  if ('photo' in body && body.photo === null) changes.push(['about_photo', null]);
  for (const [key, value] of changes) await setSetting(env, key, value);
  return getAbout(env);
}

async function uniqueSlug(env: Env, wanted: string, exceptId?: string) {
  const base = slugify(wanted);
  for (let n = 1; n < 100; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const hit = await env.DB.prepare('SELECT id FROM projects WHERE slug = ?').bind(slug).first<Row>();
    if (!hit || hit.id === exceptId) return slug;
  }
  throw new HttpError(409, 'Could not find a free page address for this title.');
}

function cleanProjectPatch(body: Row) {
  const out: Row = {};
  for (const k of PROJECT_FIELDS) {
    if (!(k in body)) continue;
    let v = body[k];
    if (k === 'tags') v = JSON.stringify(Array.isArray(v) ? v.map(String).map((s) => s.trim()).filter(Boolean) : []);
    else if (k === 'featured' || k === 'visible') v = v ? 1 : 0;
    else if (k === 'year') v = v === '' || v == null ? null : Number(v);
    else if (v != null) v = String(v);
    if (k === 'description' && typeof v === 'string' && v.length > DESCRIPTION_MAX)
      throw new HttpError(400, `The description can be at most ${DESCRIPTION_MAX} characters (it has ${v.length}).`);
    out[k] = v;
  }
  return out;
}

async function updateRow(env: Env, table: 'projects' | 'media', id: string, patch: Row) {
  const keys = Object.keys(patch);
  if (!keys.length) return;
  if (table === 'projects') {
    patch.updated_at = now();
    keys.push('updated_at');
  }
  await env.DB.prepare(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
    .bind(...keys.map((k) => patch[k] ?? null), id)
    .run();
}

/** Sets sort_order (or another order column) to the position of each id in the list. */
async function reorder(env: Env, table: 'projects' | 'media', column: 'sort_order' | 'home_order', ids: unknown) {
  if (!Array.isArray(ids) || !ids.length) throw new HttpError(400, 'Send the ids in their new order.');
  await env.DB.batch(ids.map((id, i) => env.DB.prepare(`UPDATE ${table} SET ${column} = ? WHERE id = ?`).bind(i, String(id))));
}

/** Deletes a media item's files, unless another item still uses the same folder (the seeded loops are shared). */
async function deleteMediaFiles(env: Env, m: Row) {
  const keys: string[] = [];
  if (m.source_key) keys.push(String(m.source_key));
  const prefix = String(m.r2_prefix);
  if (prefix.startsWith('media/')) {
    const others = await env.DB.prepare('SELECT COUNT(*) AS n FROM media WHERE r2_prefix = ? AND id != ?').bind(prefix, m.id).first<{ n: number }>();
    if (!others?.n) {
      let cursor: string | undefined;
      do {
        const page = await env.MEDIA.list({ prefix: `${prefix}/`, cursor });
        keys.push(...page.objects.map((o) => o.key));
        cursor = page.truncated ? page.cursor : undefined;
      } while (cursor);
    }
  }
  if (keys.length) await env.MEDIA.delete(keys);
}

// ---------------------------------------------------------------- uploads

const IMAGE_FILES = ['image-2400.webp', 'image-1200.webp', 'image-1200.jpg'] as const;
const VIDEO_TYPES = /^video\/(mp4|quicktime|webm|x-matroska|x-m4v)$/;
const MAX_VIDEO_BYTES = 5 * 1024 ** 3; // R2's limit for one upload

function r2Client(env: Env) {
  if (!env.R2_ACCOUNT_ID || !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY)
    throw new HttpError(503, 'Uploads are not set up yet (R2 keys missing).');
  return new AwsClient({ accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY, service: 's3', region: 'auto' });
}

/** A link the browser can PUT one file to for the next 30 minutes, without seeing the R2 keys. */
async function signPut(env: Env, key: string, contentType: string) {
  const url = new URL(`https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${env.R2_BUCKET_NAME}/${key.split('/').map(encodeURIComponent).join('/')}`);
  url.searchParams.set('X-Amz-Expires', '1800');
  const signed = await r2Client(env).sign(new Request(url, { method: 'PUT', headers: { 'content-type': contentType } }), {
    aws: { signQuery: true },
  });
  return { url: signed.url, headers: { 'content-type': contentType } };
}

const signPicture = (env: Env, prefix: string) =>
  Promise.all(IMAGE_FILES.map(async (f) => ({ file: f, ...(await signPut(env, `${prefix}/${f}`, f.endsWith('.jpg') ? 'image/jpeg' : 'image/webp')) })));

/** Checks that every size of an uploaded picture arrived; returns their total size. */
async function pictureBytes(env: Env, prefix: string) {
  let bytes = 0;
  for (const f of IMAGE_FILES) {
    const head = await env.MEDIA.head(`${prefix}/${f}`);
    if (!head) throw new HttpError(409, `The upload of ${f} did not arrive. Try again.`);
    bytes += head.size;
  }
  return bytes;
}

async function startUpload(env: Env, body: Row) {
  const project = await getProject(env, String(body.project_id));
  const kind = body.kind === 'image' ? 'image' : body.kind === 'video' ? 'video' : null;
  if (!kind) throw new HttpError(400, 'kind must be video or image.');
  const id = newId();
  const prefix = `media/${id}`;
  const last = await env.DB.prepare('SELECT MAX(sort_order) AS n FROM media WHERE project_id = ?').bind(project.id).first<{ n: number | null }>();
  const order = (last?.n ?? -1) + 1;

  if (kind === 'image') {
    await env.DB.prepare(
      `INSERT INTO media (id, project_id, kind, format, r2_prefix, status, width, height, caption, alt, sort_order, created_at)
       VALUES (?, ?, 'image', 'image', ?, 'uploading', ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, project.id, prefix, Number(body.width) || null, Number(body.height) || null, body.caption ?? null, body.alt ?? null, order, now())
      .run();
    return { id, uploads: await signPicture(env, prefix) };
  }

  const type = String(body.content_type || '');
  const size = Number(body.size) || 0;
  if (!VIDEO_TYPES.test(type)) throw new HttpError(400, 'Videos must be MP4, MOV, WebM or MKV.');
  if (size > MAX_VIDEO_BYTES) throw new HttpError(400, 'Videos must be under 5 GB.');
  const ext = String(body.filename || '').match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toLowerCase() ?? 'mp4';
  const sourceKey = `uploads/${id}/source.${ext}`;
  // A cover is cut to a short muted loop; every other video keeps its full length and its sound.
  const cover = body.purpose === 'cover';
  const start = /^\d{1,2}(:\d{2}){0,2}(\.\d+)?$/.test(String(body.clip_start ?? '')) ? String(body.clip_start) : '0';
  const seconds = Math.min(60, Math.max(2, Number(body.clip_seconds) || 12));
  await env.DB.prepare(
    `INSERT INTO media (id, project_id, kind, format, r2_prefix, status, source_key, clip_start, clip_seconds, caption, sort_order, in_gallery, created_at)
     VALUES (?, ?, 'video', ?, ?, 'uploading', ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, project.id, cover ? 'cover' : 'film', prefix, sourceKey, cover ? start : null, cover ? seconds : null, body.caption ?? null, order, cover ? 0 : 1, now())
    .run();
  return { id, uploads: [{ file: 'source', ...(await signPut(env, sourceKey, type)) }] };
}

/** Links for uploading a new About photo. Nothing changes until finishAboutPhoto. */
async function startAboutPhoto(env: Env) {
  const id = newId();
  return { id, uploads: await signPicture(env, `about/${id}`) };
}

/**
 * Makes an uploaded photo the About photo. The one it replaces stays in R2, because the public page
 * keeps using it until the next Publish has rebuilt the site.
 */
async function finishAboutPhoto(env: Env, id: string, body: Row) {
  const prefix = `about/${id}`;
  await pictureBytes(env, prefix);
  const photo: AboutPhoto = { prefix, width: Number(body.width) || null, height: Number(body.height) || null, alt: null };
  await setSetting(env, 'about_photo', JSON.stringify(photo));
  return getAbout(env);
}

/** Called by the browser once its PUTs finish. Pictures are ready at once; videos go to the processing workflow. */
async function finishUpload(env: Env, id: string) {
  const m = await getMedia(env, id);
  if (m.kind === 'image') {
    const bytes = await pictureBytes(env, String(m.r2_prefix));
    await updateRow(env, 'media', id, { status: 'ready', bytes, error: null });
  } else {
    const head = await env.MEDIA.head(String(m.source_key));
    if (!head) throw new HttpError(409, 'The video did not arrive. Try again.');
    await startProcessing(env, m);
  }
  await setDefaultCover(env, String(m.project_id));
  return parseMedia(await getMedia(env, id));
}

async function setDefaultCover(env: Env, projectId: string) {
  const p = await getProject(env, projectId);
  if (p.cover_media_id) return;
  // An uploaded cover first; otherwise the first video of the row stands in.
  const first = await env.DB.prepare("SELECT id FROM media WHERE project_id = ? AND kind = 'video' ORDER BY format = 'cover' DESC, status = 'ready' DESC, sort_order LIMIT 1")
    .bind(projectId)
    .first<Row>();
  if (first) await updateRow(env, 'projects', projectId, { cover_media_id: first.id });
}

/** Starts .github/workflows/encode-video.yml for one video. */
async function startProcessing(env: Env, m: Row) {
  if (!env.GITHUB_TOKEN || !env.PROCESS_CALLBACK_SECRET) {
    await updateRow(env, 'media', String(m.id), { status: 'failed', error: 'Video processing is not set up yet (GitHub token missing).' });
    return;
  }
  const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/dispatches`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: 'application/vnd.github+json',
      'user-agent': 'portfolio-admin',
      'x-github-api-version': '2022-11-28',
    },
    body: JSON.stringify({
      event_type: 'encode-video',
      client_payload: {
        media_id: m.id,
        source_key: m.source_key,
        out_prefix: m.r2_prefix,
        mode: m.format === 'film' ? 'film' : 'loop',
        start: m.clip_start || '0',
        seconds: String(m.clip_seconds || 12),
      },
    }),
  });
  if (!res.ok) {
    await updateRow(env, 'media', String(m.id), { status: 'failed', error: `Could not start processing (GitHub ${res.status}).` });
    return;
  }
  await updateRow(env, 'media', String(m.id), { status: 'processing', error: null });
}

/** The workflow reports back here when it finishes, with the shared secret. */
async function processedHook(req: Request, env: Env) {
  const auth = req.headers.get('authorization') ?? '';
  const secret = env.PROCESS_CALLBACK_SECRET;
  if (!secret || !timingSafeEqual(auth, `Bearer ${secret}`)) throw new HttpError(401, 'Bad secret.');
  const body = (await req.json()) as Row;
  const m = await getMedia(env, String(body.media_id));
  if (body.ok) {
    if (m.source_key) await env.MEDIA.delete(String(m.source_key));
    await updateRow(env, 'media', String(m.id), {
      status: 'ready',
      error: null,
      source_key: null,
      width: Number(body.width) || null,
      height: Number(body.height) || null,
      duration_s: Number(body.duration) || null,
      bytes: Number(body.bytes) || null,
    });
    // A new cover takes over only now, so the site keeps the old one until this one can play.
    if (m.format === 'cover') await updateRow(env, 'projects', String(m.project_id), { cover_media_id: m.id });
  } else {
    await updateRow(env, 'media', String(m.id), { status: 'failed', error: String(body.error || 'Processing failed.').slice(0, 300) });
  }
  return json({ ok: true });
}

function timingSafeEqual(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

// ---------------------------------------------------------------- publish

/** What the site is built from: the About page's edits, and visible projects in order, each with its cover and its row of ready media. */
export function buildSnapshot(projects: ProjectWithMedia[], about: AboutPage) {
  const pick = (m: Row) => ({
    id: m.id,
    kind: m.kind,
    format: m.format,
    prefix: m.r2_prefix,
    width: m.width ?? null,
    height: m.height ?? null,
    caption: m.caption || null,
    alt: m.alt || null,
  });
  const visible = projects.filter((p) => p.visible);
  return {
    version: 1,
    generated_at: now(),
    about,
    projects: visible.map((p) => {
      const ready = (p.media as Row[]).filter((m) => m.status === 'ready');
      const cover = ready.find((m) => m.id === p.cover_media_id && m.kind === 'video') ?? ready.find((m) => m.format === 'cover') ?? ready.find((m) => m.kind === 'video');
      return {
        slug: p.slug,
        title: p.title,
        year: p.year == null ? '' : String(p.year),
        category: p.category ?? '',
        tags: p.tags,
        description: p.description || null,
        featured: p.featured,
        home_order: p.home_order,
        cover: cover ? pick(cover) : null,
        gallery: ready.filter((m) => m.in_gallery).map(pick),
      };
    }),
  };
}

async function publish(env: Env, email: string) {
  const [projects, about] = await Promise.all([listAll(env), getAbout(env)]);
  const snapshot = buildSnapshot(projects, about);
  const missing = snapshot.projects.filter((p) => !p.cover).map((p) => p.title);
  if (missing.length) throw new HttpError(400, `Each visible project needs a ready video for its cover: ${missing.join(', ')}.`);
  const body = JSON.stringify(snapshot, null, 1);
  const stamp = snapshot.generated_at.replace(/[:.]/g, '-');
  const historyKey = `content/history/${stamp}.json`;
  await env.MEDIA.put(historyKey, body, { httpMetadata: { contentType: 'application/json' } });
  await env.MEDIA.put('content/site.json', body, { httpMetadata: { contentType: 'application/json', cacheControl: 'no-cache' } });

  let buildId: string | null = null;
  let error: string | null = null;
  if (!env.DEPLOY_HOOK_URL) error = 'Saved, but the site was not rebuilt: DEPLOY_HOOK_URL is not set.';
  else {
    const res = await fetch(env.DEPLOY_HOOK_URL, { method: 'POST' });
    const out = (await res.json().catch(() => ({}))) as { result?: { build_uuid?: string } };
    if (res.ok) buildId = out.result?.build_uuid ?? null;
    else error = `Saved, but the rebuild did not start (Cloudflare ${res.status}).`;
  }
  await env.DB.prepare('INSERT INTO publishes (at, by, snapshot_key, build_id, error) VALUES (?, ?, ?, ?, ?)')
    .bind(snapshot.generated_at, email, historyKey, buildId, error)
    .run();
  return { ok: !error, error, build_id: buildId, at: snapshot.generated_at, projects: snapshot.projects.length };
}

// ---------------------------------------------------------------- router

async function api(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = req.method;

  if (path === '/hooks/processed' && method === 'POST') return processedHook(req, env);

  // What the public site is built from: visible projects and the About page straight from the database.
  // scripts/fetch-content.mjs downloads this before each build.
  if (path === '/content.json' && method === 'GET') {
    const [projects, about] = await Promise.all([listAll(env), getAbout(env)]);
    return new Response(JSON.stringify(buildSnapshot(projects, about)), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }

  if (!path.startsWith('/api/')) return env.ASSETS.fetch(req);
  const email = await requireAdmin(req, env);
  const body = method === 'GET' || method === 'DELETE' ? {} : (((await req.json().catch(() => ({}))) ?? {}) as Row);
  let m: RegExpMatchArray | null;

  if (path === '/api/me') return json({ email });

  if (path === '/api/state' && method === 'GET') {
    const [projects, about, last, usage] = await Promise.all([
      listAll(env),
      getAbout(env),
      env.DB.prepare('SELECT * FROM publishes ORDER BY id DESC LIMIT 1').first<Row>(),
      env.DB.prepare("SELECT COALESCE(SUM(bytes), 0) AS bytes FROM media WHERE r2_prefix LIKE 'media/%'").first<{ bytes: number }>(),
    ]);
    return json({ email, media_base: env.MEDIA_BASE_URL, projects, about, last_publish: last, bytes_used: usage?.bytes ?? 0 });
  }

  if (path === '/api/projects' && method === 'POST') {
    const title = String(body.title || '').trim();
    if (!title) throw new HttpError(400, 'Give the project a title.');
    const id = newId();
    const slug = await uniqueSlug(env, String(body.slug || title));
    const first = await env.DB.prepare('SELECT MIN(sort_order) AS n FROM projects').first<{ n: number | null }>();
    const t = now();
    await env.DB.prepare(
      `INSERT INTO projects (id, slug, title, year, category, tags, description, sort_order, featured, home_order, visible, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, '[]', NULL, ?, 0, 0, 0, ?, ?)`
    )
      .bind(id, slug, title, Number(body.year) || new Date().getFullYear(), body.category ? String(body.category) : null, (first?.n ?? 0) - 1, t, t)
      .run();
    return json(parseProject(await getProject(env, id)), 201);
  }

  if (path === '/api/projects/order' && method === 'POST') {
    await reorder(env, 'projects', 'sort_order', body.ids);
    return json({ ok: true });
  }
  if (path === '/api/projects/home-order' && method === 'POST') {
    await reorder(env, 'projects', 'home_order', body.ids);
    return json({ ok: true });
  }

  if ((m = path.match(/^\/api\/projects\/([\w-]+)$/))) {
    const id = m[1];
    const p = await getProject(env, id);
    if (method === 'PATCH') {
      const patch = cleanProjectPatch(body);
      if ('title' in patch && !String(patch.title).trim()) throw new HttpError(400, 'The title cannot be empty.');
      if ('slug' in patch) patch.slug = await uniqueSlug(env, String(patch.slug || p.title), id);
      if (patch.cover_media_id) {
        const c = await getMedia(env, String(patch.cover_media_id));
        if (c.project_id !== id || c.kind !== 'video') throw new HttpError(400, 'The cover must be one of this project’s videos.');
      }
      await updateRow(env, 'projects', id, patch);
      return json(parseProject(await getProject(env, id)));
    }
    if (method === 'DELETE') {
      const media = await env.DB.prepare('SELECT * FROM media WHERE project_id = ?').bind(id).all<Row>();
      for (const x of media.results) await deleteMediaFiles(env, x);
      await env.DB.batch([env.DB.prepare('DELETE FROM media WHERE project_id = ?').bind(id), env.DB.prepare('DELETE FROM projects WHERE id = ?').bind(id)]);
      return json({ ok: true });
    }
  }

  if ((m = path.match(/^\/api\/projects\/([\w-]+)\/media-order$/)) && method === 'POST') {
    await getProject(env, m[1]);
    await reorder(env, 'media', 'sort_order', body.ids);
    return json({ ok: true });
  }

  if (path === '/api/about' && method === 'PATCH') return json(await patchAbout(env, body));
  if (path === '/api/about/photo' && method === 'POST') return json(await startAboutPhoto(env), 201);
  if ((m = path.match(/^\/api\/about\/photo\/([a-f0-9]+)\/uploaded$/)) && method === 'POST') return json(await finishAboutPhoto(env, m[1], body));

  if (path === '/api/uploads' && method === 'POST') return json(await startUpload(env, body), 201);

  if ((m = path.match(/^\/api\/media\/([\w-]+)\/(uploaded|retry)$/)) && method === 'POST') {
    if (m[2] === 'uploaded') return json(await finishUpload(env, m[1]));
    const x = await getMedia(env, m[1]);
    if (x.kind !== 'video' || !x.source_key) throw new HttpError(400, 'Only a video whose source is still stored can be retried.');
    await startProcessing(env, x);
    return json(parseMedia(await getMedia(env, m[1])));
  }

  if ((m = path.match(/^\/api\/media\/([\w-]+)$/))) {
    const x = await getMedia(env, m[1]);
    if (method === 'PATCH') {
      const patch: Row = {};
      for (const k of MEDIA_FIELDS) if (k in body) patch[k] = k === 'in_gallery' ? (body[k] ? 1 : 0) : body[k] == null ? null : String(body[k]);
      await updateRow(env, 'media', m[1], patch);
      return json(parseMedia(await getMedia(env, m[1])));
    }
    if (method === 'DELETE') {
      await deleteMediaFiles(env, x);
      await env.DB.batch([
        env.DB.prepare('DELETE FROM media WHERE id = ?').bind(m[1]),
        env.DB.prepare('UPDATE projects SET cover_media_id = NULL WHERE cover_media_id = ?').bind(m[1]),
      ]);
      await setDefaultCover(env, String(x.project_id));
      return json({ ok: true });
    }
  }

  if (path === '/api/publish' && method === 'POST') return json(await publish(env, email));

  throw new HttpError(404, 'Not found.');
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try {
      return await api(req, env);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Something went wrong on the server.' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
