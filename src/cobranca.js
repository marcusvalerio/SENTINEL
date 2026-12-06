import { getConfig, tx } from './db.js';
import { hoje, addDias, diffDias, avancarCiclo, brl, dataBR, preencher } from './util.js';

/** Gera faturas das assinaturas ativas que vencem dentro da janela configurada. */
export async function gerarFaturas(db, ref = hoje()) {
  const janela = Number(await getConfig(db, 'dias_gerar_fatura') || 5);
  const limite = addDias(ref, janela);
  const subs = (await db.prepare(`SELECT a.*, COALESCE(NULLIF(a.descricao,''), p.nome) plano, p.ciclo, COALESCE(a.valor, p.valor) valor_final
    FROM assinaturas a JOIN planos p ON p.id=a.plano_id
    WHERE a.status='ativa' AND a.proximo_vencimento <= ?`).all(limite));
  const fimOk = (s, v) => !s.fim || v <= s.fim; // contrato com data de término não gera além dela
  let criadas = 0;
  const ins = db.prepare(`INSERT OR IGNORE INTO faturas (assinatura_id, cliente_id, descricao, valor, vencimento) VALUES (?,?,?,?,?)`);
  const upd = db.prepare('UPDATE assinaturas SET proximo_vencimento=? WHERE id=?');
  await tx(db, async () => {
    for (const s of subs) {
      let venc = s.proximo_vencimento;
      // loop cobre assinaturas antigas com vários ciclos pendentes
      while (venc <= limite && fimOk(s, venc)) {
        criadas += Number((await ins.run(s.id, s.cliente_id, s.plano, s.valor_final, venc)).changes);
        venc = avancarCiclo(venc, s.ciclo, s.dia_vencimento);
      }
      await upd.run(venc, s.id);
    }
  });
  return criadas;
}

const TRATAMENTO = /^(dr|dra|sr|sra|srta|prof|profa|eng)\.?$/i;
/** Primeiro nome, pulando pronomes de tratamento ("Dr. Paulo Arantes" → "Paulo"). */
export const primeiro = (s) => String(s || '').trim().split(/\s+/).find((p) => p && !TRATAMENTO.test(p)) || '';
export async function montarMensagem(db, fatura, texto, ref = hoje()) {
  const contato = primeiro(fatura.contato) || primeiro(fatura.cliente_nome);
  return preencher(texto, {
    nome: contato,
    contato,
    empresa: fatura.cliente_nome,
    agencia: await getConfig(db, 'agencia_nome') || '',
    nome_completo: fatura.cliente_nome,
    plano: fatura.descricao || 'assinatura',
    valor: brl(fatura.valor),
    vencimento: dataBR(fatura.vencimento),
    dias_atraso: Math.max(0, diffDias(ref, fatura.vencimento)),
    pagamento: await getConfig(db, 'pagamento') || '',
  });
}

/** Lista o que deve ser enviado hoje pela régua (sem enviar). */
export async function pendentesDeEnvio(db, ref = hoje()) {
  const regua = JSON.parse(await getConfig(db, 'regua') || '[]').filter((r) => r.ativo);
  const faturas = (await db.prepare(`SELECT f.*, c.nome cliente_nome, c.contato, c.telefone FROM faturas f
    JOIN clientes c ON c.id=f.cliente_id
    LEFT JOIN assinaturas a ON a.id=f.assinatura_id
    WHERE f.status='pendente' AND c.ativo=1 AND COALESCE(a.cobranca_automatica,1)=1`).all());
  const jaEnviada = db.prepare(`SELECT 1 FROM mensagens WHERE fatura_id=? AND gatilho=? AND status='enviada'`);
  const fila = [];
  for (const f of faturas) {
    const dias = diffDias(ref, f.vencimento); // negativo = antes do vencimento
    // pega a etapa mais recente da régua já alcançada (evita disparar etapas atrasadas em sequência)
    const etapa = regua.filter((r) => r.dias <= dias).sort((a, b) => b.dias - a.dias)[0];
    if (!etapa || dias - etapa.dias > 1) continue; // só envia no dia (tolerância de 1 dia)
    if (await jaEnviada.get(f.id, etapa.gatilho)) continue;
    fila.push({ fatura: f, gatilho: etapa.gatilho, texto: await montarMensagem(db, f, etapa.texto, ref) });
  }
  return fila;
}

export async function registrarEnvio(db, enviar, { fatura, cliente, gatilho, texto, telefone }) {
  try {
    await enviar(telefone, texto);
    await db.prepare(`INSERT INTO mensagens (fatura_id, cliente_id, gatilho, telefone, texto, status) VALUES (?,?,?,?,?, 'enviada')`)
      .run(fatura?.id ?? null, cliente, gatilho, telefone, texto);
    return { ok: true };
  } catch (e) {
    await db.prepare(`INSERT INTO mensagens (fatura_id, cliente_id, gatilho, telefone, texto, status, erro) VALUES (?,?,?,?,?, 'erro', ?)`)
      .run(fatura?.id ?? null, cliente, gatilho, telefone, texto, e.message);
    return { ok: false, erro: e.message };
  }
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** Executa o ciclo completo: gera faturas e envia a régua do dia. */
export async function rodarCobranca(db, enviar, { ref = hoje(), intervaloMs = 8000 } = {}) {
  const geradas = await gerarFaturas(db, ref);
  const fila = await pendentesDeEnvio(db, ref);
  let enviadas = 0, erros = 0;
  for (const [i, item] of fila.entries()) {
    const r = await registrarEnvio(db, enviar, { fatura: item.fatura, cliente: item.fatura.cliente_id, gatilho: item.gatilho, texto: item.texto, telefone: item.fatura.telefone });
    r.ok ? enviadas++ : erros++;
    // intervalo aleatório entre envios para reduzir risco de bloqueio do número
    if (i < fila.length - 1) await espera(intervaloMs + Math.random() * intervaloMs);
  }
  return { geradas, enviadas, erros, data: ref };
}
