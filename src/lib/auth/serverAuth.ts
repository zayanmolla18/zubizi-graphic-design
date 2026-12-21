import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { getServerEnv } from '../providers/registry';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  saltHex: string;
  passwordHashHex: string;
  createdAt: string;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
}

export interface ActiveSessionUser extends SessionUser {
  expiresAt: number;
  sessionId: string;
}

interface OtpChallenge {
  id: string;
  userId: string;
  email: string;
  name: string;
  codeSaltHex: string;
  codeHashHex: string;
  expiresAt: number;
  resendAvailableAt: number;
  attempts: number;
  nextPath: string;
}

interface KvNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export const SESSION_COOKIE = 'zb_session';
export const CHALLENGE_COOKIE = 'zb_otp_challenge';
export const SESSION_TTL_HOURS = 48;
export const SESSION_TTL_SEC = SESSION_TTL_HOURS * 60 * 60;
export const SESSION_TTL_MS = SESSION_TTL_SEC * 1000;

const KV_USER_PREFIX = 'user:';
const KV_OTP_PREFIX = 'otp:';
const KV_OTP_USER_PREFIX = 'otp-user:';
const KV_REVOKED_PREFIX = 'revoked:';
const KV_SECRET_KEY = 'meta:auth-secret';

// In-memory fallback used only when neither Cloudflare AUTH_KV nor local disk (Node.js) is available.
const memStore = ((globalThis as unknown as {
  __zbAuthMem?: { users: AuthUser[]; challenges: OtpChallenge[]; secret: string; revokedSids: Record<string, number> };
}).__zbAuthMem ??= { users: [], challenges: [], secret: '', revokedSids: {} });
memStore.revokedSids ??= {};

const DATA_DIR = getServerEnv('ZUBIZI_DATA_DIR')
  ? path.resolve(getServerEnv('ZUBIZI_DATA_DIR'))
  : (() => { try { return path.resolve(process.cwd(), '.data'); } catch { return '/tmp/.data'; } })();
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const CHALLENGES_FILE = path.join(DATA_DIR, 'otp-challenges.json');
const SECRET_FILE = path.join(DATA_DIR, '.auth-secret');

async function getCfEnv(): Promise<Record<string, unknown> | null> {
  try {
    const cfMod = 'cloudflare:workers';
    const mod = (await import(/* @vite-ignore */ cfMod)) as { env?: Record<string, unknown> };
    return mod?.env ?? null;
  } catch {
    return null;
  }
}

async function getAuthKv(): Promise<KvNamespaceLike | null> {
  const cfEnv = await getCfEnv();
  const binding = cfEnv?.AUTH_KV as Partial<KvNamespaceLike> | undefined;
  if (
    binding &&
    typeof binding.get === 'function' &&
    typeof binding.put === 'function' &&
    typeof binding.delete === 'function'
  ) {
    return binding as KvNamespaceLike;
  }
  return null;
}

async function getEnvValue(key: string): Promise<string> {
  const direct = getServerEnv(key);
  if (direct) return direct;
  const cfEnv = await getCfEnv();
  const fromCf = cfEnv?.[key];
  return typeof fromCf === 'string' ? fromCf.trim() : '';
}

function canUseFs(): boolean {
  if ('Cloudflare' in globalThis) return false;
  try {
    return typeof fs?.existsSync === 'function' && typeof fs?.writeFileSync === 'function';
  } catch {
    return false;
  }
}

function ensureDir(): boolean {
  if (!canUseFs()) return false;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    return true;
  } catch {
    return false;
  }
}

function readJsonLocal<T>(file: string, fallback: T): T {
  try {
    if (canUseFs() && fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
    }
  } catch {
    // fall through to in-memory store
  }
  if (file === USERS_FILE) return memStore.users as unknown as T;
  if (file === CHALLENGES_FILE) return memStore.challenges as unknown as T;
  return fallback;
}

