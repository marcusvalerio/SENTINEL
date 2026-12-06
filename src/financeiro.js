import { getConfig } from './db.js';
import { hoje, avancarCiclo } from './util.js';

export const CATEGORIAS = {
  fornecedores: 'Fornecedores', freelas: 'Freelas', ferramentas: 'Ferramentas e assinaturas', impostos: 'Impostos e taxas',
  pessoal: 'Equipe e pró-labore', aluguel: 'Aluguel e estrutura', marketing: 'Marketing próprio', outros: 'Outros',
};

/** "2026-12" → "2027-01" etc. */
export function somarMes(m, n) {
  const [y, mm] = m.split('-').map(Number); const d = new Date(y, mm - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
const ultimoDia = (m) => { const [y, mm] = m.split('-').map(Number); return `${m}-${String(new Date(y, mm, 0).getDate()).padStart(2, '0')}`; };
const comDia = (m, dia) => { const [y, mm] = m.split('-').map(Number); return `${m}-${String(Math.min(dia, new Date(y, mm, 0).getDate())).padStart(2, '0')}`; };

/**
 * Contas recorrentes: garante uma instância por mês até o fim do mês seguinte a `ref`.
 * Cada série é identificada por serie_id (= id da 1ª conta). Idempotente (índice único série+vencimento).
 */
export async function gerarRecorrencias(db, ref = hoje()) {
  const limite = ultimoDia(somarMes(ref.slice(0, 7), 1));
  const series = (await db.prepare(`SELECT serie_id, MAX(vencimento) ult FROM contas_pagar WHERE recorrente=1 AND serie_id IS NOT NULL GROUP BY serie_id`).all());
  const base = db.prepare('SELECT * FROM contas_pagar WHERE serie_id=? AND vencimento=?');
  const primeira = db.prepare('SELECT vencimento FROM contas_pagar WHERE id=?');
  const ins = db.prepare(`INSERT OR IGNORE INTO contas_pagar (descricao, fornecedor_id, categoria, valor, vencimento, recorrente, serie_id, observacoes) VALUES (?,?,?,?,?,1,?,?)`);
  let criadas = 0;
  for (const s of series) {
    const b = await base.get(s.serie_id, s.ult);
    const dia = Number(((await primeira.get(s.serie_id))?.vencimento || s.ult).slice(8, 10));
    let m = somarMes(s.ult.slice(0, 7), 1);
    while (comDia(m, dia) <= limite) {
      criadas += Number((await ins.run(b.descricao, b.fornecedor_id, b.categoria, b.valor, comDia(m, dia), s.serie_id, b.observacoes)).changes);
      m = somarMes(m, 1);
    }
  }
  return criadas;
}

/**
 * Fluxo de caixa mensal: realizado (pagamentos efetivos) nos meses passados,
 * previsto (faturas/contas em aberto + contratos e recorrências projetados) do mês atual em diante.
 */
export async function fluxoCaixa(db, { ref = hoje(), passados = 6, futuros = 3 } = {}) {
  await gerarRecorrencias(db, ref);
  const atual = ref.slice(0, 7);
  const meses = Array.from({ length: passados + futuros }, (_, i) => somarMes(atual, i - passados + 1));
  const primeiro = meses[0]; const fimHorizonte = ultimoDia(meses.at(-1));
  const caixaInicial = Number(await getConfig(db, 'caixa_inicial') || 0);
  const um = async (sql, ...p) => (await db.prepare(sql).get(...p)).v;

  let saldo = caixaInicial
    + await um(`SELECT COALESCE(SUM(valor),0) v FROM faturas WHERE status='paga' AND substr(pago_em,1,7) < ?`, primeiro)
    - await um(`SELECT COALESCE(SUM(valor),0) v FROM contas_pagar WHERE status='paga' AND substr(pago_em,1,7) < ?`, primeiro);

  // contratos ativos ainda sem fatura gerada → projeção por ciclo
  const projContratos = {};
  const subs = (await db.prepare(`SELECT a.*, p.ciclo, COALESCE(a.valor,p.valor) vf FROM assinaturas a JOIN planos p ON p.id=a.plano_id WHERE a.status='ativa'`).all());
  for (const s of subs) {
    let v = s.proximo_vencimento; let guarda = 0;
    while (v <= fimHorizonte && (!s.fim || v <= s.fim) && guarda++ < 60) {
      if (v.slice(0, 7) >= atual) projContratos[v.slice(0, 7)] = (projContratos[v.slice(0, 7)] || 0) + s.vf;
      v = avancarCiclo(v, s.ciclo, s.dia_vencimento);
    }
  }
  // séries recorrentes ativas → projeção mensal além do que já foi gerado
  const projDespesas = {};
  const series = (await db.prepare(`SELECT serie_id, MAX(vencimento) ult FROM contas_pagar WHERE recorrente=1 AND serie_id IS NOT NULL GROUP BY serie_id`).all());
  for (const s of series) {
    const valor = (await db.prepare('SELECT valor FROM contas_pagar WHERE serie_id=? AND vencimento=?').get(s.serie_id, s.ult)).valor;
    for (let m = somarMes(s.ult.slice(0, 7), 1); m <= meses.at(-1); m = somarMes(m, 1)) projDespesas[m] = (projDespesas[m] || 0) + valor;
  }

  const linhas = [];
  for (const m of meses) linhas.push(await (async () => {
    const tipo = m < atual ? 'realizado' : m === atual ? 'atual' : 'projetado';
    const entradas = await um(`SELECT COALESCE(SUM(valor),0) v FROM faturas WHERE status='paga' AND substr(pago_em,1,7)=?`, m);
    const saidas = await um(`SELECT COALESCE(SUM(valor),0) v FROM contas_pagar WHERE status='paga' AND substr(pago_em,1,7)=?`, m);
    let aReceber = 0, aPagar = 0;
    if (tipo !== 'realizado') {
      // em aberto vencidas entram no mês atual (ainda podem entrar/sair)
      const op = tipo === 'atual' ? '<=' : '=';
      aReceber = await um(`SELECT COALESCE(SUM(valor),0) v FROM faturas WHERE status='pendente' AND substr(vencimento,1,7) ${op} ?`, m) + (projContratos[m] || 0);
      aPagar = await um(`SELECT COALESCE(SUM(valor),0) v FROM contas_pagar WHERE status='pendente' AND substr(vencimento,1,7) ${op} ?`, m) + (projDespesas[m] || 0);
    }
    saldo += entradas - saidas + aReceber - aPagar;
    return { mes: m, tipo, entradas, saidas, a_receber: aReceber, a_pagar: aPagar, resultado: entradas - saidas + aReceber - aPagar, saldo };
  })());
  const saldoHoje = caixaInicial
    + await um(`SELECT COALESCE(SUM(valor),0) v FROM faturas WHERE status='paga' AND pago_em <= ?`, ref)
    - await um(`SELECT COALESCE(SUM(valor),0) v FROM contas_pagar WHERE status='paga' AND pago_em <= ?`, ref);
  return { caixa_inicial: caixaInicial, saldo_hoje: saldoHoje, meses: linhas };
}

/** Resultado (regime de caixa) do mês: receita recebida, despesas pagas por categoria, lucro e o que ainda falta realizar. */
export async function resultadoMes(db, mes) {
  const um = async (sql, ...p) => (await db.prepare(sql).get(...p)).v;
  const receita = await um(`SELECT COALESCE(SUM(valor),0) v FROM faturas WHERE status='paga' AND substr(pago_em,1,7)=?`, mes);
  const porCat = (await db.prepare(`SELECT categoria, SUM(valor) v, COUNT(*) n FROM contas_pagar WHERE status='paga' AND substr(pago_em,1,7)=? GROUP BY categoria ORDER BY v DESC`).all(mes))
    .map((c) => ({ ...c, nome: CATEGORIAS[c.categoria] || c.categoria }));
  const despesas = porCat.reduce((s, c) => s + c.v, 0);
  const porCliente = (await db.prepare(`SELECT c.nome, SUM(f.valor) v FROM faturas f JOIN clientes c ON c.id=f.cliente_id WHERE f.status='paga' AND substr(f.pago_em,1,7)=? GROUP BY c.id ORDER BY v DESC LIMIT 8`).all(mes));
  const aReceber = await um(`SELECT COALESCE(SUM(valor),0) v FROM faturas WHERE status='pendente' AND substr(vencimento,1,7)=?`, mes);
  const aPagar = await um(`SELECT COALESCE(SUM(valor),0) v FROM contas_pagar WHERE status='pendente' AND substr(vencimento,1,7)=?`, mes);
  const lucro = receita - despesas;
  return { mes, receita, despesas, lucro, margem: receita ? lucro / receita : 0, categorias: porCat, clientes: porCliente, a_receber: aReceber, a_pagar: aPagar };
}
