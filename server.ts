import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import Database from 'better-sqlite3';
import multer from 'multer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'docuforge.db');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Runtime HMAC signing secret — reads SESSION_SECRET from env or generates a strong ephemeral key
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

// Optional environment-configured emergency/initial admin account
const ENV_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD?.trim() || '';
const ENV_ADMIN_EMAIL = (process.env.ADMIN_EMAIL?.trim() || 'admin@docuforge.local').toLowerCase();
const ENV_ADMIN_CONFIGURED = ENV_ADMIN_PASSWORD.length >= 8;

// ---------------------------------------------------------------------------
// SQLite Initialization
// ---------------------------------------------------------------------------
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'operator')),
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS employee_documents (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    file_name TEXT,
    stored_name TEXT,
    mime_type TEXT,
    file_size INTEGER,
    has_file INTEGER NOT NULL DEFAULT 0,
    issued_at TEXT,
    expires_at TEXT,
    notes TEXT,
    uploaded_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_employee_docs_client ON employee_documents(client_id);
`);

// ---------------------------------------------------------------------------
// Security & Crypto Helpers
// ---------------------------------------------------------------------------
interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'operator';
  active: boolean;
  createdAt: string;
}

interface TokenPayload {
  sub: string;
  email: string;
  name: string;
  role: 'admin' | 'operator';
  iat: number;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function signToken(user: AuthUser): string {
  const now = Date.now();
  const payload: TokenPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp <= Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

function isValidIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

// Simple in-memory rate limiter for auth endpoints
const authRateMap = new Map<string, { count: number; resetAt: number }>();
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 25;

function authRateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = authRateMap.get(ip);

  if (!entry || entry.resetAt <= now) {
    authRateMap.set(ip, { count: 1, resetAt: now + AUTH_WINDOW_MS });
    next();
    return;
  }

  if (entry.count >= AUTH_MAX_ATTEMPTS) {
    res.status(429).json({
      error: 'Muitas tentativas de autenticação. Aguarde alguns minutos e tente novamente.',
    });
    return;
  }

  entry.count += 1;
  next();
}

// ---------------------------------------------------------------------------
// File Upload Validation & Path Confinement
// ---------------------------------------------------------------------------
const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const ALLOWED_DOC_CATEGORIES = new Set([
  'rg_cnh',
  'cpf',
  'comprovante_residencia',
  'cartao_vacina',
  'aso',
  'certificado_nr',
  'ctps',
  'titulo_eleitor_pis',
  'foto_3x4',
  'outros',
]);

function matchesMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 4) return false;
  if (mimeType === 'application/pdf') {
    return buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function safeUploadPath(storedName: string): string | null {
  if (!/^[a-f0-9-]+\.(pdf|jpg|png|webp)$/.test(storedName)) {
    return null;
  }
  const resolved = path.resolve(UPLOADS_DIR, storedName);
  const rootPrefix = UPLOADS_DIR.endsWith(path.sep) ? UPLOADS_DIR : `${UPLOADS_DIR}${path.sep}`;
  if (!resolved.startsWith(rootPrefix)) {
    return null;
  }
  return resolved;
}

function removeStoredFileSafe(storedName?: string | null): void {
  if (!storedName) return;
  const fullPath = safeUploadPath(storedName);
  if (fullPath && fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // Ignore cleanup errors on already-removed files
    }
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 MB
    files: 1,
  },
});

// ---------------------------------------------------------------------------
// Database Row Mappers
// ---------------------------------------------------------------------------
interface DbUserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: 'admin' | 'operator';
  active: number;
  created_at: string;
}

interface DbDocRow {
  id: string;
  client_id: string;
  category: string;
  title: string;
  file_name: string | null;
  stored_name: string | null;
  mime_type: string | null;
  file_size: number | null;
  has_file: number;
  issued_at: string | null;
  expires_at: string | null;
  notes: string | null;
  uploaded_at: string;
}

function mapUserRow(row: DbUserRow): AuthUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    active: row.active === 1,
    createdAt: row.created_at,
  };
}

function mapDocRow(row: DbDocRow) {
  return {
    id: row.id,
    category: row.category,
    title: row.title,
    fileName: row.file_name || undefined,
    mimeType: row.mime_type || undefined,
    fileSize: row.file_size ?? undefined,
    hasFile: row.has_file === 1 && Boolean(row.stored_name),
    issuedAt: row.issued_at || undefined,
    expiresAt: row.expires_at || undefined,
    notes: row.notes || undefined,
    uploadedAt: row.uploaded_at,
  };
}

function countAdminUsers(): number {
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'")
    .get() as { cnt: number };
  return row.cnt;
}

function countActiveAdmins(): number {
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin' AND active = 1")
    .get() as { cnt: number };
  return row.cnt;
}

// ---------------------------------------------------------------------------
// Express App & Middlewares
// ---------------------------------------------------------------------------
const app = express();
app.disable('x-powered-by');

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

app.use(express.json({ limit: '12mb' }));

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Token inválido ou expirado. Faça login novamente.' });
    return;
  }

  if (payload.sub === 'env-admin' && ENV_ADMIN_CONFIGURED) {
    req.authUser = {
      id: 'env-admin',
      name: 'Administrador',
      email: ENV_ADMIN_EMAIL,
      role: 'admin',
      active: true,
      createdAt: new Date(0).toISOString(),
    };
    next();
    return;
  }

  const row = db
    .prepare('SELECT id, name, email, password_hash, role, active, created_at FROM users WHERE id = ?')
    .get(payload.sub) as DbUserRow | undefined;

  if (!row || row.active !== 1) {
    res.status(401).json({ error: 'Conta desativada ou removida. Contate o administrador.' });
    return;
  }

  req.authUser = mapUserRow(row);
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Acesso restrito a administradores.' });
    return;
  }
  next();
}

// ---------------------------------------------------------------------------
// Auth Routes
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/auth/status', (_req, res) => {
  const adminCount = countAdminUsers();
  const needsSetup = adminCount === 0 && !ENV_ADMIN_CONFIGURED;
  res.json({
    needsSetup,
    envAdminConfigured: ENV_ADMIN_CONFIGURED,
  });
});

app.post('/api/auth/setup', authRateLimit, (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (name.length < 2 || name.length > 100) {
    res.status(400).json({ error: 'Informe um nome válido para o administrador.' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Informe um endereço de e-mail válido.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'A senha deve ter no mínimo 8 caracteres.' });
    return;
  }

  const claimAdminTx = db.transaction(() => {
    if (ENV_ADMIN_CONFIGURED || countAdminUsers() > 0) {
      return null;
    }

    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const passwordHash = hashPassword(password);

    db.prepare(
      `INSERT INTO users (id, name, email, password_hash, role, active, created_at)
       VALUES (?, ?, ?, ?, 'admin', 1, ?)`
    ).run(id, name, email, passwordHash, createdAt);

    return {
      id,
      name,
      email,
      role: 'admin' as const,
      active: true,
      createdAt,
    };
  });

  try {
    const createdUser = claimAdminTx();
    if (!createdUser) {
      res.status(409).json({
        error: 'O administrador inicial já foi configurado. Use a tela de login.',
      });
      return;
    }

    const token = signToken(createdUser);
    res.status(201).json({ token, user: createdUser });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'SQLITE_CONSTRAINT_UNIQUE') {
      res.status(409).json({ error: 'Este e-mail já está cadastrado.' });
      return;
    }
    res.status(500).json({ error: 'Não foi possível criar o administrador inicial.' });
  }
});

app.post('/api/auth/login', authRateLimit, (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Informe e-mail e senha.' });
    return;
  }

  const row = db
    .prepare('SELECT id, name, email, password_hash, role, active, created_at FROM users WHERE email = ?')
    .get(email) as DbUserRow | undefined;

  if (row) {
    if (row.active !== 1) {
      res.status(403).json({ error: 'Este usuário está desativado. Contate o administrador.' });
      return;
    }
    if (!verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'E-mail ou senha inválidos.' });
      return;
    }
    const user = mapUserRow(row);
    const token = signToken(user);
    res.json({ token, user });
    return;
  }

  if (
    ENV_ADMIN_CONFIGURED &&
    email === ENV_ADMIN_EMAIL &&
    timingSafeStringEqual(password, ENV_ADMIN_PASSWORD)
  ) {
    const envUser: AuthUser = {
      id: 'env-admin',
      name: 'Administrador',
      email: ENV_ADMIN_EMAIL,
      role: 'admin',
      active: true,
      createdAt: new Date(0).toISOString(),
    };
    const token = signToken(envUser);
    res.json({ token, user: envUser });
    return;
  }

  res.status(401).json({ error: 'E-mail ou senha inválidos.' });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.authUser });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.authUser || req.authUser.id === 'env-admin') {
    res.status(400).json({
      error: 'A senha do administrador via variável de ambiente deve ser alterada no arquivo .env.',
    });
    return;
  }

  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (newPassword.length < 8 || newPassword.length > 128) {
    res.status(400).json({ error: 'A nova senha deve ter no mínimo 8 caracteres.' });
    return;
  }

  const row = db
    .prepare('SELECT password_hash FROM users WHERE id = ?')
    .get(req.authUser.id) as { password_hash: string } | undefined;

  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    res.status(401).json({ error: 'Senha atual incorreta.' });
    return;
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
    hashPassword(newPassword),
    req.authUser.id
  );

  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Admin User Management Routes
// ---------------------------------------------------------------------------
app.get('/api/users', requireAuth, requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      'SELECT id, name, email, password_hash, role, active, created_at FROM users ORDER BY created_at DESC'
    )
    .all() as DbUserRow[];
  res.json({ users: rows.map(mapUserRow) });
});

app.post('/api/users', requireAuth, requireAdmin, (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const role = req.body?.role === 'admin' ? 'admin' : req.body?.role === 'operator' ? 'operator' : null;

  if (name.length < 2 || name.length > 100) {
    res.status(400).json({ error: 'Informe um nome válido (2 a 100 caracteres).' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Informe um e-mail válido.' });
    return;
  }
  if (!role) {
    res.status(400).json({ error: 'Perfil inválido. Escolha Administrador ou Operador.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'A senha deve ter no mínimo 8 caracteres.' });
    return;
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  try {
    db.prepare(
      `INSERT INTO users (id, name, email, password_hash, role, active, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    ).run(id, name, email, hashPassword(password), role, createdAt);

    res.status(201).json({
      user: { id, name, email, role, active: true, createdAt },
    });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'SQLITE_CONSTRAINT_UNIQUE') {
      res.status(409).json({ error: 'Já existe um usuário cadastrado com este e-mail.' });
      return;
    }
    res.status(500).json({ error: 'Erro ao cadastrar usuário.' });
  }
});

