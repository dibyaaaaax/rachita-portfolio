/**
 * Site-wide text and settings live here. Projects and their videos and pictures come from the
 * content database through /admin: each Publish writes content/site.json to R2, and the build
 * downloads it (scripts/fetch-content.mjs). Until the first Publish, the placeholder projects
 * below are used.
 */
import { fromSnapshot, type Snapshot } from '../lib/content';

const snapshotFiles = import.meta.glob<Snapshot>('../data/content.json', { eager: true, import: 'default' });
const snapshot = Object.values(snapshotFiles)[0];
const published = snapshot?.projects ? fromSnapshot(snapshot) : null;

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
  /** Shown when "Info" is opened on the project page */
  description?: string;
  /** The project page's row of films, left to right. Each takes `media` or `video` like above. */
  gallery?: GalleryItem[];
  /** Shown as a full-screen scene on the landing page (from the database; placeholders are all featured) */
  featured?: boolean;
  homeOrder?: number;
};

export type GalleryItem = {
  media?: string;
  /** One video file in the bucket (MP4, or an H.264 .mov) or a full https:// URL. Plays muted on loop. */
  video?: string;
  /** Or a still photo instead of a film */
  image?: string;
  poster?: string;
  /** Width / height of the picture, e.g. '3 / 2' or '2 / 3', so it isn't cropped. Defaults to 16 / 9. */
  ratio?: string;
  /** A picture uploaded through /admin: folder in R2 holding image-2400.webp, image-1200.webp and image-1200.jpg */
  picture?: string;
  /** Picture description for screen readers */
  alt?: string;
  /** Short line shown over the bottom of the film, e.g. "[the journey]" */
  caption?: string;
};

/**
 * A project page's row of films, read from the bucket's `projects/<n>/` folder, in the order given.
 * Names ending in .jpg, .jpeg, .png or .webp are shown as photos; anything else plays as a film.
 */
function bucketGallery(folder: string, files: string[], ratio = '16 / 9', photoRatio = '3 / 2'): GalleryItem[] {
  return files.map((f) =>
    /\.(jpe?g|png|webp)$/i.test(f)
      ? { image: `${folder}/${f}`, ratio: photoRatio }
      : { video: `${folder}/${f}`, ratio }
  );
}

const placeholderProjects: Project[] = [
  {
    slug: 'project-one', title: 'Project one', year: '2025', category: 'Documentary', tags: ['Travel'], media: 'homepage/1',
    gallery: bucketGallery('projects/1', ['1.mov', '2.mov', '3.mov', '4.mov', '5.mov', '6.mov', '7.mov']),
  },
  {
    slug: 'project-two', title: 'Project two', year: '2025', category: 'Short film', tags: ['Portrait'], media: 'homepage/2',
    gallery: bucketGallery('projects/2', ['1.mov', '2.mov', '3.mov', '4.mov', '5.mov', '6.mov', '7.mov', '8.mov'], '3 / 2'),
  },
  {
    slug: 'project-three', title: 'Project three', year: '2024', category: 'Documentary', tags: ['City'], media: 'homepage/3',
    gallery: bucketGallery(
      'projects/3',
      ['1.mov', '2.mov', '3.mov', '4.mov', '5.jpg', '6.mov', '7.jpg', '8.mov', '9.jpg'],
      '3 / 2'
    ),
  },
  { slug: 'project-four', title: 'Project four', year: '2024', category: 'Brand film', media: 'homepage/1' },
  { slug: 'project-five', title: 'Project five', year: '2023', category: 'Music video', media: 'homepage/2' },
  { slug: 'project-six', title: 'Project six', year: '2023', category: 'Wedding film', media: 'homepage/3' },
];

/** Every visible project, in Projects page order: from the last Publish, else the placeholders. */
export const projects: Project[] = published ?? placeholderProjects;

/** Placeholder text until each project has its own description. */
const placeholderDescription =
  'A short description of the project goes here: who it was for, where it was shot, and what the film set out to do. ' +
  'Add a line or two about the people in it, the crew, and anything worth knowing before watching. ' +
  'This text is a placeholder and will be replaced with the real description for each project.';

/** Placeholder row of films for projects without their own `gallery`: four clips cycling the three loops in R2. */
const loopFolders = ['homepage/1', 'homepage/2', 'homepage/3'];
const placeholderCaptions = ['[the journey]', '[in search of rocks]', '[the city at dusk]', '[the last light]'];

/** A project's row of films and its description, with placeholders filled in where missing. */
export function projectPage(p: Project) {
  const start = Math.max(0, loopFolders.indexOf(p.media ?? ''));
  const gallery: GalleryItem[] =
    p.gallery ??
    placeholderCaptions.map((caption, i) => {
      const media = loopFolders[(start + i) % loopFolders.length];
      // the first loop already has its caption burned into the picture
      return { media, caption: media === 'homepage/1' ? undefined : caption };
    });
  return { description: p.description ?? placeholderDescription, gallery };
}

/**
 * The landing page: one full-screen scroll scene per project, in the same order as `projects`.
 * To feature only some, list them instead, e.g. [{ kind: 'project', project: 'project-two' }, ...].
 */
export const scenes: Scene[] = (published ? projects.filter((p) => p.featured) : projects)
  .slice()
  .sort((a, b) => (a.homeOrder ?? 0) - (b.homeOrder ?? 0))
  .map((p) => ({ kind: 'project', project: p.slug }));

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
