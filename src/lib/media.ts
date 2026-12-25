/**
 * Builds the URLs for one scene's video.
 * Base URL: PUBLIC_MEDIA_BASE_URL if set (e.g. in .env or Cloudflare Pages), else MEDIA_BASE_URL in src/config/site.ts.
 *
 * Three ways to give a scene its video (see src/config/site.ts):
 *  - `media: 'folder'`   a folder made by scripts/encode-loop: AV1 + MP4 at 1080p/720p, plus posters
 *  - `film: 'folder'`    a folder made by scripts/encode-film: the whole video with sound, MP4 at 1080p/720p, plus posters
 *  - `video: 'file.mp4'` one MP4 file as-is (optionally with `poster: 'file.jpg'`)
 * A `video` or `poster` value can be a file name in the bucket or a full https:// URL.
 */
import type { Scene } from '../config/site';

import { MEDIA_BASE_URL } from '../config/site';

const base = (import.meta.env.PUBLIC_MEDIA_BASE_URL || MEDIA_BASE_URL).replace(/\/$/, '');

export type LoopSource = { src: string; type: string; media?: string };

/** Phones and narrow windows get the 720p files. */
export const SMALL_SCREEN = '(max-width: 900px)';

const url = (path: string) => (/^https?:\/\//.test(path) ? path : `${base}/${path.replace(/^\//, '')}`);

/** Full address of a file in the bucket (or a full https:// URL as-is). */
export const mediaUrl = (path: string) => url(path);

export function loop(scene: Pick<Scene, 'media' | 'film' | 'video' | 'poster'>) {
  if (scene.video) {
    const poster = scene.poster ? url(scene.poster) : undefined;
    return {
      poster,
      posterWebp: poster,
      // .mov files holding H.264 are labelled MP4 too: browsers play them, but skip a source typed video/quicktime.
      sources: [{ src: url(scene.video), type: 'video/mp4' }] as LoopSource[],
    };
  }
  if (scene.film) {
    const dir = url(scene.film);
    return {
      poster: scene.poster ? url(scene.poster) : `${dir}/poster.jpg`,
      posterWebp: scene.poster ? url(scene.poster) : `${dir}/poster.webp`,
      sources: [
        { src: `${dir}/film-720.mp4`, type: 'video/mp4', media: SMALL_SCREEN },
        { src: `${dir}/film-1080.mp4`, type: 'video/mp4' },
      ] as LoopSource[],
    };
  }
  if (!scene.media) throw new Error('Each scene needs `media` or `film` (a folder) or `video` (an MP4 file).');

  const dir = url(scene.media);
  const av1 = 'video/webm; codecs="av01.0.08M.08"';
  const h264 = 'video/mp4; codecs="avc1.640028"';
  // Order matters: the browser takes the first source whose media query matches and type it can play.
  const sources: LoopSource[] = [
    { src: `${dir}/loop-720.webm`, type: av1, media: SMALL_SCREEN },
    { src: `${dir}/loop-720.mp4`, type: h264, media: SMALL_SCREEN },
    { src: `${dir}/loop-1080.webm`, type: av1 },
    { src: `${dir}/loop-1080.mp4`, type: h264 },
  ];
  return {
    poster: scene.poster ? url(scene.poster) : `${dir}/poster.jpg`,
    posterWebp: scene.poster ? url(scene.poster) : `${dir}/poster.webp`,
    sources,
  };
}

/** URLs for a picture uploaded through /admin: a folder holding image-2400.webp, image-1200.webp and image-1200.jpg. */
export function picture(folder: string) {
  const dir = url(folder);
  return {
    src: `${dir}/image-1200.jpg`,
    webpLarge: `${dir}/image-2400.webp`,
    webpSrcset: `${dir}/image-1200.webp 1200w, ${dir}/image-2400.webp 2400w`,
  };
}
