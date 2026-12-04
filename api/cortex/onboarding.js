/** POST /api/cortex/onboarding — mesmo cadastro do robô, por API (ex.: formulário). Envia o pedido de Beta ao Cortex. */
import { validar, onboarding, planoPara, ErroValidacao } from '../_lib/cortex.js';

const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });

export async function POST(request) {
  const chave = process.env.CORTEX_ONBOARDING_KEY;
  if (chave && request.headers.get('x-api-key') !== chave) return json({ erro: 'não autorizado' }, 401);
  let b;
  try { b = await request.json(); } catch { return json({ erro: 'JSON inválido' }, 400); }
  let d;
  try { d = validar(b || {}); } catch (e) {
    if (e instanceof ErroValidacao) return json({ erro: e.message }, 422);
    throw e;
  }
  const r = await onboarding(d, { origem: 'api' });
  const plano = planoPara(d.num_barbeiros);
  if (r.status === 'aguardando_criacao') return json({ status: r.status, plano_inicial: plano, mensagem: 'Cadastro recebido. O pedido ainda não chegou ao Cortex; a equipe vai concluir.' }, 202);
  return json({ status: r.status, plano_inicial: plano, mensagem: 'Pedido de Beta enviado. O acesso é liberado depois da aprovação, com 2 meses grátis.' }, r.status === 'beta_solicitado' ? 201 : 200);
}