app.patch('/api/users/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
  const targetId = String(req.params.id || '');
  const existing = db
    .prepare('SELECT id, name, email, password_hash, role, active, created_at FROM users WHERE id = ?')
    .get(targetId) as DbUserRow | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Usuário não encontrado.' });
    return;
  }

  const nextName =
    typeof req.body?.name === 'string' && req.body.name.trim().length >= 2
      ? req.body.name.trim().slice(0, 100)
      : existing.name;

  const nextRole: 'admin' | 'operator' =
    req.body?.role === 'admin' || req.body?.role === 'operator' ? req.body.role : existing.role;

  const nextActive =
    typeof req.body?.active === 'boolean' ? (req.body.active ? 1 : 0) : existing.active;

  const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';
  if (newPassword && (newPassword.length < 8 || newPassword.length > 128)) {
    res.status(400).json({ error: 'A nova senha deve ter no mínimo 8 caracteres.' });
    return;
  }

  if (req.authUser?.id === targetId && (nextActive === 0 || nextRole !== 'admin')) {
    res.status(400).json({ error: 'Você não pode desativar ou remover seu próprio perfil de administrador.' });
    return;
  }

  const wasActiveAdmin = existing.role === 'admin' && existing.active === 1;
  const willStillBeActiveAdmin = nextRole === 'admin' && nextActive === 1;
  if (wasActiveAdmin && !willStillBeActiveAdmin && countActiveAdmins() <= 1 && !ENV_ADMIN_CONFIGURED) {
    res.status(400).json({ error: 'Deve existir pelo menos um administrador ativo no sistema.' });
    return;
  }

  const nextHash = newPassword ? hashPassword(newPassword) : existing.password_hash;

  db.prepare(
    'UPDATE users SET name = ?, role = ?, active = ?, password_hash = ? WHERE id = ?'
  ).run(nextName, nextRole, nextActive, nextHash, targetId);

  const updated = db
    .prepare('SELECT id, name, email, password_hash, role, active, created_at FROM users WHERE id = ?')
    .get(targetId) as DbUserRow;

  res.json({ user: mapUserRow(updated) });
});

