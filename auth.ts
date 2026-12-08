import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { db } from '../db.ts';
import {
  type AuthRequest,
  checkRateLimit,
  createSession,
  hashToken,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  logAudit,
} from '../auth.ts';
import { dispatchNotification, getNotificationConfigStatus } from '../services/notificationService.ts';

export const authRouter = Router();

authRouter.post('/login', (req, res) => {
  const ip = req.ip || '0.0.0.0';
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!checkRateLimit(`login:${ip}:${email}`, 12, 5 * 60 * 1000)) {
    res.status(429).json({ error: 'Muitas tentativas de login. Aguarde alguns minutos e tente novamente.' });
    return;
  }

  if (!email || !password) {
    res.status(400).json({ error: 'Informe e-mail e senha para entrar.' });
    return;
  }

  const user = db.prepare('SELECT * FROM users WHERE lower(email) = ?').get(email) as
    | { id: number; name: string; email: string; password_hash: string; role: string; active: number }
    | undefined;

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    logAudit({ userName: email, action: 'LOGIN_FALHA', entity: 'usuario', ip });
    res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    return;
  }

  if (!user.active) {
    res.status(403).json({ error: 'Sua conta está desativada. Entre em contato com o administrador.' });
    return;
  }

  db.prepare("UPDATE users SET last_login = datetime('now') WHERE id = ?").run(user.id);
  const { token, expiresAt } = createSession(user.id, ip);
  setSessionCookie(res, token);

  const customer = db
    .prepare('SELECT id, type, document, phone, addresses_json, credit_limit_cents, debt_balance_cents FROM customers WHERE user_id = ?')
    .get(user.id) as Record<string, unknown> | undefined;

  logAudit({
    userId: user.id,
    userName: user.name,
    action: 'LOGIN_SUCESSO',
    entity: 'usuario',
    entityId: user.id,
    ip,
  });

  res.json({
    token,
    expiresAt,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
    customer: customer || null,
  });
});

authRouter.post('/register', (req, res) => {
  const ip = req.ip || '0.0.0.0';
  if (!checkRateLimit(`register:${ip}`, 10, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Limite de cadastros atingido. Aguarde alguns minutos.' });
    return;
  }

  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const document = String(req.body?.document || '').trim();
  const phone = String(req.body?.phone || '').trim();
  const type = req.body?.type === 'PJ' ? 'PJ' : 'PF';

  if (name.length < 3) {
    res.status(400).json({ error: 'Informe seu nome completo (mínimo 3 caracteres).' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Informe um endereço de e-mail válido.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'Este e-mail já está cadastrado. Faça login ou recupere sua senha.' });
    return;
  }

  const hash = bcrypt.hashSync(password, 10);
  const regTx = db.transaction(() => {
    const uRes = db
      .prepare('INSERT INTO users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)')
      .run(name, email, hash, 'cliente');
    const userId = Number(uRes.lastInsertRowid);

    const cRes = db
      .prepare(
        'INSERT INTO customers (user_id, type, name, document, phone, email, addresses_json, credit_limit_cents, debt_balance_cents) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0)'
      )
      .run(userId, type, name, document || '000.000.000-00', phone || '(11) 99999-9999', email, '[]');

    return { userId, customerId: Number(cRes.lastInsertRowid) };
  });

  const { userId } = regTx();
  const { token, expiresAt } = createSession(userId, ip);
  setSessionCookie(res, token);

  const customer = db.prepare('SELECT * FROM customers WHERE user_id = ?').get(userId);
  res.status(201).json({
    token,
    expiresAt,
    user: { id: userId, name, email, role: 'cliente' },
    customer,
  });
});

authRouter.post('/forgot-password', async (req, res) => {
  const ip = req.ip || '0.0.0.0';
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: 'Informe o e-mail cadastrado.' });
    return;
  }
  if (!checkRateLimit(`forgot:${ip}:${email}`, 5, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Muitas solicitações. Aguarde alguns minutos antes de pedir outro link.' });
    return;
  }

  const user = db.prepare('SELECT id, name, email, active FROM users WHERE lower(email) = ?').get(email) as
    | { id: number; name: string; email: string; active: number }
    | undefined;

  let sandboxPreviewToken: string | undefined;
  if (user && user.active) {
    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    db.transaction(() => {
      db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL').run(user.id);
      db.prepare('INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)').run(
        user.id,
        tokenHash,
        expiresAt
      );
      logAudit({
        userId: user.id,
        userName: user.name,
        action: 'SOLICITACAO_RECUPERACAO_SENHA',
        entity: 'usuario',
        entityId: user.id,
        ip,
      });
    })();

    const resetLink = `${process.env.APP_URL || ''}/conta?resetToken=${rawToken}`;
    await dispatchNotification({
      channel: 'email',
      recipient: user.email,
      subject: 'Redefinição de senha — Depósito Construir',
      body: `Olá ${user.name},\n\nRecebemos uma solicitação para redefinir sua senha. Use o código abaixo ou acesse o link (válido por 30 minutos):\nCódigo: ${rawToken}\nLink: ${resetLink}`,
    });

    const notifCfg = getNotificationConfigStatus();
    if (!notifCfg.emailConfigured && process.env.NODE_ENV !== 'production') {
      sandboxPreviewToken = rawToken;
    }
  }

  res.json({
    message: 'Se o e-mail estiver cadastrado, enviamos as instruções de redefinição válidas por 30 minutos.',
    ...(sandboxPreviewToken ? { sandbox_reset_token: sandboxPreviewToken } : {}),
  });
});

