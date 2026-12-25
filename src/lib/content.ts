/**
 * Turns the published snapshot (content/site.json, written by Publish in /admin) into the
 * Project shape the pages already use.
 */
import type { GalleryItem, Project } from '../config/site';

export type SnapshotMedia = {
  id: string;
  kind: 'video' | 'image';
  /**
   * 'film': encode-film output (whole video with sound, 1080p + 720p MP4, posters)
   * 'cover' and 'loop-folder': encode-loop output (AV1 + MP4, 1080p + 720p, posters) · 'mp4': one video.mp4 + poster.jpg
   * 'image': image-2400.webp, image-1200.webp, image-1200.jpg · 'file': prefix is one file used as-is (e.g. projects/1/2.mov)
   */
  format: 'film' | 'cover' | 'loop-folder' | 'mp4' | 'image' | 'file';
  prefix: string;
  width: number | null;
  height: number | null;
  caption: string | null;
  alt: string | null;
};

export type Snapshot = {
  version: 1;
  generated_at?: string;
  /** Edits to the About page; null (or missing, in older snapshots) = use the default in src/config/site.ts */
  about?: {
    /** Paragraphs separated by an empty line */
    bio: string | null;
    email: string | null;
    photo: { prefix: string; width: number | null; height: number | null; alt: string | null } | null;
  } | null;
  projects:
    | {
        slug: string;
        title: string;
        year: string;
        category: string;
        tags: string[];
        description: string | null;
        featured: boolean;
        home_order: number;
        cover: SnapshotMedia | null;
        gallery: SnapshotMedia[];
      }[]
    | null;
};

/** The fields loop() in src/lib/media.ts takes for a video. */
function videoFields(m: SnapshotMedia) {
  if (m.format === 'file') return { video: m.prefix };
  if (m.format === 'film') return { film: m.prefix };
  return m.format === 'mp4' ? { video: `${m.prefix}/video.mp4`, poster: `${m.prefix}/poster.jpg` } : { media: m.prefix };
}

function galleryItem(m: SnapshotMedia): GalleryItem {
  const common = { caption: m.caption ?? undefined, ratio: m.width && m.height ? `${m.width} / ${m.height}` : undefined };
  if (m.kind === 'image')
    return m.format === 'file' ? { ...common, image: m.prefix, alt: m.alt ?? '' } : { ...common, picture: m.prefix, alt: m.alt ?? '' };
  return { ...common, ...videoFields(m) };
}

export function fromSnapshot(s: Snapshot): Project[] {
  return (s.projects ?? [])
    .filter((p) => p.cover)
    .map((p) => ({
      slug: p.slug,
      title: p.title,
      year: p.year,
      category: p.category,
      tags: p.tags,
      description: p.description ?? '',
      featured: p.featured,
      homeOrder: p.home_order,
      ...videoFields(p.cover!),
      gallery: p.gallery.map(galleryItem),
    }));
}
