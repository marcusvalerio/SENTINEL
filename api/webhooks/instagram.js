/** Webhook do Instagram (Meta): verificação (GET) e mensagens (POST). Serve várias contas conectadas. */
import { sql, prontoBanco } from '../_lib/db.js';
import { assinaturaValida, decifrar } from '../_lib/cripto.js';
import { enviarMensagem, usernameDe } from '../_lib/instagram.js';
import { FLUXOS } from '../_lib/fluxos.js';

export function GET(request) {
  const p = new URL(request.url).searchParams;
  const esperado = process.env.META_VERIFY_TOKEN;
  if (esperado && p.get('hub.mode') === 'subscribe' && p.get('hub.verify_token') === esperado) {
    return new Response(p.get('hub.challenge') || '', { status: 200, headers: { 'Content-Type': 'text/plain' } });
  }
  return new Response('Forbidden', { status: 403 });
}

export async function POST(request) {
  const corpo = await request.text();
  if (!assinaturaValida(corpo, request.headers.get('x-hub-signature-256'), process.env.META_APP_SECRET)) {
    return new Response('assinatura inválida', { status: 401 });
  }
  let evento;
  try { evento = JSON.parse(corpo); } catch { return new Response('json inválido', { status: 400 }); }
  if (evento.object !== 'instagram') return new Response('ok');

  await prontoBanco();
  for (const entrada of evento.entry || []) {
    for (const m of entrada.messaging || []) {
      try { await tratar(String(entrada.id), m); }
      catch (e) { console.error('[ig] erro ao tratar mensagem:', e.message); }
    }
  }
  // Sempre 200 depois de processar, para a Meta não reenviar em loop.
  return new Response('ok');
}

async function conta(contaId) {
  const [c] = await sql()`SELECT ig_user_id, username, token_cifrado, fluxo, ativo FROM ig_contas WHERE ig_user_id = ${contaId}`;
  if (c) return c.ativo ? { id: c.ig_user_id, fluxo: c.fluxo, token: decifrar(c.token_cifrado) } : null;
  // Conta configurada só por variável (antes de conectar pelo login). Roteiro em INSTAGRAM_FLUXO (padrão: cortex).
  if (process.env.INSTAGRAM_ACCESS_TOKEN) return { id: contaId, fluxo: process.env.INSTAGRAM_FLUXO || 'cortex', token: process.env.INSTAGRAM_ACCESS_TOKEN };
  return null;
}

async function tratar(contaId, m) {
  const msg = m.message;
  if (!msg || msg.is_echo || !msg.text || !m.sender?.id) return; // ignora ecos, reações, mídia
  const senderId = String(m.sender.id);
  if (senderId === contaId) return;

  const q = sql();
  const novo = await q`INSERT INTO ig_mensagens_processadas (mid) VALUES (${msg.mid}) ON CONFLICT DO NOTHING RETURNING mid`;
  if (!novo.length) return; // reenvio da Meta

  const c = await conta(contaId);
  const fluxo = c && FLUXOS[c.fluxo];
  if (!fluxo) return;

  const [conv] = await q`SELECT etapa, dados FROM ig_conversas WHERE ig_conta_id = ${contaId} AND sender_id = ${senderId}`;
  const etapa = conv?.etapa || null;
  const ctx = {
    contaId, senderId,
    dataDm: new Date(Number(m.timestamp) || Date.now()).toISOString(),
    get username() { return this._u; },
  };
  // Busca o @ só quando vai salvar (confirmação), para não gastar chamada a cada mensagem.
  if (etapa === 'confirmar') ctx._u = await usernameDe(c.token, senderId);

  const r = await fluxo.passo({ etapa, dados: conv?.dados || {}, texto: msg.text, ctx });
  if (!r.respostas.length && !conv) return;

  await q`INSERT INTO ig_conversas (ig_conta_id, sender_id, fluxo, etapa, dados, atualizado_em)
    VALUES (${contaId}, ${senderId}, ${c.fluxo}, ${r.etapa}, ${JSON.stringify(r.dados)}::jsonb, now())
    ON CONFLICT (ig_conta_id, sender_id) DO UPDATE SET etapa = EXCLUDED.etapa, dados = EXCLUDED.dados, fluxo = EXCLUDED.fluxo, atualizado_em = now()`;
  for (const texto of r.respostas) await enviarMensagem(c.token, senderId, texto);
}