function writeJsonLocalAtomic(file: string, data: unknown): void {
  if (file === USERS_FILE) memStore.users = data as AuthUser[];
  if (file === CHALLENGES_FILE) memStore.challenges = data as OtpChallenge[];
  try {
    if (!ensureDir()) return;
    const tmp = `${file}.${typeof process !== 'undefined' ? process.pid : 1}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch {
    // ignore write failures outside writable Node FS
  }
}

async function getAuthSecret(): Promise<string> {
  const fromEnv = await getEnvValue('AUTH_SECRET');
  if (fromEnv && fromEnv.length >= 16) return fromEnv;

  const kv = await getAuthKv();
  if (kv) {
    try {
      const existing = (await kv.get(KV_SECRET_KEY))?.trim();
      if (existing && existing.length >= 32) {
        memStore.secret = existing;
        return existing;
      }
      if (memStore.secret.length >= 32) {
        await kv.put(KV_SECRET_KEY, memStore.secret);
        return memStore.secret;
      }
      const generated = crypto.randomBytes(32).toString('hex');
      memStore.secret = generated;
      await kv.put(KV_SECRET_KEY, generated);
      return generated;
    } catch {
      // fall through to local/memory
    }
  }

  if (memStore.secret.length >= 32) return memStore.secret;
  try {
    if (ensureDir() && fs.existsSync(SECRET_FILE)) {
      const existing = fs.readFileSync(SECRET_FILE, 'utf8').trim();
      if (existing.length >= 32) {
        memStore.secret = existing;
        return existing;
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    memStore.secret = generated;
    if (ensureDir()) fs.writeFileSync(SECRET_FILE, generated, { mode: 0o600 });
    return generated;
  } catch {
    const generated = crypto.randomBytes(32).toString('hex');
    memStore.secret = generated;
    return generated;
  }
}

function scryptHash(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, 'hex');
    const bb = Buffer.from(b, 'hex');
    if (ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

async function signPayload(payloadB64: string): Promise<string> {
  const secret = await getAuthSecret();
  return crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
}

// --- User CRUD ---
export async function findUserByEmail(email: string): Promise<AuthUser | null> {
  const norm = email.trim().toLowerCase();
  if (!norm) return null;

  const kv = await getAuthKv();
  if (kv) {
    const raw = await kv.get(`${KV_USER_PREFIX}${norm}`);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AuthUser;
    } catch {
      return null;
    }
  }

  const users = readJsonLocal<AuthUser[]>(USERS_FILE, []);
  return users.find((u) => u.email === norm) || null;
}

export async function registerUser(
  name: string,
  email: string,
  password: string
): Promise<{ ok: boolean; error?: string; user?: SessionUser }> {
  const cleanName = name.trim();
  const normEmail = email.trim().toLowerCase();
  if (!cleanName || cleanName.length < 2) return { ok: false, error: 'Please enter your full name.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail)) return { ok: false, error: 'Please enter a valid email address.' };
  if (!password || password.length < 8) return { ok: false, error: 'Password must be at least 8 characters long.' };

  const existing = await findUserByEmail(normEmail);
  if (existing) {
    return { ok: false, error: 'An account with this email already exists. Please sign in instead.' };
  }

  const saltHex = crypto.randomBytes(16).toString('hex');
  const passwordHashHex = scryptHash(password, saltHex);
  const user: AuthUser = {
    id: `usr_${crypto.randomBytes(8).toString('hex')}`,
    name: cleanName,
    email: normEmail,
    saltHex,
    passwordHashHex,
    createdAt: new Date().toISOString(),
  };

  const kv = await getAuthKv();
  if (kv) {
    await kv.put(`${KV_USER_PREFIX}${normEmail}`, JSON.stringify(user));
  } else {
    const users = readJsonLocal<AuthUser[]>(USERS_FILE, []);
    users.push(user);
    writeJsonLocalAtomic(USERS_FILE, users);
  }

  return { ok: true, user: { id: user.id, name: user.name, email: user.email } };
}

export async function verifyUserCredentials(email: string, password: string): Promise<AuthUser | null> {
  const user = await findUserByEmail(email);
  if (!user || !password) return null;
  const computed = scryptHash(password, user.saltHex);
  return safeEqualHex(computed, user.passwordHashHex) ? user : null;
}

// --- Session Cookies ---
interface SessionPayload extends SessionUser {
  iat?: number;
  exp: number;
  sid?: string;
}

function pruneRevokedSids(now: number): void {
  for (const [sid, exp] of Object.entries(memStore.revokedSids)) {
    if (exp <= now) delete memStore.revokedSids[sid];
  }
}

export async function revokeSessionId(sessionId: string | undefined, expiresAt?: number): Promise<void> {
  if (!sessionId) return;
  const now = Date.now();
  const until = Math.max(expiresAt || 0, now + SESSION_TTL_MS);
  pruneRevokedSids(now);
  memStore.revokedSids[sessionId] = until;

  const kv = await getAuthKv();
  if (kv) {
    const ttlSec = Math.max(60, Math.ceil((until - now) / 1000));
    await kv.put(`${KV_REVOKED_PREFIX}${sessionId}`, '1', { expirationTtl: ttlSec });
  }
}

async function isSessionRevoked(sid: string): Promise<boolean> {
  if (!sid) return false;
  const now = Date.now();
  pruneRevokedSids(now);
  if (memStore.revokedSids[sid]) return true;
  const kv = await getAuthKv();
  if (kv) {
    const val = await kv.get(`${KV_REVOKED_PREFIX}${sid}`);
    return Boolean(val);
  }
  return false;
}

export async function createSessionToken(user: SessionUser, ttlMs: number = SESSION_TTL_MS): Promise<string> {
  const now = Date.now();
  const payload: SessionPayload = {
    id: user.id,
    name: user.name,
    email: user.email,
    iat: now,
    exp: now + ttlMs,
    sid: crypto.randomBytes(12).toString('hex'),
  };
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${b64}.${await signPayload(b64)}`;
}

export async function inspectSessionToken(token: string | undefined): Promise<{
  validSignature: boolean;
  expired: boolean;
  revoked: boolean;
  user: ActiveSessionUser | null;
}> {
  if (!token) return { validSignature: false, expired: false, revoked: false, user: null };
  const parts = token.split('.');
  if (parts.length !== 2) return { validSignature: false, expired: false, revoked: false, user: null };
  const [b64, sig] = parts;
  const expected = await signPayload(b64);
  try {
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { validSignature: false, expired: false, revoked: false, user: null };
    }
    const payload = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload?.id || !payload?.email || typeof payload.exp !== 'number') {
      return { validSignature: false, expired: false, revoked: false, user: null };
    }
    const sid = payload.sid || '';
    const revoked = await isSessionRevoked(sid);
    const expired = Date.now() >= payload.exp;
    return {
      validSignature: true,
      expired,
      revoked,
      user: {
        id: payload.id,
        name: payload.name,
        email: payload.email,
        expiresAt: payload.exp,
        sessionId: sid,
      },
    };
  } catch {
    return { validSignature: false, expired: false, revoked: false, user: null };
  }
}

