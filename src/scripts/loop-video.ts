/** Shared helpers for background loop videos whose sources are added only when needed. */

const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
/** Reduced-motion and data-saver visitors get still posters only. */
export const stillsOnly = matchMedia('(prefers-reduced-motion: reduce)').matches || !!conn?.saveData;

/**
 * Give a video its poster and <source> tags (from data-poster / data-sources) and start loading.
 * `preload: 'metadata'` fetches just enough to show the first frame of a film that waits its turn.
 */
export function prepare(v: HTMLVideoElement | undefined, preload: 'auto' | 'metadata' = 'auto') {
  if (!v) return;
  if (!v.poster && v.dataset.poster) v.poster = v.dataset.poster;
  if (stillsOnly) return;
  if (v.dataset.ready) {
    if (preload === 'auto') v.preload = 'auto';
    return;
  }
  for (const s of JSON.parse(v.dataset.sources || '[]')) {
    const el = document.createElement('source');
    el.src = s.src;
    el.type = s.type;
    if (s.media) el.media = s.media;
    v.append(el);
  }
  v.preload = preload;
  v.dataset.ready = '1';
  v.load();
}

export function setPlaying(v: HTMLVideoElement, on: boolean) {
  if (stillsOnly) return;
  if (on && !document.hidden) {
    if (v.paused) v.play().catch(() => {}); // autoplay can be refused; the poster stays up
  } else if (!v.paused) v.pause();
}
