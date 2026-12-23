-- Projects and their media (videos and pictures). Files live in R2; this database holds what the site says about them.
CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,          -- page address: /projects/<slug>/
  title TEXT NOT NULL,
  year INTEGER,
  category TEXT,
  tags TEXT NOT NULL DEFAULT '[]',    -- JSON list of strings
  description TEXT,
  cover_media_id TEXT,                -- video shown on the Projects list and the landing scene
  sort_order INTEGER NOT NULL DEFAULT 0,  -- position on the Projects page
  featured INTEGER NOT NULL DEFAULT 0,    -- 1 = full-screen scene on the landing page
  home_order INTEGER NOT NULL DEFAULT 0,  -- position on the landing page
  visible INTEGER NOT NULL DEFAULT 0,     -- 0 = hidden: kept here, left out of the site
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE media (
  id TEXT PRIMARY KEY,                -- also the R2 folder name: media/<id>/
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                 -- 'video' | 'image'
  format TEXT NOT NULL,               -- 'film' (encode-film output) | 'cover' (encode-loop output, cover only) | 'loop-folder' (encode-loop output, older uploads) | 'mp4' (video.mp4 + poster.jpg) | 'image' (resized set) | 'file' (r2_prefix is one file)
  r2_prefix TEXT NOT NULL,            -- folder in R2, no trailing slash, e.g. media/abc or homepage/1
  status TEXT NOT NULL DEFAULT 'ready',   -- 'uploading' | 'processing' | 'ready' | 'failed'
  source_key TEXT,                    -- uploaded original awaiting processing (deleted once processed)
  clip_start TEXT,                    -- where processing starts in the source, e.g. 00:00:05
  clip_seconds REAL,                  -- how long the processed loop is
  error TEXT,
  width INTEGER,
  height INTEGER,
  duration_s REAL,
  bytes INTEGER,
  caption TEXT,                       -- line shown over the item, e.g. "[the journey]"
  alt TEXT,                           -- picture description for screen readers
  sort_order INTEGER NOT NULL DEFAULT 0,  -- position in the project's row
  in_gallery INTEGER NOT NULL DEFAULT 1,  -- 0 = only used as the cover
  created_at TEXT NOT NULL
);
CREATE INDEX media_by_project ON media(project_id, sort_order);

-- Site-wide values; publish history.
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE publishes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  by TEXT,
  snapshot_key TEXT NOT NULL,
  build_id TEXT,
  error TEXT
);
