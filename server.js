const express = require('express');
const Database = require('better-sqlite3');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 8080;
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'nanoship.db');
const MEDIA_DIR = process.env.MEDIA_DIR || path.join(__dirname, 'uploads');
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const APK_URL = process.env.APK_URL || '';
const APK_PATH = process.env.APK_PATH || path.join(__dirname, 'downloads', 'nanoship.apk');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
fs.mkdirSync(MEDIA_DIR, { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('busy_timeout = 5000');
db.pragma('synchronous = NORMAL');
db.pragma('foreign_keys = ON');

// Schema
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  status TEXT DEFAULT 'active',
  terms_accepted_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  dob TEXT NOT NULL,
  gender TEXT NOT NULL,
  interested_in TEXT DEFAULT 'women,men,non-binary',
  city TEXT DEFAULT '',
  bio TEXT DEFAULT '',
  color TEXT DEFAULT 'grad-sunset',
  is_private INTEGER DEFAULT 0,
  fresh_start INTEGER DEFAULT 0,
  avatar TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS follows_all (
  follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  followee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'accepted',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (follower_id, followee_id)
);
CREATE VIEW IF NOT EXISTS follows AS
  SELECT follower_id, followee_id, created_at FROM follows_all WHERE status = 'accepted';
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT,
  caption TEXT,
  color TEXT DEFAULT 'grad-ocean',
  media_file TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS post_likes (
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, user_id)
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS blocks (
  blocker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (blocker_id, blocked_id)
);
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id INTEGER,
  target_user_id INTEGER,
  target_post_id INTEGER,
  reason TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS downloads (
  day_hash TEXT PRIMARY KEY,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);

app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(pw, stored) {
  const [salt, key] = stored.split(':');
  const derived = crypto.scryptSync(pw, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
}

function isAdult(dob) {
  const d = new Date(dob);
  if (isNaN(d)) return false;
  const age = (Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000);
  return age >= 18;
}

function getAuthUser(req) {
  const token = req.cookies.ns_session;
  if (!token) return null;
  const row = db.prepare(`
    SELECT u.id, u.email, u.status, u.terms_accepted_at, p.username, p.name, p.city, p.bio, p.color, p.is_private, p.fresh_start, p.gender, p.interested_in
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN profiles p ON p.user_id = u.id
    WHERE s.token = ? AND s.expires_at > ? AND u.status = 'active'
  `).get(token, Date.now());
  return row || null;
}

function requireAuth(req, res, next) {
  const user = getAuthUser(req);
  if (!user) return res.status(401).json({ error: 'Please log in' });
  req.user = user;
  next();
}

// Health check
app.get('/healthz', (req, res) => res.json({ ok: true }));

// Website download stats
app.get('/api/stats', (req, res) => {
  const row = db.prepare('SELECT COUNT(*) as count FROM downloads').get();
  res.json({ downloads: row ? row.count : 0 });
});

// APK Download endpoint
app.get('/download/nanoship.apk', (req, res) => {
  const ip = req.headers['fly-client-ip'] || req.ip || '0.0.0.0';
  const day = new Date().toISOString().slice(0, 10);
  const hash = crypto.createHash('sha256').update(`${ip}:${day}`).digest('hex');

  if (APK_URL) {
    db.prepare('INSERT OR IGNORE INTO downloads (day_hash) VALUES (?)').run(hash);
    return res.redirect(302, APK_URL);
  }
  if (fs.existsSync(APK_PATH)) {
    db.prepare('INSERT OR IGNORE INTO downloads (day_hash) VALUES (?)').run(hash);
    return res.download(APK_PATH, 'nanoship.apk');
  }
  res.status(404).send('APK not uploaded yet. Set APK_URL or place nanoship.apk in downloads/.');
});

// Auth routes
app.post('/api/signup', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password || password.length < 8) {
    return res.status(400).json({ error: 'Valid email and 8+ char password required' });
  }
  try {
    const info = db.prepare('INSERT INTO users (email, password_hash, terms_accepted_at) VALUES (?, ?, ?)').run(
      email.toLowerCase().trim(),
      hashPassword(password),
      new Date().toISOString()
    );
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(
      token, info.lastInsertRowid, Date.now() + 7 * 24 * 3600 * 1000
    );
    res.cookie('ns_session', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 3600 * 1000
    });
    res.json({ ok: true, id: info.lastInsertRowid });
  } catch (e) {
    res.status(409).json({ error: 'Email already registered' });
  }
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get((email || '').toLowerCase().trim());
  if (!user || user.status !== 'active' || !verifyPassword(password || '', user.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(
    token, user.id, Date.now() + 7 * 24 * 3600 * 1000
  );
  res.cookie('ns_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 3600 * 1000
  });
  res.json({ ok: true });
});

app.post('/api/logout', (req, res) => {
  const token = req.cookies.ns_session;
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  res.clearCookie('ns_session');
  res.json({ ok: true });
});

app.get('/api/me', requireAuth, (req, res) => {
  res.json(req.user);
});

app.put('/api/me', requireAuth, (req, res) => {
  const { username, name, dob, gender, interested_in, city, bio, color, is_private, fresh_start } = req.body || {};
  if (!username || !/^[a-zA-Z0-9._]{3,20}$/.test(username)) {
    return res.status(400).json({ error: 'Username must be 3-20 alphanumeric/dot/underscore chars' });
  }
  if (dob && !isAdult(dob)) {
    return res.status(403).json({ error: 'nanoship is strictly for adults 18+' });
  }
  db.prepare(`
    INSERT INTO profiles (user_id, username, name, dob, gender, interested_in, city, bio, color, is_private, fresh_start)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      username=excluded.username, name=excluded.name, gender=excluded.gender,
      interested_in=excluded.interested_in, city=excluded.city, bio=excluded.bio,
      color=excluded.color, is_private=excluded.is_private, fresh_start=excluded.fresh_start
  `).run(
    req.user.id, username.toLowerCase(), (name || username).slice(0, 40),
    dob || '2000-01-01', gender || 'other',
    interested_in || 'women,men,non-binary', (city || '').slice(0, 40),
    (bio || '').slice(0, 150), color || 'grad-sunset',
    is_private ? 1 : 0, fresh_start ? 1 : 0
  );
  res.json({ ok: true });
});

app.delete('/api/me', requireAuth, (req, res) => {
  db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
  res.clearCookie('ns_session');
  res.json({ ok: true });
});

// Feed
app.get('/api/feed', requireAuth, (req, res) => {
  const scope = req.query.scope === 'public' ? 'public' : 'following';
  let rows;
  if (scope === 'public') {
    rows = db.prepare(`
      SELECT p.*, pr.username, pr.name, pr.city, pr.color as avatar_color,
        (SELECT COUNT(*) FROM post_likes pl WHERE pl.post_id = p.id) as likes,
        EXISTS(SELECT 1 FROM post_likes pl WHERE pl.post_id = p.id AND pl.user_id = ?) as liked
      FROM posts p
      JOIN profiles pr ON pr.user_id = p.user_id
      WHERE pr.is_private = 0
        AND p.user_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?)
        AND p.user_id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id = ?)
      ORDER BY p.id DESC LIMIT 50
    `).all(req.user.id, req.user.id, req.user.id);
  } else {
    rows = db.prepare(`
      SELECT p.*, pr.username, pr.name, pr.city, pr.color as avatar_color,
        (SELECT COUNT(*) FROM post_likes pl WHERE pl.post_id = p.id) as likes,
        EXISTS(SELECT 1 FROM post_likes pl WHERE pl.post_id = p.id AND pl.user_id = ?) as liked
      FROM posts p
      JOIN profiles pr ON pr.user_id = p.user_id
      WHERE (p.user_id = ? OR p.user_id IN (SELECT followee_id FROM follows WHERE follower_id = ?))
      ORDER BY p.id DESC LIMIT 50
    `).all(req.user.id, req.user.id, req.user.id);
  }
  res.json(rows);
});

app.post('/api/posts', requireAuth, (req, res) => {
  const { text, caption, color } = req.body || {};
  if (!text && !caption) return res.status(400).json({ error: 'Post cannot be empty' });
  const info = db.prepare('INSERT INTO posts (user_id, text, caption, color) VALUES (?, ?, ?, ?)').run(
    req.user.id, (text || '').slice(0, 220), (caption || '').slice(0, 220), color || 'grad-sunset'
  );
  res.json({ ok: true, id: info.lastInsertRowid });
});

app.post('/api/posts/:id/like', requireAuth, (req, res) => {
  const pid = Number(req.params.id);
  const exists = db.prepare('SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?').get(pid, req.user.id);
  if (exists) {
    db.prepare('DELETE FROM post_likes WHERE post_id = ? AND user_id = ?').run(pid, req.user.id);
  } else {
    db.prepare('INSERT INTO post_likes (post_id, user_id) VALUES (?, ?)').run(pid, req.user.id);
  }
  res.json({ ok: true, liked: !exists });
});

// Follow & Discover
app.get('/api/suggested', requireAuth, (req, res) => {
  const rows = db.prepare(`
    SELECT user_id, username, name, city, bio, color, fresh_start, is_private
    FROM profiles
    WHERE user_id != ?
      AND user_id NOT IN (SELECT followee_id FROM follows_all WHERE follower_id = ?)
      AND user_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?)
    LIMIT 20
  `).all(req.user.id, req.user.id, req.user.id);
  res.json(rows);
});

app.post('/api/follow', requireAuth, (req, res) => {
  const { target_id } = req.body || {};
  if (!target_id || target_id === req.user.id) return res.status(400).json({ error: 'Invalid target' });
  const existing = db.prepare('SELECT status FROM follows_all WHERE follower_id = ? AND followee_id = ?').get(req.user.id, target_id);
  if (existing) {
    db.prepare('DELETE FROM follows_all WHERE follower_id = ? AND followee_id = ?').run(req.user.id, target_id);
    return res.json({ status: 'none' });
  }
  const target = db.prepare('SELECT is_private FROM profiles WHERE user_id = ?').get(target_id);
  const status = target && target.is_private ? 'pending' : 'accepted';
  db.prepare('INSERT INTO follows_all (follower_id, followee_id, status) VALUES (?, ?, ?)').run(req.user.id, target_id, status);
  res.json({ status });
});

// Admin routes
function requireAdmin(req, res, next) {
  if (!ADMIN_KEY || req.headers['x-admin-key'] !== ADMIN_KEY) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
}
app.get('/api/admin/reports', requireAdmin, (req, res) => {
  res.json(db.prepare('SELECT * FROM reports ORDER BY id DESC LIMIT 100').all());
});
app.post('/api/admin/ban', requireAdmin, (req, res) => {
  const { id } = req.body || {};
  if (!id) return res.status(400).json({ error: 'User id required' });
  db.prepare("UPDATE users SET status = 'banned' WHERE id = ?").run(id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  res.json({ ok: true });
});

// Static hosting
app.use('/app', express.static(path.join(__dirname, 'public/app')));
app.use(express.static(path.join(__dirname, 'public')));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`nanoship running on http://0.0.0.0:${PORT}`);
});
