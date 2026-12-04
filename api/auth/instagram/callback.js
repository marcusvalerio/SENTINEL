/** Volta do login do Instagram: troca o código por token de longa duração e guarda cifrado. */
import { sql, prontoBanco } from '../../_lib/db.js';
import { cifrar } from '../../_lib/cripto.js';
import { trocarCodigo, assinarWebhook } from '../../_lib/instagram.js';
import { FLUXOS } from '../../_lib/fluxos.js';

const pagina = (titulo, texto, status = 200) => new Response(
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title>
  <body style="font-family:system-ui;max-width:420px;margin:15vh auto;padding:0 20px"><h1 style="font-size:22px">${titulo}</h1><p>${texto}</p></body>`,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function GET(request) {
  const url = new URL(request.url);
  const p = url.searchParams;
  if (p.get('error')) return pagina('Conexão cancelada', esc(p.get('error_description') || p.get('error')), 400);
  const code = (p.get('code') || '').replace(/#_$/, '');
  if (!code) return pagina('Faltou o código', 'Abra o login do Instagram de novo.', 400);

  // state "fluxo:<nome>" define o roteiro do robô nessa conta. Sem state: conta conectada, robô calado.
  const pedido = (p.get('state') || '').match(/^fluxo:([a-z0-9_-]+)$/)?.[1];
  const fluxo = pedido && FLUXOS[pedido] ? pedido : null;

  try {
    const redirectUri = `${url.origin}${url.pathname}`;
    const t = await trocarCodigo({ code, redirectUri });
    await prontoBanco();
    await sql()`INSERT INTO ig_contas (ig_user_id, username, token_cifrado, token_expira_em, fluxo)
      VALUES (${t.igUserId}, ${t.username}, ${cifrar(t.token)}, now() + make_interval(secs => ${Number(t.expiraEmSeg) || 0}), ${fluxo})
      ON CONFLICT (ig_user_id) DO UPDATE SET username = EXCLUDED.username, token_cifrado = EXCLUDED.token_cifrado,
        token_expira_em = EXCLUDED.token_expira_em, fluxo = COALESCE(EXCLUDED.fluxo, ig_contas.fluxo), atualizado_em = now()`;
    let aviso = '';
    try { await assinarWebhook(t.token); } catch (e) { aviso = ` (Não consegui ativar o webhook automaticamente: ${esc(e.message)})`; }
    return pagina('Instagram conectado', `A conta <b>@${esc(t.username)}</b> está ligada ao bot. Pode fechar esta página.${aviso}`);
  } catch (e) {
    console.error('[ig] callback falhou:', e.message);
    return pagina('Não deu para conectar', 'Tente de novo em alguns minutos. Se continuar, confira o App ID, o App Secret e a URL de redirecionamento no painel da Meta.', 502);
  }
}
