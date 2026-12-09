import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

export type UserRole =
  | 'proprietario'
  | 'admin'
  | 'gerente'
  | 'financeiro'
  | 'vendedor'
  | 'caixa'
  | 'estoquista'
  | 'entregador'
  | 'cliente';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  active: number;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
  sessionTokenHash?: string;
}

const SESSION_COOKIE_NAME = 'dc_session';
const INACTIVITY_MS = 2 * 60 * 60 * 1000; // 2 horas de inatividade
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas máximo

// Rate limiter em memória para login/cadastro
const rateMap = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, maxAttempts = 12, windowMs = 5 * 60 * 1000): boolean {
  const now = Date.now();
  const entry = rateMap.get(key);
  if (!entry || entry.resetAt < now) {
    rateMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxAttempts) {
    return false;
  }
  entry.count += 1;
  return true;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(userId: number, ip: string): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, last_activity_at, ip) VALUES (?, ?, ?, ?, ?)'
  ).run(tokenHash, userId, expiresAt, now.toISOString(), ip);
  return { token, expiresAt };
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    const parts = cookieHeader.split(';');
    for (const part of parts) {
      const [k, ...rest] = part.trim().split('=');
      if (k === SESSION_COOKIE_NAME) {
        try { return decodeURIComponent(rest.join('=')); } catch { return null; }
      }
    }
  }
  return null;
}

export function attachOptionalAuth(req: AuthRequest, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    next();
    return;
  }
  const tokenHash = hashToken(token);
  const row = db
    .prepare(
      `SELECT s.id as sid, s.expires_at, s.last_activity_at, u.id, u.name, u.email, u.role, u.active
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as
    | (AuthUser & { sid: number; expires_at: string; last_activity_at: string })
    | undefined;

  if (!row || !row.active) {
    next();
    return;
  }

  const now = Date.now();
  const exp = Date.parse(row.expires_at);
  const lastAct = Date.parse(row.last_activity_at);
  if (Number.isNaN(exp) || exp < now || now - lastAct > INACTIVITY_MS) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(row.sid);
    next();
    return;
  }

  db.prepare('UPDATE sessions SET last_activity_at = ? WHERE id = ?').run(new Date(now).toISOString(), row.sid);
  req.user = { id: row.id, name: row.name, email: row.email, role: row.role, active: row.active };
  req.sessionTokenHash = tokenHash;
  next();
}

function getOriginHost(rawHeader: string | undefined): string | null {
  if (!rawHeader) return null;
  try {
    return new URL(rawHeader).host.toLowerCase();
  } catch {
    return null;
  }
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Sessão expirada ou não autenticada. Faça login novamente.' });
    return;
  }
  // Proteção CSRF estrita em mutações autenticadas via cookie
  const method = req.method.toUpperCase();
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && !req.headers.authorization) {
    const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const originHost = getOriginHost(typeof req.headers.origin === 'string' ? req.headers.origin : undefined);
    const refererHost = getOriginHost(typeof req.headers.referer === 'string' ? req.headers.referer : undefined);
    const xRequested = req.headers['x-requested-with'];
    const trustedLocalOrigin=typeof req.headers.origin==='string' && (process.env.LOCAL_APP_ORIGINS||'').split(',').map(value=>value.trim()).filter(Boolean).includes(req.headers.origin);
    if(trustedLocalOrigin && xRequested==='XMLHttpRequest'){next();return;}

    if (originHost && rawHost && originHost !== rawHost) {
      res.status(403).json({ error: 'Requisição bloqueada pela política de segurança (CSRF - Origin inválido).' });
      return;
    }
    if (!originHost && refererHost && rawHost && refererHost !== rawHost) {
      res.status(403).json({ error: 'Requisição bloqueada pela política de segurança (CSRF - Referer inválido).' });
      return;
    }
    if (!xRequested && !originHost && !refererHost) {
      res.status(403).json({ error: 'Cabeçalho de proteção CSRF ausente.' });
      return;
    }
  }
  next();
}

export function isSafeImageUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Autenticação necessária.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'Você não tem permissão para executar esta ação.' });
      return;
    }
    next();
  };
}

export function logAudit(params: {
  userId?: number | null;
  userName: string;
  action: string;
  entity: string;
  entityId?: string | number | null;
  before?: unknown;
  after?: unknown;
  ip?: string;
}): void {
  db.prepare(
    `INSERT INTO audit_logs (user_id, user_name, action, entity, entity_id, before_json, after_json, ip)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.userId ?? null,
    params.userName,
    params.action,
    params.entity,
    params.entityId != null ? String(params.entityId) : null,
    params.before !== undefined ? JSON.stringify(params.before) : null,
    params.after !== undefined ? JSON.stringify(params.after) : null,
    params.ip || '0.0.0.0'
  );
}

export function getEffectivePriceCents(product: {
  price_cents: number;
  promo_price_cents: number | null;
  promo_start: string | null;
  promo_end: string | null;
}): number {
  if (!product.promo_price_cents || product.promo_price_cents >= product.price_cents) {
    return product.price_cents;
  }
  const now = Date.now();
  if (product.promo_start && Date.parse(product.promo_start) > now) return product.price_cents;
  if (product.promo_end && Date.parse(product.promo_end) < now) return product.price_cents;
  return product.promo_price_cents;
}
