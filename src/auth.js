import crypto from 'node:crypto';

export const COOKIE = 'piata_sessao';
export const PAPEIS = ['admin', 'financeiro', 'membro'];
const DIAS_SESSAO = 30;

// ---------- Senhas (scrypt, sal aleatório, comparação em tempo constante) ----------
export function hashSenha(senha) {
  const sal = crypto.randomBytes(16);
  const h = crypto.scryptSync(String(senha), sal, 64);
  return `scrypt$${sal.toString('hex')}$${h.toString('hex')}`;
}
export function conferirSenha(senha, guardado) {
  const [alg, sal, h] = String(guardado || '').split('$');
  if (alg !== 'scrypt' || !sal || !h) return false;
  const calc = crypto.scryptSync(String(senha), Buffer.from(sal, 'hex'), 64);
  const ref = Buffer.from(h, 'hex');
  return ref.length === calc.length && crypto.timingSafeEqual(calc, ref);
}
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
function iguais(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// ---------- Sessões ----------
export const shaToken = sha;
export async function criarSessao(db, usuarioId, req) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expira = new Date(Date.now() + DIAS_SESSAO * 864e5).toISOString();
  await db.prepare('INSERT INTO sessoes (token_hash, usuario_id, expira_em, ultimo_uso, user_agent, ip) VALUES (?,?,?,?,?,?)')
    .run(sha(token), usuarioId, expira, new Date().toISOString(), String(req?.get?.('user-agent') || '').slice(0, 300) || null, req?.ip || null);
  (await db.prepare(`DELETE FROM sessoes WHERE expira_em < ?`).run(new Date().toISOString()));
  return token;
}
export async function encerrarSessao(db, token) { if (token) (await db.prepare('DELETE FROM sessoes WHERE token_hash=?').run(sha(token))); }

export function lerCookie(req, nome) {
  for (const p of String(req.headers.cookie || '').split(';')) {
    const i = p.indexOf('='); if (i < 0) continue;
    if (p.slice(0, i).trim() === nome) return decodeURIComponent(p.slice(i + 1).trim());
  }
  return null;
}
export function gravarCookie(req, res, token) {
  const seguro = req.secure || req.get('x-forwarded-proto') === 'https';
  const partes = [`${COOKIE}=${token ? encodeURIComponent(token) : ''}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${token ? DIAS_SESSAO * 86400 : 0}`];
  if (seguro) partes.push('Secure');
  res.setHeader('Set-Cookie', partes.join('; '));
}

/** Usuário completo (sem hash) com setores. */
export async function carregarUsuario(db, id) {
  const u = (await db.prepare('SELECT id, nome, email, papel, cargo, telefone, ativo, senha_provisoria, provisoria_expira, totp_ativo, criado_em FROM usuarios WHERE id=?').get(id));
  if (!u) return null;
  u.setores = (await db.prepare('SELECT s.id, s.nome, s.slug FROM setores s JOIN usuario_setores us ON us.setor_id=s.id WHERE us.usuario_id=? ORDER BY s.nome').all(id));
  u.permissoes = permissoes(u);
  return u;
}

/** Usuário "virtual" da integração por API_KEY (age como admin, sem chat). */
export const INTEGRACAO = Object.freeze({ id: 0, nome: 'Integração (API)', papel: 'admin', setores: [], integracao: true, permissoes: null });

// ---------- Permissões (checadas no servidor) ----------
export function pode(u, area) {
  if (!u) return false;
  if (u.papel === 'admin') return true;
  switch (area) {
    case 'financeiro': return u.papel === 'financeiro';
    case 'comercial': return u.papel === 'financeiro' || (u.setores || []).some((s) => s.slug === 'comercial');
    case 'admin': return false;
    default: return true; // projetos, chat, início
  }
}
export function permissoes(u) {
  return { financeiro: pode(u, 'financeiro'), comercial: pode(u, 'comercial'), admin: pode(u, 'admin') };
}
export const exigir = (area) => (req, res, next) => (pode(req.user, area) ? next() : res.status(403).json({ erro: 'Você não tem acesso a esta área' }));

/**
 * Autentica por cookie de sessão (navegador) ou x-api-key (integrações).
 * Requisições que alteram dados via cookie precisam de content-type JSON (bloqueia CSRF por formulário).
 */
export function autenticar(db, apiKey) {
  const porToken = db.prepare(`SELECT usuario_id, ultimo_uso FROM sessoes s JOIN usuarios u ON u.id=s.usuario_id WHERE s.token_hash=? AND s.expira_em > ? AND u.ativo=1`);
  const tocar = db.prepare('UPDATE sessoes SET ultimo_uso=? WHERE token_hash=?');
  return async (req, res, next) => {
    try {
    const chave = req.get('x-api-key');
    if (apiKey && chave && iguais(chave, apiKey)) { req.user = INTEGRACAO; return next(); }
    const token = lerCookie(req, COOKIE);
    const s = token && await porToken.get(sha(token), new Date().toISOString());
    if (!s) return res.status(401).json({ erro: 'Sessão expirada. Entre de novo.' });
    if (!['GET', 'HEAD'].includes(req.method) && !String(req.get('content-type') || '').includes('application/json'))
      return res.status(415).json({ erro: 'Envie application/json' });
    req.user = await carregarUsuario(db, s.usuario_id);
    req.token = token;
    const agora = new Date();
    if (!s.ultimo_uso || agora - new Date(s.ultimo_uso) > 60e3) await tocar.run(agora.toISOString(), sha(token));
    // senha provisória: sessão limitada até criar a senha definitiva
    if (req.user.senha_provisoria) return res.status(403).json({ erro: 'Crie sua senha para continuar', trocar_senha: true });
    next();
    } catch (e) { next(e); }
  };
}

/** Usuário da sessão (ou null), sem efeitos colaterais. */
export async function sessaoDe(db, token) {
  const s = token && (await db.prepare(`SELECT usuario_id FROM sessoes s JOIN usuarios u ON u.id=s.usuario_id WHERE s.token_hash=? AND s.expira_em > ? AND u.ativo=1`).get(sha(token), new Date().toISOString()));
  return s ? await carregarUsuario(db, s.usuario_id) : null;
}

