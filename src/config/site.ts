/**
 * Everything the landing page says and shows lives here.
 * Swap the placeholder text and media folders for the real ones; nothing else needs to change.
 * Later this file is replaced by data from Sanity (Home, Project and About documents).
 */

/**
 * Where videos and posters are served from: the R2 bucket's public address, no trailing slash.
 * Swap for https://media.<domain> once the custom domain is connected.
 * PUBLIC_MEDIA_BASE_URL (in .env or Cloudflare Pages settings) overrides it.
 */
export const MEDIA_BASE_URL = 'https://pub-6bd2a9ce93714ce2a9fcc298707a6761.r2.dev';

export type Scene = {
  /** Folder in the media bucket made by scripts/encode-loop (loop-1080/720 .webm/.mp4 + poster.jpg/.webp) */
  media?: string;
  /** Or: one MP4 file in the bucket (or a full https:// URL), used as-is */
  video?: string;
  /** Optional still shown while the video loads (file in the bucket or full URL) */
  poster?: string;
  kind: 'intro' | 'project';
  /**
   * Slug of the project this scene shows (from `projects` below). The scene takes its video, title,
   * category and year from it unless set here, and clicking the video opens that project's page.
   */
  project?: string;
  title?: string;
  category?: string;
  year?: string;
  client?: string;
  /** Link to the project page (or Vimeo/YouTube for now) */
  href?: string;
};

export const site = {
  name: 'Rachita',
  role: 'Filmmaker and videographer',
  location: 'Based in India, filming anywhere',
  description:
    'Rachita is a filmmaker and videographer making brand films, short films, music videos and weddings.',
  email: 'hello@example.com',
  social: [
    { label: 'Instagram', href: 'https://instagram.com/' },
    { label: 'Vimeo', href: 'https://vimeo.com/' },
    { label: 'YouTube', href: 'https://youtube.com/' },
  ],
  nav: [
    { label: 'Projects', href: '/projects/' },
    { label: 'About', href: '/about/' },
    { label: 'Contact', href: '/about/#contact' },
  ],
  intro: {
    headline: 'Rachita',
    line: 'Films for brands, artists and people who want their story told with care.',
  },
  about: {
    statement:
      'I shoot and edit films that feel lived in: brand stories, short fiction, music videos and weddings. I work as a one-person crew or lead a small team, from first idea to final grade.',
    services: ['Direction', 'Cinematography', 'Editing', 'Colour grading', 'Drone', 'Wedding films'],
  },
  /** Leave empty to hide the client strip. */
  clients: [] as string[],
};

/**
 * The scroll scenes, in order. Give each one either `media` (an encoded folder) or `video` (one MP4), e.g.
 *   { kind: 'intro', video: 'intro.mp4', title: site.intro.headline },
 *   { kind: 'project', video: 'monsoon.mp4', poster: 'monsoon.jpg', title: 'Monsoon Notes', ... },
 * The first is the intro; each one after is a featured project.
 * When a scene's middle passes the centre of the screen, its video fades in.
 */
export const scenes: Scene[] = [
  // The intro shows Rachita's name over project one's loop.
  { kind: 'intro', project: 'project-one', title: site.intro.headline },
  { kind: 'project', project: 'project-two' },
  { kind: 'project', project: 'project-three' },
];

/**
 * Every project, in the order the Projects page lists them. Placeholder entries for now:
 * swap in real titles, years and categories, and point `media` at each project's loop folder in R2
 * (or `video` at a single MP4). `slug` becomes the project page address: /projects/<slug>/.
 */
export type Project = {
  slug: string;
  title: string;
  year: string;
  category: string;
  tags?: string[];
  media?: string;
  video?: string;
  poster?: string;
};

export const projects: Project[] = [
  { slug: 'project-one', title: 'Project one', year: '2025', category: 'Documentary', tags: ['Travel'], media: 'homepage/1' },
  { slug: 'project-two', title: 'Project two', year: '2025', category: 'Short film', tags: ['Portrait'], media: 'homepage/2' },
  { slug: 'project-three', title: 'Project three', year: '2024', category: 'Documentary', tags: ['City'], media: 'homepage/3' },
  { slug: 'project-four', title: 'Project four', year: '2024', category: 'Brand film', media: 'homepage/1' },
  { slug: 'project-five', title: 'Project five', year: '2023', category: 'Music video', media: 'homepage/2' },
  { slug: 'project-six', title: 'Project six', year: '2023', category: 'Wedding film', media: 'homepage/3' },
];

/** The landing scenes with their project's video, text and page link filled in. */
export function resolvedScenes() {
  return scenes.map((s) => {
    const p = projects.find((x) => x.slug === s.project);
    return {
      ...s,
      title: s.title ?? p?.title ?? '',
      category: s.category ?? p?.category,
      year: s.year ?? p?.year,
      media: s.media ?? p?.media,
      video: s.video ?? p?.video,
      poster: s.poster ?? p?.poster,
      href: s.href ?? (p ? `/projects/${p.slug}/` : undefined),
    };
  });
}
