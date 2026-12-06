import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './db.js';

// ---------- Base32 (RFC 4648, sem padding) ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(buf) {
  let bits = 0, val = 0, out = '';
  for (const b of buf) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
export function deBase32(s) {
  const limpo = String(s).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0, val = 0; const out = [];
  for (const c of limpo) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}

// ---------- TOTP (RFC 6238, HMAC-SHA1) ----------
/** Código TOTP para um segredo (Buffer) no instante `segundos`. */
export function totp(segredo, segundos = Date.now() / 1000, { digitos = 6, passo = 30 } = {}) {
  const contador = Math.floor(segundos / passo);
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(contador));
  const hm = crypto.createHmac('sha1', segredo).update(msg).digest();
  const o = hm[hm.length - 1] & 15;
  const n = ((hm[o] & 127) << 24) | (hm[o + 1] << 16) | (hm[o + 2] << 8) | hm[o + 3];
  return String(n % 10 ** digitos).padStart(digitos, '0');
}
/** Confere com janela de ±1 passo. */
export function conferirTotp(segredo, codigo, segundos = Date.now() / 1000) {
  const c = String(codigo || '').replace(/\D/g, '');
  if (c.length !== 6) return false;
  for (const d of [-1, 0, 1]) {
    const esperado = totp(segredo, segundos + d * 30);
    if (crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(c))) return true;
  }
  return false;
}
export const novoSegredoTotp = () => base32(crypto.randomBytes(20));
export const uriTotp = (segredoB32, conta, emissor = 'Piatã') =>
  `otpauth://totp/${encodeURIComponent(emissor)}:${encodeURIComponent(conta)}?secret=${segredoB32}&issuer=${encodeURIComponent(emissor)}&algorithm=SHA1&digits=6&period=30`;

// ---------- Cifra do segredo (AES-256-GCM; chave fora do banco) ----------
let chave;
function chaveMestra() {
  if (chave) return chave;
  if (process.env.PIATA_SECRET_KEY) return (chave = crypto.createHash('sha256').update(process.env.PIATA_SECRET_KEY).digest());
  if (process.env.VERCEL) console.warn('[seguranca] PIATA_SECRET_KEY não definida na Vercel: a chave em /tmp some entre instâncias e o 2FA deixa de funcionar.');
  const arq = path.join(DATA_DIR, 'chave-secreta.key');
  if (!fs.existsSync(arq)) fs.writeFileSync(arq, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return (chave = Buffer.from(fs.readFileSync(arq, 'utf8').trim(), 'hex'));
}
export function cifrar(texto) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', chaveMestra(), iv);
  const enc = Buffer.concat([c.update(String(texto), 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join('.');
}
export function decifrar(blob) {
  const [v, iv, tag, enc] = String(blob || '').split('.');
  if (v !== 'v1') return null;
  const d = crypto.createDecipheriv('aes-256-gcm', chaveMestra(), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
}

// ---------- Senha provisória legível ----------
const PALAVRAS = ['arara', 'bambu', 'caju', 'duna', 'ervas', 'figo', 'garoa', 'ipe', 'jambo', 'lagoa', 'mangue', 'nuvem', 'onda', 'pitanga', 'quintal', 'rede',
  'sabia', 'tucano', 'urucum', 'vento', 'cacau', 'brisa', 'coral', 'jabuti', 'manga', 'palmito', 'piata', 'farol', 'jangada', 'sereia', 'cometa', 'tapioca'];
export function senhaProvisoria() {
  const p = () => PALAVRAS[crypto.randomInt(PALAVRAS.length)];
  return `${p()}-${p()}-${p()}-${String(crypto.randomInt(10, 100))}`;
}
export const HORAS_PROVISORIA = 72;

// ---------- Códigos de recuperação ----------
const ALF = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function codigosRecuperacao(n = 8) {
  return Array.from({ length: n }, () => {
    let s = ''; for (let i = 0; i < 8; i++) s += ALF[crypto.randomInt(ALF.length)];
    return s.slice(0, 4) + '-' + s.slice(4);
  });
}
export const hashCodigo = (c) => crypto.createHash('sha256').update(String(c).toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');

// ---------- Limite de tentativas (memória) ----------
const JANELA = 15 * 60e3;
const LIMITES = { conta: 5, ip: 30 };
const falhas = new Map();
function ler(k) {
  const t = falhas.get(k); const agora = Date.now();
  if (!t || agora - t.desde > JANELA) return { n: 0, desde: agora };
  return t;
}
/** Retorna minutos de bloqueio restantes (0 = liberado). */
export function bloqueado(chaves) {
  for (const [tipo, v] of chaves) {
    const t = ler(tipo + ':' + v);
    if (t.n >= LIMITES[tipo]) return Math.max(1, Math.ceil((t.desde + JANELA - Date.now()) / 60e3));
  }
  return 0;
}
export function falhou(chaves) {
  for (const [tipo, v] of chaves) { const k = tipo + ':' + v; const t = ler(k); t.n++; falhas.set(k, t); }
}
export function liberar(tipo, v) { falhas.delete(tipo + ':' + v); }
export function _zerarLimites() { falhas.clear(); }

// ---------- Registro de atividade ----------
export const TIPOS_ATIVIDADE = {
  acesso: ['usuario', 'sessao'],
  clientes: ['cliente', 'marca'],
  financeiro: ['fatura', 'cobranca', 'contrato', 'conta'],
  projetos: ['projeto', 'cartao'],
  comercial: ['proposta', 'lead'],
};
/** registrar(db, req, 'cliente_criado', 'cliente', 12, 'Café Aurora') — nunca derruba a requisição. */
export async function registrar(db, req, acao, entidade, entidadeId = null, resumo = null, usuarioId) {
  try {
    const uid = usuarioId !== undefined ? usuarioId : (req?.user?.id || null);
    await db.prepare('INSERT INTO atividades (usuario_id, acao, entidade, entidade_id, resumo, ip) VALUES (?,?,?,?,?,?)')
      .run(uid || null, acao, entidade, entidadeId == null ? null : Number(entidadeId), resumo ? String(resumo).slice(0, 200) : null, req?.ip || null);
  } catch (e) { console.error('[atividade]', e.message); }
}
export { podarAtividades } from './db.js';