authRouter.post('/reset-password', (req, res) => {
  const token = String(req.body?.token || '').trim();
  const newPassword = String(req.body?.newPassword || '');
  if (token.length < 16 || newPassword.length < 6) {
    res.status(400).json({ error: 'Token inválido ou nova senha muito curta (mínimo 6 caracteres).' });
    return;
  }

  const tokenHash = hashToken(token);
  const row = db
    .prepare(
      `SELECT prt.id as token_id, prt.user_id, prt.expires_at, prt.used_at, u.name, u.active
       FROM password_reset_tokens prt
       JOIN users u ON u.id = prt.user_id
       WHERE prt.token_hash = ?`
    )
    .get(tokenHash) as
    | { token_id: number; user_id: number; expires_at: string; used_at: string | null; name: string; active: number }
    | undefined;

  if (!row || !row.active || row.used_at || Date.parse(row.expires_at) < Date.now()) {
    res.status(400).json({ error: 'Token de recuperação inválido, já utilizado ou expirado.' });
    return;
  }

  const hash = bcrypt.hashSync(newPassword, 10);
  const nowIso = new Date().toISOString();
  db.transaction(() => {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, row.user_id);
    db.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?').run(nowIso, row.token_id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);
    logAudit({
      userId: row.user_id,
      userName: row.name,
      action: 'SENHA_REDEFINIDA_TOKEN',
      entity: 'usuario',
      entityId: row.user_id,
      ip: req.ip,
    });
  })();

  res.json({ message: 'Senha atualizada com sucesso! Faça login com sua nova senha.' });
});

authRouter.get('/me', (req: AuthRequest, res) => {
  if (!req.user) {
    res.status(401).json({ error: 'Não autenticado.' });
    return;
  }
  const customer = db.prepare('SELECT * FROM customers WHERE user_id = ?').get(req.user.id);
  res.json({ user: req.user, customer: customer || null });
});

authRouter.put('/profile', requireAuth, (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const name = String(req.body?.name || '').trim();
  const phone = String(req.body?.phone || '').trim();
  const document = String(req.body?.document || '').trim();
  const addresses = Array.isArray(req.body?.addresses) ? req.body.addresses.slice(0, 15) : undefined;

  if (name.length < 3) {
    res.status(400).json({ error: 'O nome deve ter ao menos 3 caracteres.' });
    return;
  }

  db.transaction(() => {
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, userId);
    const existingCust = db.prepare('SELECT id FROM customers WHERE user_id = ?').get(userId) as { id: number } | undefined;
    if (existingCust) {
      if (addresses) {
        db.prepare('UPDATE customers SET name = ?, phone = ?, document = ?, addresses_json = ? WHERE id = ?').run(
          name,
          phone,
          document,
          JSON.stringify(addresses),
          existingCust.id
        );
      } else {
        db.prepare('UPDATE customers SET name = ?, phone = ?, document = ? WHERE id = ?').run(
          name,
          phone,
          document,
          existingCust.id
        );
      }
    }
  })();

  const updatedCustomer = db.prepare('SELECT * FROM customers WHERE user_id = ?').get(userId);
  res.json({
    user: { ...req.user, name },
    customer: updatedCustomer,
    message: 'Dados atualizados com sucesso.',
  });
});

authRouter.post('/verify-manager', requireAuth, (req: AuthRequest, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) {
    res.status(400).json({ error: 'Informe e-mail e senha de um gerente ou administrador.' });
    return;
  }
  const manager = db
    .prepare(
      "SELECT id, name, email, password_hash, role, active FROM users WHERE lower(email) = ? AND role IN ('proprietario','admin','gerente')"
    )
    .get(email) as { id: number; name: string; email: string; password_hash: string; role: string; active: number } | undefined;

  if (!manager || !manager.active || !bcrypt.compareSync(password, manager.password_hash)) {
    res.status(403).json({ error: 'Credenciais de gerente inválidas.' });
    return;
  }

  logAudit({
    userId: manager.id,
    userName: manager.name,
    action: 'AUTORIZACAO_GERENCIAL',
    entity: 'pdv',
    after: { solicitadoPor: req.user!.name },
    ip: req.ip,
  });

  res.json({ authorized: true, managerName: manager.name, managerId: manager.id });
});

authRouter.get('/lgpd/export', requireAuth, (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const user = db.prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?').get(userId);
  const customer = db.prepare('SELECT * FROM customers WHERE user_id = ?').get(userId);
  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ?').all(userId);
  logAudit({ userId, userName: req.user!.name, action: 'LGPD_EXPORTACAO', entity: 'usuario', entityId: userId, ip: req.ip });
  res.json({ exported_at: new Date().toISOString(), user, customer, orders });
});

authRouter.post('/lgpd/delete', requireAuth, (req: AuthRequest, res) => {
  const userId = req.user!.id;
  if (req.user!.role !== 'cliente') {
    res.status(400).json({ error: 'Contas administrativas devem ser desativadas pelo administrador.' });
    return;
  }
  db.transaction(() => {
    db.prepare("UPDATE users SET name = 'Usuário Removido (LGPD)', email = ?, active = 0 WHERE id = ?").run(
      `removido_${userId}@anonimo.lgpd`,
      userId
    );
    db.prepare(
      "UPDATE customers SET name = 'Cliente Anonimizado (LGPD)', document = '000.000.000-00', phone = '(00) 00000-0000', email = NULL, addresses_json = '[]', active = 0 WHERE user_id = ?"
    ).run(userId);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  })();
  clearSessionCookie(res);
  res.json({ message: 'Seus dados pessoais foram anonimizados conforme a LGPD.' });
});

authRouter.post('/logout', (req: AuthRequest, res) => {
  if (req.sessionTokenHash) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionTokenHash);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});
