// Caminhos e chave-mestra do Piatã Atende.
// DATA_DIR (env) define onde ficam banco, mídia e segredos; o padrão continua ./data.
// ATENDE_SECRET_KEY (env) fornece a chave de criptografia dos segredos fora do disco de dados;
// sem ela, a chave é gerada e guardada em DATA_DIR/.secret.key (comportamento original).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(__dirname, '..', 'data');

export const KEY_FILE = path.join(DATA_DIR, '.secret.key');

export function getMasterKey() {
  const envKey = String(process.env.ATENDE_SECRET_KEY || '').trim();
  if (envKey) {
    if (/^[0-9a-fA-F]{64}$/.test(envKey)) return Buffer.from(envKey, 'hex');
    return crypto.createHash('sha256').update(envKey).digest();
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(KEY_FILE)) {
    const raw = fs.readFileSync(KEY_FILE, 'utf8').trim();
    if (raw.length === 64) return Buffer.from(raw, 'hex');
  }
  const key = crypto.randomBytes(32);
  fs.writeFileSync(KEY_FILE, key.toString('hex'), { mode: 0o600 });
  return key;
}

export function encryptSecret(plain) {
  if (plain === undefined || plain === null || plain === '') return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getMasterKey(), iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
}

export function decryptSecret(value) {
  if (!value || typeof value !== 'string') return '';
  if (!value.startsWith('enc:v1:')) return value;
  const parts = value.split(':');
  if (parts.length !== 5) return '';
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', getMasterKey(), Buffer.from(parts[2], 'base64'));
    decipher.setAuthTag(Buffer.from(parts[3], 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(parts[4], 'base64')), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

// Campos secretos guardados cifrados dentro de settings (ex.: chave do provedor de IA em ai_config).
export const ENCRYPTED_SETTING_FIELDS = { ai_config: ['apiKey'] };
