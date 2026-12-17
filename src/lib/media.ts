/**
 * Builds the URLs for one hero loop from its folder name.
 * Base URL comes from PUBLIC_MEDIA_BASE_URL (the R2 custom domain), else the local /media placeholders.
 */
const base = (import.meta.env.PUBLIC_MEDIA_BASE_URL || `${import.meta.env.BASE_URL}media`).replace(/\/$/, '');

export type LoopSource = { src: string; type: string; media?: string };

/** Phones and narrow windows get the 720p files. */
export const SMALL_SCREEN = '(max-width: 900px)';

export function loop(folder: string) {
  const dir = `${base}/${folder}`;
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
    poster: `${dir}/poster.jpg`,
    posterWebp: `${dir}/poster.webp`,
    sources,
  };
}
