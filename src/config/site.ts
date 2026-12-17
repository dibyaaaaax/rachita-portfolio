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
  title: string;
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
    { label: 'Projects', href: '#work' },
    { label: 'About', href: '#about' },
    { label: 'Contact', href: '#contact' },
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
  { kind: 'intro', media: 'homepage/1', title: site.intro.headline },
  {
    kind: 'project',
    media: 'homepage/2',
    title: 'Film title',
    category: 'Category',
    year: '2025',
    href: '#work',
  },
  {
    kind: 'project',
    media: 'homepage/3',
    title: 'Second film title',
    category: 'Category',
    year: '2025',
    href: '#work',
  },
];