export async function verifySessionToken(token: string | undefined): Promise<ActiveSessionUser | null> {
  const inspected = await inspectSessionToken(token);
  if (!inspected.validSignature || inspected.expired || inspected.revoked || !inspected.user) {
    return null;
  }
  return inspected.user;
}

export async function isExpiredSessionToken(token: string | undefined): Promise<boolean> {
  const inspected = await inspectSessionToken(token);
  return inspected.validSignature && inspected.expired && !inspected.revoked;
}

export function sanitizeNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/home';
  if (raw.startsWith('/login') || raw.startsWith('/signup')) return '/home';
  return raw;
}

// --- Email OTP Delivery ---
export async function hasEmailProvider(): Promise<boolean> {
  const resend = await getEnvValue('RESEND_API_KEY');
  const smtp = await getEnvValue('SMTP_HOST');
  return Boolean(resend || smtp);
}

export async function sendVerificationEmail(to: string, name: string, code: string): Promise<{
  sent: boolean;
  provider: 'resend' | 'smtp' | 'none';
  error?: string;
}> {
  const from = (await getEnvValue('SMTP_FROM')) || 'Zubizi Graphic Design <no-reply@zubizi.com>';
  const subject = `${code} is your Zubizi verification code`;
  const text = `Hi ${name},\n\nYour Zubizi Graphic Design sign-in verification code is: ${code}\n\nThis code expires in 10 minutes. If you did not try to sign in, you can safely ignore this email.\n\n— Zubizi Graphic Design`;
  const html = `
    <div style="font-family:'Raleway',Arial,sans-serif;background:#f0f0f0;padding:32px;">
      <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dedede;">
        <div style="background:#201439;padding:24px;text-align:center;">
          <h1 style="margin:0;color:#ffffff;font-size:20px;letter-spacing:-0.01em;">Zubizi Graphic Design</h1>
        </div>
        <div style="padding:28px;color:#222222;">
          <p style="margin:0 0 12px;">Hi ${name.replace(/</g, '&lt;')},</p>
          <p style="margin:0 0 20px;line-height:1.5;">Use the verification code below to complete signing in to your Zubizi creative studio:</p>
          <div style="background:#f0f0f0;border:2px solid #ed6126;border-radius:12px;padding:18px;text-align:center;font-size:32px;font-weight:800;letter-spacing:0.28em;color:#201439;">
            ${code}
          </div>
          <p style="margin:20px 0 0;font-size:13px;color:#555555;">This code expires in <strong>10 minutes</strong>. If you did not request this sign-in, please change your password.</p>
        </div>
      </div>
    </div>
  `;

  const resendKey = await getEnvValue('RESEND_API_KEY');
  if (resendKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to, subject, text, html }),
      });
      if (!res.ok) throw new Error(`Resend HTTP ${res.status}`);
      return { sent: true, provider: 'resend' };
    } catch (err) {
      return { sent: false, provider: 'resend', error: err instanceof Error ? err.message : 'Resend email delivery failed.' };
    }
  }

  const smtpHost = await getEnvValue('SMTP_HOST');
  if (smtpHost) {
    const isNodeRuntime = typeof process !== 'undefined' && Boolean(process.versions?.node) && !('Cloudflare' in globalThis);
    if (!isNodeRuntime) {
      return {
        sent: false,
        provider: 'smtp',
        error: 'Raw SMTP is not supported on Cloudflare Workers. Set RESEND_API_KEY in Cloudflare Variables & Secrets for email verification.',
      };
    }
    try {
      const pkg = 'nodemailer';
      const mod = await import(/* @vite-ignore */ pkg);
      const nodemailer = (mod.default || mod) as {
        createTransport(options: {
          host?: string;
          port?: number;
          secure?: boolean;
          auth?: { user: string; pass: string };
        }): { sendMail(options: { from: string; to: string; subject: string; text?: string; html?: string }): Promise<{ messageId?: string }> };
      };
      const smtpUser = await getEnvValue('SMTP_USER');
      const smtpPass = await getEnvValue('SMTP_PASS');
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number(await getEnvValue('SMTP_PORT')) || 587,
        secure: (await getEnvValue('SMTP_SECURE')) === 'true',
        auth: smtpUser ? { user: smtpUser, pass: smtpPass } : undefined,
      });
      await transporter.sendMail({ from, to, subject, text, html });
      return { sent: true, provider: 'smtp' };
    } catch (err) {
      return { sent: false, provider: 'smtp', error: err instanceof Error ? err.message : 'SMTP email delivery failed (use RESEND_API_KEY on Cloudflare Workers).' };
    }
  }

  return {
    sent: false,
    provider: 'none',
    error: 'Email delivery is not configured on this server. Set RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS/SMTP_FROM to send verification codes directly to user emails.',
  };
}

