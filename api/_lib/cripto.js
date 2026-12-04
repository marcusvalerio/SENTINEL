/** Tokens do Instagram ficam cifrados (AES-256-GCM) com a chave TOKEN_ENC_KEY (64 hex). */
import crypto from 'node:crypto';

function chave() {
  const k = process.env.TOKEN_ENC_KEY || '';
  if (!/^[0-9a-f]{64}$/i.test(k)) throw new Error('TOKEN_ENC_KEY ausente ou inválida (64 caracteres hex)');
  return Buffer.from(k, 'hex');
}

export function cifrar(texto) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', chave(), iv);
  const dados = Buffer.concat([c.update(String(texto), 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), dados.toString('base64')].join(':');
}

export function decifrar(pacote) {
  const [v, iv, tag, dados] = String(pacote).split(':');
  if (v !== 'v1') throw new Error('formato de token desconhecido');
  const d = crypto.createDecipheriv('aes-256-gcm', chave(), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(dados, 'base64')), d.final()]).toString('utf8');
}

/** Compara a assinatura X-Hub-Signature-256 da Meta com o corpo bruto. */
export function assinaturaValida(corpo, cabecalho, segredo) {
  if (!segredo || !cabecalho || !cabecalho.startsWith('sha256=')) return false;
  const esperado = Buffer.from('sha256=' + crypto.createHmac('sha256', segredo).update(corpo).digest('hex'));
  const recebido = Buffer.from(cabecalho);
  return esperado.length === recebido.length && crypto.timingSafeEqual(esperado, recebido);
}
