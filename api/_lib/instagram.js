/** Chamadas à API do Instagram (login com Instagram, Graph API). */
const GRAPH = 'https://graph.instagram.com/v23.0';

async function chamar(url, opts = {}) {
  const r = await fetch(url, opts);
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok || corpo.error) {
    const msg = corpo.error?.message || corpo.error_message || `HTTP ${r.status}`;
    throw new Error(`Instagram: ${msg}`);
  }
  return corpo;
}

export function enviarMensagem(token, destinatarioId, texto) {
  return chamar(`${GRAPH}/me/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ recipient: { id: destinatarioId }, message: { text: texto } }),
  });
}

/** @username de quem mandou a DM (pode falhar se a pessoa restringiu; aí fica vazio). */
export async function usernameDe(token, igsid) {
  try {
    const r = await chamar(`${GRAPH}/${encodeURIComponent(igsid)}?fields=username`, { headers: { Authorization: `Bearer ${token}` } });
    return r.username || null;
  } catch { return null; }
}

export async function trocarCodigo({ code, redirectUri }) {
  const form = new URLSearchParams({
    client_id: process.env.META_APP_ID || '',
    client_secret: process.env.META_APP_SECRET || '',
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
    code,
  });
  const curto = await chamar('https://api.instagram.com/oauth/access_token', { method: 'POST', body: form });
  const longo = await chamar(`https://graph.instagram.com/access_token?${new URLSearchParams({
    grant_type: 'ig_exchange_token', client_secret: process.env.META_APP_SECRET || '', access_token: curto.access_token })}`);
  const eu = await chamar(`${GRAPH}/me?fields=user_id,username`, { headers: { Authorization: `Bearer ${longo.access_token}` } });
  return { token: longo.access_token, expiraEmSeg: longo.expires_in, igUserId: String(eu.user_id), username: eu.username };
}

/** Liga a conta ao webhook do app (mensagens). */
export function assinarWebhook(token) {
  return chamar(`${GRAPH}/me/subscribed_apps?subscribed_fields=messages`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
}
