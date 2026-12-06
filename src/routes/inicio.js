import express from 'express';
import { pode } from '../auth.js';
import { hoje, addDias } from '../util.js';
import { pendentesDeEnvio, gerarFaturas } from '../cobranca.js';
import { gerarRecorrencias, fluxoCaixa } from '../financeiro.js';
import { criarChat } from './chat.js';
import { h } from '../valida.js';

/** Início: o que importa para quem está logado. */
export function rotasInicio(db) {
  const r = express.Router();
  const chat = criarChat(db);
  r.get('/inicio', h(async (req, res) => {
    const u = req.user; const h0 = hoje(); const semana = addDias(h0, 7);
    const out = { usuario: { id: u.id, nome: u.nome, papel: u.papel } };
    out.tarefas = u.id ? (await db.prepare(`SELECT k.id, k.titulo, k.prazo, k.projeto_id, p.nome projeto_nome, c.nome cliente_nome, co.nome coluna_nome
        FROM cartoes k JOIN cartao_responsaveis cr ON cr.cartao_id=k.id JOIN projetos p ON p.id=k.projeto_id JOIN colunas co ON co.id=k.coluna_id
        LEFT JOIN clientes c ON c.id=p.cliente_id
        WHERE cr.usuario_id=? AND co.concluida=0 AND p.status<>'concluido'
        ORDER BY CASE WHEN k.prazo IS NULL THEN 1 ELSE 0 END, k.prazo LIMIT 8`).all(u.id)) : [];
    out.tarefas_total = u.id ? (await db.prepare(`SELECT COUNT(*) n FROM cartoes k JOIN cartao_responsaveis cr ON cr.cartao_id=k.id JOIN colunas co ON co.id=k.coluna_id JOIN projetos p ON p.id=k.projeto_id WHERE cr.usuario_id=? AND co.concluida=0 AND p.status<>'concluido'`).get(u.id)).n : 0;
    out.prazos = (await db.prepare(`SELECT p.id, p.nome, p.prazo, c.nome cliente_nome FROM projetos p LEFT JOIN clientes c ON c.id=p.cliente_id
      WHERE p.status IN ('andamento','planejamento') AND p.prazo IS NOT NULL AND p.prazo <= ? ORDER BY p.prazo LIMIT 5`).all(addDias(h0, 14)));
    if (u.id) {
      const canais = (await chat.canaisDo(u.id)).filter((c) => c.nao_lidas).sort((a, b) => (b.ultima?.id || 0) - (a.ultima?.id || 0));
      out.chat = { total: canais.reduce((s, c) => s + c.nao_lidas, 0), mencoes: canais.reduce((s, c) => s + c.mencoes, 0), canais: canais.slice(0, 5) };
    }
    if (pode(u, 'financeiro')) {
      await gerarFaturas(db); await gerarRecorrencias(db);
      const um = async (sql, ...p) => (await db.prepare(sql).get(...p));
      const fila = await pendentesDeEnvio(db, h0);
      const fluxo = await fluxoCaixa(db, { passados: 1, futuros: 1 });
      out.financeiro = {
        saldo_hoje: fluxo.saldo_hoje,
        saldo_fim_mes: fluxo.meses[0].saldo,
        cobrar_hoje: { n: fila.length, v: fila.reduce((s, x) => s + Number(x.fatura.valor || 0), 0) },
        recebido_mes: (await um(`SELECT COALESCE(SUM(valor),0) v FROM faturas WHERE status='paga' AND substr(pago_em,1,7)=?`, h0.slice(0, 7))).v,
        pago_mes: (await um(`SELECT COALESCE(SUM(valor),0) v FROM contas_pagar WHERE status='paga' AND substr(pago_em,1,7)=?`, h0.slice(0, 7))).v,
        vencidas: await um(`SELECT COUNT(*) n, COALESCE(SUM(valor),0) v FROM faturas WHERE status='pendente' AND vencimento < ?`, h0),
        pagar_semana: (await db.prepare(`SELECT c.id, c.descricao, c.valor, c.vencimento, f.nome fornecedor_nome FROM contas_pagar c LEFT JOIN fornecedores f ON f.id=c.fornecedor_id
          WHERE c.status='pendente' AND c.vencimento <= ? ORDER BY c.vencimento LIMIT 6`).all(semana)),
      };
    }
    if (pode(u, 'comercial')) {
      out.comercial = (await db.prepare(`SELECT COUNT(*) n, COALESCE(SUM(valor_estimado),0) v FROM leads WHERE etapa IN ('novo','contato','proposta','negociacao')`).get());
    }
    res.json(out);
  }));
  return r;
}