// --- OTP Challenge Lifecycle ---
function loadChallengesLocal(): OtpChallenge[] {
  const now = Date.now();
  return readJsonLocal<OtpChallenge[]>(CHALLENGES_FILE, []).filter((c) => c.expiresAt > now);
}

export async function createOtpChallenge(
  user: AuthUser,
  nextPath: string
): Promise<{
  ok: boolean;
  challengeId?: string;
  maskedEmail?: string;
  expiresInSec?: number;
  delivery?: 'resend' | 'smtp';
  error?: string;
}> {
  if (!(await hasEmailProvider())) {
    return {
      ok: false,
      error: 'Email service is not configured yet. Add RESEND_API_KEY or SMTP settings so verification codes are sent directly to your inbox.',
    };
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const codeSaltHex = crypto.randomBytes(12).toString('hex');
  const codeHashHex = sha256Hex(`${codeSaltHex}:${code}`);
  const challengeId = `otp_${crypto.randomBytes(16).toString('hex')}`;
  const now = Date.now();

  const deliveryRes = await sendVerificationEmail(user.email, user.name, code);
  if (!deliveryRes.sent || deliveryRes.provider === 'none') {
    return {
      ok: false,
      error: deliveryRes.error || 'Could not send verification email. Please check your SMTP/Resend configuration.',
    };
  }

  const challenge: OtpChallenge = {
    id: challengeId,
    userId: user.id,
    email: user.email,
    name: user.name,
    codeSaltHex,
    codeHashHex,
    expiresAt: now + 10 * 60 * 1000,
    resendAvailableAt: now + 30 * 1000,
    attempts: 0,
    nextPath: sanitizeNextPath(nextPath),
  };

  const kv = await getAuthKv();
  if (kv) {
    const prevId = await kv.get(`${KV_OTP_USER_PREFIX}${user.id}`);
    if (prevId) await kv.delete(`${KV_OTP_PREFIX}${prevId}`);
    await kv.put(`${KV_OTP_PREFIX}${challengeId}`, JSON.stringify(challenge), { expirationTtl: 600 });
    await kv.put(`${KV_OTP_USER_PREFIX}${user.id}`, challengeId, { expirationTtl: 600 });
  } else {
    const challenges = loadChallengesLocal().filter((c) => c.userId !== user.id);
    challenges.push(challenge);
    writeJsonLocalAtomic(CHALLENGES_FILE, challenges);
  }

  const [local, domain] = user.email.split('@');
  const maskedLocal = local.length <= 2 ? `${local[0] || '*'}*` : `${local[0]}${'*'.repeat(Math.min(5, local.length - 2))}${local[local.length - 1]}`;

  return {
    ok: true,
    challengeId,
    maskedEmail: `${maskedLocal}@${domain}`,
    expiresInSec: 600,
    delivery: deliveryRes.provider,
  };
}

export async function verifyOtpChallenge(
  challengeId: string | undefined,
  codeInput: string
): Promise<{ ok: boolean; error?: string; user?: SessionUser; nextPath?: string }> {
  if (!challengeId) return { ok: false, error: 'Verification session expired. Please sign in again.' };
  const cleanCode = codeInput.replace(/\D/g, '').trim();
  if (cleanCode.length !== 6) return { ok: false, error: 'Enter the 6-digit verification code.' };

  const kv = await getAuthKv();
  if (kv) {
    const raw = await kv.get(`${KV_OTP_PREFIX}${challengeId}`);
    if (!raw) return { ok: false, error: 'Verification code expired. Please sign in again.' };
    let ch: OtpChallenge;
    try { ch = JSON.parse(raw) as OtpChallenge; } catch { return { ok: false, error: 'Verification code expired. Please sign in again.' }; }
    if (Date.now() >= ch.expiresAt) {
      await kv.delete(`${KV_OTP_PREFIX}${challengeId}`);
      return { ok: false, error: 'Verification code expired. Please sign in again.' };
    }
    if (ch.attempts >= 5) {
      await kv.delete(`${KV_OTP_PREFIX}${challengeId}`);
      return { ok: false, error: 'Too many invalid attempts. Please sign in again.' };
    }
    const expected = sha256Hex(`${ch.codeSaltHex}:${cleanCode}`);
    if (!safeEqualHex(expected, ch.codeHashHex)) {
      ch.attempts += 1;
      const ttlSec = Math.max(60, Math.ceil((ch.expiresAt - Date.now()) / 1000));
      await kv.put(`${KV_OTP_PREFIX}${challengeId}`, JSON.stringify(ch), { expirationTtl: ttlSec });
      const left = Math.max(0, 5 - ch.attempts);
      return { ok: false, error: `Incorrect verification code. ${left} attempt(s) remaining.` };
    }
    await kv.delete(`${KV_OTP_PREFIX}${challengeId}`);
    await kv.delete(`${KV_OTP_USER_PREFIX}${ch.userId}`);
    return {
      ok: true,
      user: { id: ch.userId, name: ch.name, email: ch.email },
      nextPath: sanitizeNextPath(ch.nextPath),
    };
  }

  const challenges = loadChallengesLocal();
  const idx = challenges.findIndex((c) => c.id === challengeId);
  if (idx < 0) return { ok: false, error: 'Verification code expired. Please sign in again.' };

  const ch = challenges[idx];
  if (ch.attempts >= 5) {
    challenges.splice(idx, 1);
    writeJsonLocalAtomic(CHALLENGES_FILE, challenges);
    return { ok: false, error: 'Too many invalid attempts. Please sign in again.' };
  }

  const expected = sha256Hex(`${ch.codeSaltHex}:${cleanCode}`);
  if (!safeEqualHex(expected, ch.codeHashHex)) {
    ch.attempts += 1;
    writeJsonLocalAtomic(CHALLENGES_FILE, challenges);
    const left = Math.max(0, 5 - ch.attempts);
    return { ok: false, error: `Incorrect verification code. ${left} attempt(s) remaining.` };
  }

  challenges.splice(idx, 1);
  writeJsonLocalAtomic(CHALLENGES_FILE, challenges);
  return {
    ok: true,
    user: { id: ch.userId, name: ch.name, email: ch.email },
    nextPath: sanitizeNextPath(ch.nextPath),
  };
}

export async function resendOtpChallenge(
  challengeId: string | undefined
): Promise<{
  ok: boolean;
  error?: string;
  delivery?: 'resend' | 'smtp';
  retryAfterSec?: number;
  statusCode?: number;
}> {
  if (!challengeId) return { ok: false, error: 'Session expired. Please sign in again.', statusCode: 401 };

  const kv = await getAuthKv();
  if (kv) {
    const raw = await kv.get(`${KV_OTP_PREFIX}${challengeId}`);
    if (!raw) return { ok: false, error: 'Session expired. Please sign in again.', statusCode: 401 };
    const ch = JSON.parse(raw) as OtpChallenge;
    const now = Date.now();
    if (now < ch.resendAvailableAt) {
      return {
        ok: false,
        error: 'Please wait before requesting another code.',
        retryAfterSec: Math.ceil((ch.resendAvailableAt - now) / 1000),
        statusCode: 429,
      };
    }
    const code = String(crypto.randomInt(100000, 1000000));
    const deliveryRes = await sendVerificationEmail(ch.email, ch.name, code);
    if (!deliveryRes.sent || deliveryRes.provider === 'none') {
      return { ok: false, error: deliveryRes.error || 'Could not resend verification email.', statusCode: 503 };
    }
    const codeSaltHex = crypto.randomBytes(12).toString('hex');
    ch.codeSaltHex = codeSaltHex;
    ch.codeHashHex = sha256Hex(`${codeSaltHex}:${code}`);
    ch.expiresAt = now + 10 * 60 * 1000;
    ch.resendAvailableAt = now + 30 * 1000;
    ch.attempts = 0;
    await kv.put(`${KV_OTP_PREFIX}${challengeId}`, JSON.stringify(ch), { expirationTtl: 600 });
    return { ok: true, delivery: deliveryRes.provider };
  }

  const challenges = loadChallengesLocal();
  const ch = challenges.find((c) => c.id === challengeId);
  if (!ch) return { ok: false, error: 'Session expired. Please sign in again.', statusCode: 401 };

  const now = Date.now();
  if (now < ch.resendAvailableAt) {
    return {
      ok: false,
      error: 'Please wait before requesting another code.',
      retryAfterSec: Math.ceil((ch.resendAvailableAt - now) / 1000),
      statusCode: 429,
    };
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const deliveryRes = await sendVerificationEmail(ch.email, ch.name, code);
  if (!deliveryRes.sent || deliveryRes.provider === 'none') {
    return {
      ok: false,
      error: deliveryRes.error || 'Could not resend verification email.',
      statusCode: 503,
    };
  }

  const codeSaltHex = crypto.randomBytes(12).toString('hex');
  ch.codeSaltHex = codeSaltHex;
  ch.codeHashHex = sha256Hex(`${codeSaltHex}:${code}`);
  ch.expiresAt = now + 10 * 60 * 1000;
  ch.resendAvailableAt = now + 30 * 1000;
  ch.attempts = 0;
  writeJsonLocalAtomic(CHALLENGES_FILE, challenges);

  return { ok: true, delivery: deliveryRes.provider };
}
