/**
 * Integração com o Cortex (cliente do Estúdio): envia o pedido de Beta pela mesma função pública
 * que o site do Cortex usa (submit_beta_access_request). A conta é criada quando o admin aprova no
 * Cortex (/admin/acessos), com 2 meses de Beta. Aqui nada promete acesso.
 */
import { sql, prontoBanco } from './db.js';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const planoPara = (n) => (n <= 2 ? 'BASIC' : 'PRO');
export class ErroValidacao extends Error {}

export function validar(b) {
  const t = (v, max = 160) => String(v ?? '').trim().slice(0, max);
  const d = {
    nome: t(b.nome),
    barbearia: t(b.barbearia),
    email_dono: t(b.email_dono, 254).toLowerCase(),
    whatsapp: String(b.whatsapp ?? '').replace(/\D/g, ''),
    num_barbeiros: Number(b.num_barbeiros),
    instagram_username: t(b.instagram_username, 60).replace(/^@/, '').toLowerCase() || null,
  };
  const erros = [];
  if (!d.nome) erros.push('nome é obrigatório');
  if (!d.barbearia) erros.push('barbearia é obrigatória');
  if (!EMAIL_RE.test(d.email_dono)) erros.push('email_dono inválido');
  if (d.whatsapp.length < 10 || d.whatsapp.length > 13) erros.push('whatsapp inválido');
  if (!Number.isInteger(d.num_barbeiros) || d.num_barbeiros < 1) erros.push('num_barbeiros deve ser inteiro maior ou igual a 1');
  if (erros.length) throw new ErroValidacao(erros.join('; '));
  return d;
}

async function pedirBeta(d) {
  const url = process.env.CORTEX_SUPABASE_URL, chave = process.env.CORTEX_SUPABASE_ANON_KEY;
  if (!url || !chave) throw new Error('CORTEX_SUPABASE_URL/ANON_KEY não configuradas');
  const r = await fetch(`${url}/rest/v1/rpc/submit_beta_access_request`, {
    method: 'POST',
    headers: { apikey: chave, Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_email: d.email_dono, p_name: d.nome, p_barbershop_name: d.barbearia, p_phone: d.whatsapp, p_region: null }),
  });
  const corpo = await r.json().catch(() => null);
  if (r.ok) return { status: 'beta_solicitado', id: typeof corpo === 'string' ? corpo : null };
  if (corpo?.message === 'SOLICITACAO_JA_EXISTE') return { status: 'ja_solicitado', id: null };
  throw new Error(`Cortex: ${corpo?.message || 'HTTP ' + r.status}`);
}

async function salvarLead(d, extra) {
  try {
    await prontoBanco();
    await sql()`INSERT INTO leads_instagram (fluxo, nome, nome_barbearia, email_dono, whatsapp, qtd_barbeiros, instagram_username, data_dm, plano_inicial, status, origem, ref_externa, ig_conta_id, ig_sender_id, erro)
      VALUES ('cortex', ${d.nome}, ${d.barbearia}, ${d.email_dono}, ${d.whatsapp}, ${d.num_barbeiros}, ${d.instagram_username}, ${extra.data_dm ?? null},
        ${planoPara(d.num_barbeiros)}, ${extra.status}, ${extra.origem || 'instagram_dm'}, ${extra.ref ?? null}, ${extra.ig_conta_id ?? null}, ${extra.ig_sender_id ?? null}, ${extra.erro ?? null})`;
  } catch (e) { console.error('[cortex] falha ao salvar lead:', e.message); }
}

/** Já existe lead (mesmo e-mail ou @) que chegou ao Cortex? Evita pedido duplicado. */
async function jaPedido(d) {
  try {
    await prontoBanco();
    const r = await sql()`SELECT ref_externa FROM leads_instagram WHERE fluxo = 'cortex' AND status IN ('beta_solicitado','ja_solicitado')
      AND (lower(email_dono) = ${d.email_dono} OR (${d.instagram_username}::text IS NOT NULL AND lower(instagram_username) = ${d.instagram_username})) LIMIT 1`;
    return r[0] || null;
  } catch { return null; }
}

/** Pede o Beta no Cortex e registra o lead. Qualquer erro vira "aguardando_criacao". */
export async function onboarding(d, extra = {}) {
  const antes = await jaPedido(d);
  if (antes) { await salvarLead(d, { ...extra, status: 'ja_solicitado', ref: antes.ref_externa }); return { status: 'ja_solicitado' }; }
  try {
    const r = await pedirBeta(d);
    await salvarLead(d, { ...extra, status: r.status, ref: r.id });
    return r;
  } catch (e) {
    console.error('[cortex] pedido de beta falhou:', e.message);
    await salvarLead(d, { ...extra, status: 'aguardando_criacao', erro: e.message.slice(0, 300) });
    return { status: 'aguardando_criacao' };
  }
}
