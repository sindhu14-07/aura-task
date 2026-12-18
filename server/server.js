const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(__dirname, 'data');
const USER_DATA_DIR = path.join(DATA_DIR, 'users');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SECRET_FILE = path.join(DATA_DIR, '.secret');

const SESSION_COOKIE = 'auratask_session';
const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

// Ensure data directories exist
function ensureDataDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(USER_DATA_DIR)) fs.mkdirSync(USER_DATA_DIR, { recursive: true });
  if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, '[]', 'utf8');
}

ensureDataDirs();

// Load or generate persistent HMAC secret for signing session tokens
function getSessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (fs.existsSync(SECRET_FILE)) {
    return fs.readFileSync(SECRET_FILE, 'utf8').trim();
  }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, secret, 'utf8');
  return secret;
}

const SESSION_SECRET = getSessionSecret();

/* --------------------------------------------------------------------------
   Security & Crypto Helpers
   -------------------------------------------------------------------------- */
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, expectedHash) {
  const { hash } = hashPassword(password, salt);
  const hashBuf = Buffer.from(hash, 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (hashBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(hashBuf, expectedBuf);
}

function signToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

/* --------------------------------------------------------------------------
   JSON File Storage Helpers
   -------------------------------------------------------------------------- */
function readUsers() {
  try {
    const raw = fs.readFileSync(USERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeUsers(users) {
  const tmpFile = USERS_FILE + '.tmp';
  fs.writeFileSync(tmpFile, JSON.stringify(users, null, 2), 'utf8');
  fs.renameSync(tmpFile, USERS_FILE);
}

function getUserDataPath(userId) {
  const safeId = String(userId).replace(/[^a-zA-Z0-9_-]/g, '');
  return path.join(USER_DATA_DIR, `${safeId}.json`);
}

function readUserData(userId) {
  const filePath = getUserDataPath(userId);
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function writeUserData(userId, data) {
  const filePath = getUserDataPath(userId);
  const tmpFile = filePath + '.tmp';
  fs.writeFileSync(tmpFile, JSON.stringify(data), 'utf8');
  fs.renameSync(tmpFile, filePath);
}

/* --------------------------------------------------------------------------
   HTTP Request / Response Helpers
   -------------------------------------------------------------------------- */
function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      cookies[key] = decodeURIComponent(val);
    }
  });
  return cookies;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    let bytes = 0;
    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      body += chunk.toString('utf8');
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(JSON.stringify(data));
}

function buildSessionCookie(token, remember = false) {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax'
  ];
  if (remember) {
    parts.push(`Max-Age=${30 * 24 * 60 * 60}`);
  }
  return parts.join('; ');
}

function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function getAuthenticatedUser(req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  const payload = verifyToken(token);
  if (!payload) return null;

  const users = readUsers();
  const user = users.find((u) => u.id === payload.uid);
  if (!user) return null;

  return { id: user.id, name: user.name, email: user.email };
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/* --------------------------------------------------------------------------
   API Route Handler
   -------------------------------------------------------------------------- */
async function handleApi(req, res, pathname) {
  // POST /api/auth/register
  if (req.method === 'POST' && pathname === '/api/auth/register') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      return sendJson(res, err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400, { error: 'Invalid request body.' });
    }

    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!name || name.length < 2) {
      return sendJson(res, 400, { error: 'Please enter your name (at least 2 characters).' });
    }
    if (!isValidEmail(email)) {
      return sendJson(res, 400, { error: 'Please enter a valid email address.' });
    }
    if (password.length < 6) {
      return sendJson(res, 400, { error: 'Password must be at least 6 characters long.' });
    }

    const users = readUsers();
    if (users.some((u) => u.email === email)) {
      return sendJson(res, 409, { error: 'An account with this email already exists.' });
    }

    const { salt, hash } = hashPassword(password);
    const newUser = {
      id: 'usr_' + crypto.randomUUID(),
      name,
      email,
      passwordHash: hash,
      salt,
      createdAt: new Date().toISOString()
    };

    users.push(newUser);
    writeUsers(users);

    const ttlMs = 30 * 24 * 60 * 60 * 1000;
    const token = signToken({ uid: newUser.id, exp: Date.now() + ttlMs });

    return sendJson(
      res,
      201,
      { user: { id: newUser.id, name: newUser.name, email: newUser.email } },
      { 'Set-Cookie': buildSessionCookie(token, true) }
    );
  }

  // POST /api/auth/login
  if (req.method === 'POST' && pathname === '/api/auth/login') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      return sendJson(res, err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400, { error: 'Invalid request body.' });
    }

    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const remember = Boolean(body.remember);

    if (!isValidEmail(email) || !password) {
      return sendJson(res, 400, { error: 'Please enter both email and password.' });
    }

    const users = readUsers();
    const user = users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
      return sendJson(res, 401, { error: 'Invalid email or password.' });
    }

    const ttlMs = remember ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    const token = signToken({ uid: user.id, exp: Date.now() + ttlMs });

    return sendJson(
      res,
      200,
      { user: { id: user.id, name: user.name, email: user.email } },
      { 'Set-Cookie': buildSessionCookie(token, remember) }
    );
  }

  // POST /api/auth/logout
  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    return sendJson(
      res,
      200,
      { ok: true },
      { 'Set-Cookie': clearSessionCookie() }
    );
  }

  // GET /api/auth/me
  if (req.method === 'GET' && pathname === '/api/auth/me') {
    const user = getAuthenticatedUser(req);
    if (!user) {
      return sendJson(res, 401, { error: 'Not authenticated.' });
    }
    return sendJson(res, 200, { user });
  }

  // GET /api/data
  if (req.method === 'GET' && pathname === '/api/data') {
    const user = getAuthenticatedUser(req);
    if (!user) {
      return sendJson(res, 401, { error: 'Not authenticated.' });
    }
    const data = readUserData(user.id);
    return sendJson(res, 200, { data });
  }

  // PUT /api/data
  if (req.method === 'PUT' && pathname === '/api/data') {
    const user = getAuthenticatedUser(req);
    if (!user) {
      return sendJson(res, 401, { error: 'Not authenticated.' });
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      return sendJson(res, err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400, { error: 'Invalid request body.' });
    }

    const payload = {
      profile: body.profile || { name: user.name, streak: 1, lastActiveDate: '' },
      tasks: Array.isArray(body.tasks) ? body.tasks : [],
      moods: body.moods && typeof body.moods === 'object' ? body.moods : {},
      habits: Array.isArray(body.habits) ? body.habits : [],
      updatedAt: new Date().toISOString()
    };

    writeUserData(user.id, payload);
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 404, { error: 'API endpoint not found.' });
}

