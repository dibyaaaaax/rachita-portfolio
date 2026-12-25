/**
 * Site-wide text and settings live here. Projects with their videos and pictures, and the About page's
 * bio, email and photo, come from the content database through /admin: each Publish writes
 * content/site.json to R2, and the build downloads it (scripts/fetch-content.mjs). Until the first Publish, the placeholder projects
 * and About text below are used.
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
  /** Or: a folder made by scripts/encode-film (the whole video with sound) */
  film?: string;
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

/**
 * What the home page (/) shows:
 *  - 'works':  the Works list (the same page as /projects/, which then redirects to /)
 *  - 'scenes': the full-screen scroll scenes, one per featured project, with Works opening in place
 * The scenes landing page is switched off for now; set this to 'scenes' to bring it back.
 */
export const LANDING: 'works' | 'scenes' = 'works';
const worksHref = LANDING === 'works' ? '/' : '/projects/';

/** The About page until it is edited in /admin (and what "Use the original photo" there goes back to). */
export const aboutDefaults = {
  email: 'rachitasulabh@gmail.com',
  bio: [
    'Born and raised in Nepal, Rachita Sulabh is an architect and visual storyteller working across Nepal and India. Growing up in Kathmandu, Nepal and later living in different parts of India like Delhi, Mumbai and Auroville, she has always been fascinated by different cultures and ways of living. She explores the relationship between cultural identity and the built environment.',
    'Her work centres on the quiet observation of daily life, isolating moments where time feels still. Through the unforced details of the everyday, she documents the small, ordinary moments that are common to human experiences.',
  ],
  /** In public/ */
  background: { webp: '/about/bg.webp', jpg: '/about/bg.jpg', alt: 'Rachita looking out over the hills and snow peaks of Upper Mustang' },
};
const edits = snapshot?.about;
/** An empty line starts a new paragraph. */
const paragraphs = (text: string) => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

export const site = {
  name: 'Rachita Sulabh',
  role: 'Filmmaker and videographer',
  location: 'Based in India, filming anywhere',
  description:
    'Rachita is a filmmaker and videographer making brand films, short films, music videos and weddings.',
  email: edits?.email || aboutDefaults.email,
  social: [
    { label: 'Instagram', href: 'https://instagram.com/' },
    { label: 'Vimeo', href: 'https://vimeo.com/' },
    { label: 'YouTube', href: 'https://youtube.com/' },
  ],
  /** Header links. Works goes to the Works list (the home page while LANDING is 'works'). */
  nav: [
    { label: 'Works', href: worksHref },
    { label: 'About', href: '/about/' },
  ],
  intro: {
    headline: 'Rachita',
    line: 'Films for brands, artists and people who want their story told with care.',
  },
  about: {
    /** The About page's bio, one string per paragraph */
    bio: edits?.bio ? paragraphs(edits.bio) : aboutDefaults.bio,
    /** Full-screen picture behind the About page */
    background: aboutDefaults.background,
    /** Or: the photo uploaded through /admin, which takes its place (folder in R2, like a project's pictures) */
    photo: edits?.photo ?? null,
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
  /** Or: a folder made by scripts/encode-film (the whole video with sound) */
  film?: string;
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
  /** One video file in the bucket (MP4, or an H.264 .mov) or a full https:// URL. Plays with sound on loop, one film at a time. */
  video?: string;
  /** Or: a folder made by scripts/encode-film (the whole video with sound) */
  film?: string;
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
    slug: 'the-last-kingdom-of-lo', title: 'The Last Kingdom of Lo', year: '2022', category: 'Travel', tags: ['Nepal'],
    description:
      "Upper Mustang, once the Kingdom of Lo, sits in the rain shadow of the Himalaya, a high desert of eroded cliffs, ochre canyons and wind-cut ridgelines. Cut off from outside visitors until 1992, it has kept much of its Tibetan Buddhist culture intact. Walled settlements, cave monasteries and whitewashed chortens line the old trade route to Tibet. Life here follows the seasons. Families grow barley and buckwheat in narrow irrigated fields, herd goats and yaks, and many leave for lower altitudes when winter closes the passes. This series documents the terrain and the people who have shaped their lives around it, from the elders who maintain the monasteries to the children walking between villages. It looks at a place where the landscape sets the terms of daily life.",
    media: 'homepage/1',
    gallery: bucketGallery('projects/1', ['1.mov', '2.mov', '3.mov', '4.mov', '5.mov', '6.mov', '7.mov']),
  },
  {
    slug: 'the-hour-the-river-wakes', title: 'The Hour the River Wakes', year: '2025', category: 'Culture', tags: ['India'],
    description:
      "At five in the morning, the banks of the Maheshwar River are already busy. Before the light is full, people arrive to bathe, wash clothes, collect water and prepare offerings. This series documents that early hour, when ordinary chores and worship happen side by side. Nothing is staged. The videos follow the quiet rhythm of a community starting its day, and show how closely daily life and faith are tied to the water.",
    media: 'homepage/2',
    gallery: bucketGallery('projects/2', ['1.mov', '2.mov', '3.mov', '4.mov', '5.mov', '6.mov', '7.mov', '8.mov'], '3 / 2'),
  },
  {
    slug: 'silently-observing', title: 'Silently Observing', year: '2026', category: 'Craft & Heritage', tags: ['Nepal'],
    description:
      "Silently Observing is a quiet portrait of Bhaktapur, the medieval city on the eastern edge of the Kathmandu Valley. The film moves through courtyards and narrow lanes, where daily life continues around centuries-old architecture. Potters, shopkeepers and neighbours go about their routines in spaces that have changed little in generations. Among the crafts that sustain the city is handmade Nepali paper, produced at the Peacock Shop. The film does not narrate or intervene. It simply watches, and shows how closely the work of the hands is tied to the place that holds it.",
    media: 'homepage/3',
    gallery: bucketGallery(
      'projects/3',
      ['1.mov', '2.mov', '3.mov', '4.mov', '5.jpg', '6.mov', '7.jpg', '8.mov', '9.jpg'],
      '3 / 2'
    ),
  },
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
      film: s.film ?? p?.film,
      poster: s.poster ?? p?.poster,
      href: s.href ?? (p ? `/projects/${p.slug}/` : undefined),
    };
  });
}
