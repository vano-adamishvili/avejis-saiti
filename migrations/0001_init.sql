CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  image_key TEXT,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  description TEXT NOT NULL DEFAULT '',
  material TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '',
  dimensions TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  featured INTEGER NOT NULL DEFAULT 0,
  featured_sort INTEGER NOT NULL DEFAULT 0,
  cover_photo_id INTEGER,
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  published_at TEXT
);
CREATE INDEX idx_projects_status ON projects(status, published_at);
CREATE INDEX idx_projects_category ON projects(category_id);

-- ძველი ბმულები: თუ პროექტის მისამართი შეიცვალა, ძველი აქ რჩება და გადამისამართდება
CREATE TABLE slug_redirects (
  old_slug TEXT PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  key_lg TEXT NOT NULL,
  key_sm TEXT NOT NULL,
  width INTEGER NOT NULL DEFAULT 0,
  height INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_photos_project ON photos(project_id, sort);

CREATE TABLE admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  pass_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE login_attempts (
  ip TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX idx_login_attempts ON login_attempts(ip, ts);

INSERT INTO categories (slug, name, sort) VALUES
  ('samzareulo', 'სამზარეულო', 1),
  ('sadzinebeli', 'საძინებელი', 2),
  ('misaghebi', 'მისაღები', 3),
  ('garderobi', 'გარდერობი', 4),
  ('shemosasvleli', 'შემოსასვლელი', 5);

INSERT INTO settings (key, value) VALUES
  ('business_name', 'ავეჯის სახელოსნო'),
  ('hero_title', 'ავეჯი თქვენი სივრცისთვის'),
  ('hero_text', 'ვამზადებთ სამზარეულოს, გარდერობს და სხვა ავეჯს თქვენი ოთახის ზომებზე.'),
  ('facebook_url', 'https://www.facebook.com/profile.php?id=61576350453268'),
  ('phone', ''),
  ('phone2', ''),
  ('whatsapp', ''),
  ('messenger_url', ''),
  ('instagram_url', ''),
  ('service_area', ''),
  ('work_hours', ''),
  ('cta_title', 'გაქვთ იდეა ან ესკიზი?'),
  ('cta_text', 'მოგვწერეთ — ერთად შევარჩევთ ზომებს, მასალას და ვადას.'),
  ('logo_key', ''),
  ('hero_image_key', ''),
  ('hero_image_mobile_key', ''),
  ('hero_position', '50% 50%'),
  ('hero_position_mobile', '50% 50%');