/* --------------------------------------------------------------------------
   Main HTTP Server
   -------------------------------------------------------------------------- */
const server = http.createServer((req, res) => {
  let safeUrl;
  try {
    safeUrl = decodeURIComponent(req.url.split('?')[0]);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    return res.end('400 Bad Request');
  }

  // Health check endpoint for cloud deployments
  if (req.method === 'GET' && safeUrl === '/health') {
    return sendJson(res, 200, { status: 'ok', service: 'auratask' });
  }

  // Handle API routes
  if (safeUrl.startsWith('/api/')) {
    return handleApi(req, res, safeUrl).catch((err) => {
      console.error('API Error:', err);
      sendJson(res, 500, { error: 'Internal server error.' });
    });
  }

  // Static file serving
  let relativePath = safeUrl === '/' ? 'index.html' : safeUrl.replace(/^\/+/, '');
  let filePath = path.normalize(path.join(ROOT_DIR, relativePath));

  // Security: Prevent path traversal & block access to server/ and .git/
  if (
    !filePath.startsWith(ROOT_DIR) ||
    relativePath.startsWith('server') ||
    relativePath.startsWith('.git')
  ) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('403 Forbidden');
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('404 Not Found');
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache'
    });

    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, () => {
  console.log(`=========================================`);
  console.log(` AuraTask Server running successfully!`);
  console.log(` URL: http://localhost:${PORT}/`);
  console.log(` Login: http://localhost:${PORT}/login.html`);
  console.log(` Root Directory: ${ROOT_DIR}`);
  console.log(`=========================================`);
});