app.delete('/api/users/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
  const targetId = String(req.params.id || '');
  if (req.authUser?.id === targetId) {
    res.status(400).json({ error: 'Você não pode excluir o próprio usuário.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, role, active FROM users WHERE id = ?')
    .get(targetId) as { id: string; role: string; active: number } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Usuário não encontrado.' });
    return;
  }

  if (existing.role === 'admin' && existing.active === 1 && countActiveAdmins() <= 1 && !ENV_ADMIN_CONFIGURED) {
    res.status(400).json({ error: 'Não é possível excluir o único administrador ativo.' });
    return;
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Application State Persistence Routes (SQLite)
// ---------------------------------------------------------------------------
const ALLOWED_STATE_KEYS = new Set([
  'companies',
  'activeCompanyId',
  'clients',
  'templates',
  'services',
  'history',
  'settings',
]);

function getDocumentsGroupedByClient(): Record<string, ReturnType<typeof mapDocRow>[]> {
  const rows = db
    .prepare('SELECT * FROM employee_documents ORDER BY uploaded_at DESC')
    .all() as DbDocRow[];
  const grouped: Record<string, ReturnType<typeof mapDocRow>[]> = {};
  for (const row of rows) {
    if (!grouped[row.client_id]) {
      grouped[row.client_id] = [];
    }
    grouped[row.client_id].push(mapDocRow(row));
  }
  return grouped;
}

app.get('/api/state', requireAuth, (_req, res) => {
  const rows = db.prepare('SELECT key, value FROM app_state').all() as {
    key: string;
    value: string;
  }[];

  const state: Record<string, unknown> = {};
  for (const row of rows) {
    if (!ALLOWED_STATE_KEYS.has(row.key)) continue;
    try {
      state[row.key] = JSON.parse(row.value);
    } catch {
      // Ignore malformed rows
    }
  }

  const documentsByClient = getDocumentsGroupedByClient();

  if (Array.isArray(state.clients)) {
    state.clients = (state.clients as Record<string, unknown>[]).map((client) => {
      const id = typeof client.id === 'string' ? client.id : '';
      return {
        ...client,
        documents: documentsByClient[id] || [],
      };
    });
  }

  if (!state.settings || typeof state.settings !== 'object') {
    state.settings = { expirationWarningDays: 30 };
  }

  res.json({ state, documentsByClient });
});

app.put('/api/state/:key', requireAuth, (req, res) => {
  const key = String(req.params.key || '');
  if (!ALLOWED_STATE_KEYS.has(key)) {
    res.status(400).json({ error: 'Chave de estado inválida.' });
    return;
  }

  let valueToStore: unknown = req.body?.value;

  if (key === 'clients' && Array.isArray(valueToStore)) {
    // Strip transient documents array because employee_documents table is the authoritative store
    valueToStore = valueToStore.map((c: Record<string, unknown>) => {
      const copy = { ...c };
      delete copy.documents;
      return copy;
    });
  }

  if (key === 'settings') {
    const rawDays = Number((valueToStore as { expirationWarningDays?: unknown })?.expirationWarningDays);
    const validDays = Number.isFinite(rawDays) && rawDays >= 1 && rawDays <= 365 ? Math.round(rawDays) : 30;
    valueToStore = { expirationWarningDays: validDays };
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO app_state (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, JSON.stringify(valueToStore), now);

  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Employee Documents & Real File Storage Routes
// ---------------------------------------------------------------------------
function handleMulterError(err: unknown, _req: Request, res: Response, next: NextFunction): void {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'O arquivo ultrapassa o limite máximo permitido de 15 MB.' });
      return;
    }
    res.status(400).json({ error: 'Erro ao processar o arquivo enviado.' });
    return;
  }
  next(err);
}

app.get('/api/clients/:clientId/documents', requireAuth, (req, res) => {
  const clientId = String(req.params.clientId || '').trim();
  if (!clientId) {
    res.status(400).json({ error: 'Colaborador inválido.' });
    return;
  }

  const rows = db
    .prepare('SELECT * FROM employee_documents WHERE client_id = ? ORDER BY uploaded_at DESC')
    .all(clientId) as DbDocRow[];

  res.json({ documents: rows.map(mapDocRow) });
});

app.post(
  '/api/clients/:clientId/documents',
  requireAuth,
  upload.single('file'),
  handleMulterError,
  (req: Request, res: Response) => {
    const clientId = String(req.params.clientId || '').trim();
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const issuedAt = isValidIsoDate(req.body?.issuedAt) ? req.body.issuedAt : null;
    const expiresAt = isValidIsoDate(req.body?.expiresAt) ? req.body.expiresAt : null;
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 1000) : null;

    if (!clientId || clientId.length > 120) {
      res.status(400).json({ error: 'Identificador do colaborador inválido.' });
      return;
    }
    if (!ALLOWED_DOC_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Categoria de documento inválida.' });
      return;
    }
    if (title.length < 2 || title.length > 180) {
      res.status(400).json({ error: 'Informe um título válido para o documento.' });
      return;
    }

    let fileName: string | null = null;
    let storedName: string | null = null;
    let mimeType: string | null = null;
    let fileSize: number | null = null;
    let hasFile = 0;

    if (req.file) {
      const ext = ALLOWED_MIME_TO_EXT[req.file.mimetype];
      if (!ext) {
        res.status(400).json({
          error: 'Tipo de arquivo não permitido. Envie PDF, JPG, PNG ou WEBP.',
        });
        return;
      }
      if (!matchesMagicBytes(req.file.buffer, req.file.mimetype)) {
        res.status(400).json({
          error: 'O conteúdo do arquivo não corresponde ao formato informado (PDF, JPG, PNG ou WEBP).',
        });
        return;
      }

      storedName = `${crypto.randomUUID()}${ext}`;
      const targetPath = safeUploadPath(storedName);
      if (!targetPath) {
        res.status(500).json({ error: 'Falha ao validar caminho de armazenamento.' });
        return;
      }

      fs.writeFileSync(targetPath, req.file.buffer);
      fileName = path.basename(req.file.originalname || `documento${ext}`).slice(0, 180);
      mimeType = req.file.mimetype;
      fileSize = req.file.size;
      hasFile = 1;
    }

    const id = crypto.randomUUID();
    const uploadedAt = new Date().toISOString();

    db.prepare(
      `INSERT INTO employee_documents
       (id, client_id, category, title, file_name, stored_name, mime_type, file_size, has_file, issued_at, expires_at, notes, uploaded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      clientId,
      category,
      title,
      fileName,
      storedName,
      mimeType,
      fileSize,
      hasFile,
      issuedAt,
      expiresAt,
      notes,
      uploadedAt
    );

    const created = db
      .prepare('SELECT * FROM employee_documents WHERE id = ?')
      .get(id) as DbDocRow;

    res.status(201).json({ document: mapDocRow(created) });
  }
);

app.put(
  '/api/documents/:docId',
  requireAuth,
  upload.single('file'),
  handleMulterError,
  (req: Request, res: Response) => {
    const docId = String(req.params.docId || '').trim();
    const existing = db
      .prepare('SELECT * FROM employee_documents WHERE id = ?')
      .get(docId) as DbDocRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Documento não encontrado.' });
      return;
    }

    const category =
      typeof req.body?.category === 'string' && ALLOWED_DOC_CATEGORIES.has(req.body.category.trim())
        ? req.body.category.trim()
        : existing.category;
    const title =
      typeof req.body?.title === 'string' && req.body.title.trim().length >= 2
        ? req.body.title.trim().slice(0, 180)
        : existing.title;
    const issuedAt =
      req.body?.issuedAt === ''
        ? null
        : isValidIsoDate(req.body?.issuedAt)
          ? req.body.issuedAt
          : existing.issued_at;
    const expiresAt =
      req.body?.expiresAt === ''
        ? null
        : isValidIsoDate(req.body?.expiresAt)
          ? req.body.expiresAt
          : existing.expires_at;
    const notes =
      typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 1000) || null : existing.notes;
    const removeFile = req.body?.removeFile === 'true';

    let fileName = existing.file_name;
    let storedName = existing.stored_name;
    let mimeType = existing.mime_type;
    let fileSize = existing.file_size;
    let hasFile = existing.has_file;
    let oldStoredNameToDelete: string | null = null;

    if (req.file) {
      const ext = ALLOWED_MIME_TO_EXT[req.file.mimetype];
      if (!ext) {
        res.status(400).json({
          error: 'Tipo de arquivo não permitido. Envie PDF, JPG, PNG ou WEBP.',
        });
        return;
      }
      if (!matchesMagicBytes(req.file.buffer, req.file.mimetype)) {
        res.status(400).json({
          error: 'O conteúdo do arquivo não corresponde ao formato informado.',
        });
        return;
      }

      const newStoredName = `${crypto.randomUUID()}${ext}`;
      const targetPath = safeUploadPath(newStoredName);
      if (!targetPath) {
        res.status(500).json({ error: 'Falha ao validar caminho de armazenamento.' });
        return;
      }

      fs.writeFileSync(targetPath, req.file.buffer);
      oldStoredNameToDelete = existing.stored_name;
      storedName = newStoredName;
      fileName = path.basename(req.file.originalname || `documento${ext}`).slice(0, 180);
      mimeType = req.file.mimetype;
      fileSize = req.file.size;
      hasFile = 1;
    } else if (removeFile) {
      oldStoredNameToDelete = existing.stored_name;
      storedName = null;
      fileName = null;
      mimeType = null;
      fileSize = null;
      hasFile = 0;
    }

    db.prepare(
      `UPDATE employee_documents
       SET category = ?, title = ?, file_name = ?, stored_name = ?, mime_type = ?, file_size = ?, has_file = ?, issued_at = ?, expires_at = ?, notes = ?
       WHERE id = ?`
    ).run(
      category,
      title,
      fileName,
      storedName,
      mimeType,
      fileSize,
      hasFile,
      issuedAt,
      expiresAt,
      notes,
      docId
    );

    if (oldStoredNameToDelete) {
      removeStoredFileSafe(oldStoredNameToDelete);
    }

    const updated = db
      .prepare('SELECT * FROM employee_documents WHERE id = ?')
      .get(docId) as DbDocRow;

    res.json({ document: mapDocRow(updated) });
  }
);

app.get('/api/documents/:docId/file', requireAuth, (req, res) => {
  const docId = String(req.params.docId || '').trim();
  const row = db
    .prepare('SELECT file_name, stored_name, mime_type, has_file FROM employee_documents WHERE id = ?')
    .get(docId) as Pick<DbDocRow, 'file_name' | 'stored_name' | 'mime_type' | 'has_file'> | undefined;

  if (!row || row.has_file !== 1 || !row.stored_name) {
    res.status(404).json({ error: 'Arquivo anexo não encontrado.' });
    return;
  }

  const fullPath = safeUploadPath(row.stored_name);
  if (!fullPath || !fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Arquivo não localizado no disco do servidor.' });
    return;
  }

  const safeDownloadName = (row.file_name || row.stored_name).replace(/["\r\n]/g, '_');
  res.setHeader('Content-Type', row.mime_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${safeDownloadName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const stream = fs.createReadStream(fullPath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({ error: 'Erro ao ler o arquivo.' });
    }
  });
  stream.pipe(res);
});

app.delete('/api/documents/:docId', requireAuth, (req, res) => {
  const docId = String(req.params.docId || '').trim();
  const row = db
    .prepare('SELECT stored_name FROM employee_documents WHERE id = ?')
    .get(docId) as { stored_name: string | null } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Documento não encontrado.' });
    return;
  }

  db.prepare('DELETE FROM employee_documents WHERE id = ?').run(docId);
  removeStoredFileSafe(row.stored_name);

  res.json({ ok: true });
});

app.delete('/api/clients/:clientId/documents', requireAuth, (req, res) => {
  const clientId = String(req.params.clientId || '').trim();
  const rows = db
    .prepare('SELECT stored_name FROM employee_documents WHERE client_id = ?')
    .all(clientId) as { stored_name: string | null }[];

  db.prepare('DELETE FROM employee_documents WHERE client_id = ?').run(clientId);
  for (const row of rows) {
    removeStoredFileSafe(row.stored_name);
  }

  res.json({ ok: true, deletedCount: rows.length });
});

// Catch unknown /api routes cleanly
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint não encontrado.' });
});

// Global error fallback for API routes
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (req.path.startsWith('/api')) {
    console.error('[API Error]', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Erro interno do servidor.' });
    }
    return;
  }
  next(err);
});

// ---------------------------------------------------------------------------
// Frontend Mounting (Vite Dev Middleware or Production Static Dist)
// ---------------------------------------------------------------------------
async function startServer() {
  if (IS_PROD) {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `DocuForge server listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start DocuForge server:', err);
  process.exit(1);
});
