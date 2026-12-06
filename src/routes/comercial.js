import express from 'express';
import { registrar } from '../seguranca.js';
import { exigir } from '../auth.js';
import { tx, getConfig } from '../db.js';
import { hoje, normalizarTelefone, primeiroVencimento, brl, dataBR } from '../util.js';
import { gerarFaturas } from '../cobranca.js';
import { criarProjeto } from './projetos.js';
import { h, txt, numero, data, opcao, id, idOpc, bool, ErroEntrada } from '../valida.js';

export const ETAPAS = ['novo', 'contato', 'proposta', 'negociacao', 'ganho', 'perdido'];
const ROTULO_ETAPA = { novo: 'Novo', contato: 'Contato', proposta: 'Proposta enviada', negociacao: 'Negociação', ganho: 'Ganho', perdido: 'Perdido' };
const STATUS_PROP = ['rascunho', 'enviada', 'ganha', 'perdida'];
const r2 = (v) => Math.round(v * 100) / 100;

async function itensDe(db, pid) {
  return (await db.prepare('SELECT i.*, p.nome plano_nome, p.ciclo FROM proposta_itens i LEFT JOIN planos p ON p.id=i.plano_id WHERE proposta_id=? ORDER BY i.id').all(pid))
    .map((i) => ({ ...i, total: r2(i.quantidade * i.valor_unit) }));
}
export function totaisProposta(itens) {
  return { mensal: r2(itens.filter((i) => i.recorrente).reduce((s, i) => s + i.total, 0)), unico: r2(itens.filter((i) => !i.recorrente).reduce((s, i) => s + i.total, 0)) };
}

/** Texto pronto para colar no WhatsApp (*negrito* do WhatsApp). */
export async function textoProposta(db, p, lead, itens) {
  const t = totaisProposta(itens);
  const linha = (i) => `• ${i.quantidade !== 1 ? `${String(i.quantidade).replace('.', ',')}x ` : ''}${i.descricao} — ${brl(i.total)}${i.recorrente ? '/mês' : ''}`;
  const rec = itens.filter((i) => i.recorrente); const uni = itens.filter((i) => !i.recorrente);
  const contato = String(lead.contato || '').trim().split(/\s+/)[0];
  return [
    `Olá${contato ? ', ' + contato : ''}! Segue a proposta da ${await getConfig(db, 'agencia_nome') || 'agência'} para a ${lead.nome}.`, '',
    `*${p.titulo}*`, '',
    ...(rec.length ? ['*Mensal*', ...rec.map(linha), `Total mensal: *${brl(t.mensal)}*`, ''] : []),
    ...(uni.length ? ['*Projeto (pagamento único)*', ...uni.map(linha), `Total: *${brl(t.unico)}*`, ''] : []),
    ...(p.validade ? [`Proposta válida até ${dataBR(p.validade)}.`] : []),
    ...(p.observacoes ? ['', p.observacoes] : []),
    '', 'Fico à disposição para ajustar o que precisar.',
  ].join('\n');
}

/**
 * Proposta ganha → cliente + contratos (itens recorrentes) + faturas avulsas (itens pontuais) + projeto opcional.
 * Atômico; não converte duas vezes.
 */
export async function converterProposta(db, propostaId, opcoes = {}, autor = null) {
  const res = await tx(db, async () => {
    const p = (await db.prepare('SELECT * FROM propostas WHERE id=?').get(propostaId));
    if (!p) throw new ErroEntrada('Proposta não encontrada', 404);
    if (p.convertida_em) throw new ErroEntrada('Esta proposta já foi convertida', 409);
    const lead = (await db.prepare('SELECT * FROM leads WHERE id=?').get(p.lead_id));
    const itens = await itensDe(db, p.id);
    if (!itens.length) throw new ErroEntrada('A proposta não tem itens');
    const dia = numero(opcoes.dia_vencimento, { min: 1, max: 31, nome: 'Dia de vencimento' }) ?? 10;
    let clienteId = lead.cliente_id;
    if (!clienteId) {
      const tel = normalizarTelefone(opcoes.telefone || lead.telefone);
      if (!tel) throw new ErroEntrada('Informe o WhatsApp do cliente para a cobrança');
      clienteId = Number((await db.prepare(`INSERT INTO clientes (nome, telefone, email, documento, contato, segmento, origem, id_externo, observacoes) VALUES (?,?,?,?,?,?, 'comercial', ?, ?)`)
        .run(lead.nome, tel, lead.email, txt(opcoes.documento, { max: 30 }), lead.contato, lead.segmento, 'lead-' + lead.id, `Cliente desde a proposta "${p.titulo}"`)).lastInsertRowid);
    }
    const venc = primeiroVencimento(dia);
    const contratos = []; const faturas = [];
    const planoPorNome = db.prepare('SELECT id FROM planos WHERE lower(nome)=lower(?)');
    for (const i of itens) {
      if (i.recorrente) {
        let planoId = i.plano_id || (await planoPorNome.get(i.descricao))?.id;
        if (!planoId) planoId = Number((await db.prepare('INSERT INTO planos (nome, valor, ciclo) VALUES (?,?,?)').run(i.descricao, i.valor_unit, 'mensal')).lastInsertRowid);
        contratos.push(Number((await db.prepare('INSERT INTO assinaturas (cliente_id, plano_id, valor, dia_vencimento, proximo_vencimento, descricao, inicio) VALUES (?,?,?,?,?,?,?)')
          .run(clienteId, planoId, i.total, dia, venc, i.descricao, hoje())).lastInsertRowid));
      } else {
        faturas.push(Number((await db.prepare('INSERT INTO faturas (cliente_id, descricao, valor, vencimento) VALUES (?,?,?,?)').run(clienteId, i.descricao, i.total, venc)).lastInsertRowid));
      }
    }
    let projetoId = null;
    if (bool(opcoes.criar_projeto)) {
      projetoId = await criarProjeto(db, { nome: txt(opcoes.nome_projeto, { max: 120 }) || `${lead.nome} — ${p.titulo}`, cliente_id: clienteId,
        responsavel_id: opcoes.responsavel_id || lead.responsavel_id || autor, setor_id: opcoes.setor_id, prazo: opcoes.prazo_projeto, descricao: `Projeto aberto a partir da proposta "${p.titulo}".` }, autor);
    }
    (await db.prepare(`UPDATE propostas SET status='ganha', convertida_em=datetime('now','localtime') WHERE id=?`).run(p.id));
    (await db.prepare(`UPDATE leads SET etapa='ganho', cliente_id=?, atualizado_em=datetime('now','localtime') WHERE id=?`).run(clienteId, lead.id));
    return { cliente_id: clienteId, contratos, faturas, projeto_id: projetoId };
  });
  await gerarFaturas(db); // contratos novos já geram fatura se vencerem na janela
  return res;
}

export function rotasComercial(db) {
  const r = express.Router();
  r.use(['/leads', '/propostas', '/comercial'], exigir('comercial'));

  r.get('/comercial/servicos', async (req, res) => res.json(await db.prepare('SELECT id, nome, valor, ciclo, descricao FROM planos WHERE ativo=1 ORDER BY nome').all()));

  // ---------- Leads (funil) ----------
  r.get('/leads', async (req, res) => {
    res.json(await db.prepare(`SELECT l.*, u.nome responsavel_nome,
      (SELECT COUNT(*) FROM propostas p WHERE p.lead_id=l.id) propostas,
      (SELECT COALESCE(SUM(i.quantidade*i.valor_unit),0) FROM proposta_itens i JOIN propostas p ON p.id=i.proposta_id WHERE p.lead_id=l.id AND p.status IN ('rascunho','enviada') AND i.recorrente=1) proposta_mensal
      FROM leads l LEFT JOIN usuarios u ON u.id=l.responsavel_id
      WHERE l.etapa NOT IN ('ganho','perdido') OR l.atualizado_em >= datetime('now','-90 days')
      ORDER BY l.ordem, l.id`).all());
  });
  const camposLead = (b) => [txt(b.nome, { obrig: true, max: 120, nome: 'Empresa' }), txt(b.contato, { max: 80 }), txt(b.telefone, { max: 30 }), txt(b.email, { max: 160 }),
    txt(b.segmento, { max: 60 }), txt(b.origem, { max: 60 }), numero(b.valor_estimado, { min: 0, max: 1e9, nome: 'Valor estimado' }), idOpc(b.responsavel_id), txt(b.observacoes, { max: 4000 })];
  r.post('/leads', h(async (req, res) => {
    const b = req.body || {};
    const etapa = opcao(b.etapa, ETAPAS, { padrao: 'novo', nome: 'Etapa' });
    const ordem = (await db.prepare('SELECT COALESCE(MIN(ordem),1)-1 o FROM leads WHERE etapa=?').get(etapa)).o;
    const lid = Number((await db.prepare('INSERT INTO leads (nome, contato, telefone, email, segmento, origem, valor_estimado, responsavel_id, observacoes, etapa, ordem) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run(...camposLead({ responsavel_id: req.user.id || null, ...b }), etapa, ordem)).lastInsertRowid);
    await registrar(db, req, 'lead_criado', 'lead', lid, b.nome); res.status(201).json({ id: lid });
  }));
  r.get('/leads/:id', h(async (req, res) => {
    const l = (await db.prepare('SELECT l.*, u.nome responsavel_nome FROM leads l LEFT JOIN usuarios u ON u.id=l.responsavel_id WHERE l.id=?').get(id(req.params.id)));
    if (!l) throw new ErroEntrada('Lead não encontrado', 404);
    l.propostas = await Promise.all((await db.prepare('SELECT * FROM propostas WHERE lead_id=? ORDER BY id DESC').all(l.id)).map(async (p) => ({ ...p, ...totaisProposta(await itensDe(db, p.id)) })));
    res.json(l);
  }));
  r.put('/leads/:id', h(async (req, res) => {
    const l = (await db.prepare('SELECT * FROM leads WHERE id=?').get(id(req.params.id))); if (!l) throw new ErroEntrada('Lead não encontrado', 404);
    await db.prepare(`UPDATE leads SET nome=?, contato=?, telefone=?, email=?, segmento=?, origem=?, valor_estimado=?, responsavel_id=?, observacoes=?, atualizado_em=datetime('now','localtime') WHERE id=?`)
      .run(...camposLead({ ...l, ...req.body }), l.id);
    res.json({ ok: true });
  }));
  /** Move no funil: { etapa, posicao, motivo_perda? } */
  r.post('/leads/:id/mover', h(async (req, res) => {
    const l = (await db.prepare('SELECT * FROM leads WHERE id=?').get(id(req.params.id))); if (!l) throw new ErroEntrada('Lead não encontrado', 404);
    const etapa = opcao(req.body?.etapa, ETAPAS, { nome: 'Etapa' });
    const pos = Math.floor(numero(req.body?.posicao, { min: 0, max: 1e6 }) ?? 1e6);
    await tx(db, async () => {
      const ids = (await db.prepare('SELECT id FROM leads WHERE etapa=? AND id<>? ORDER BY ordem, id').all(etapa, l.id)).map((x) => x.id);
      ids.splice(Math.min(pos, ids.length), 0, l.id);
      for (const [i, lid] of ids.entries()) await db.prepare('UPDATE leads SET ordem=? WHERE id=?').run(i + 1, lid);
      (await db.prepare(`UPDATE leads SET etapa=?, motivo_perda=?, atualizado_em=datetime('now','localtime') WHERE id=?`).run(etapa, etapa === 'perdido' ? txt(req.body?.motivo_perda, { max: 300 }) : null, l.id));
    });
    if (etapa !== l.etapa) await registrar(db, req, 'lead_movido', 'lead', l.id, `${l.nome} → ${ROTULO_ETAPA[etapa]}`);
    res.json({ ok: true });
  }));
  r.delete('/leads/:id', h(async (req, res) => { (await db.prepare('DELETE FROM leads WHERE id=?').run(id(req.params.id))); res.json({ ok: true }); }));

  // ---------- Propostas ----------
  r.get('/propostas', h(async (req, res) => {
    const st = req.query.status; if (st) opcao(st, STATUS_PROP);
    const l = (await db.prepare(`SELECT p.*, l.nome lead_nome, l.contato, l.etapa FROM propostas p JOIN leads l ON l.id=p.lead_id ${st ? 'WHERE p.status=?' : ''} ORDER BY p.id DESC LIMIT 300`).all(...(st ? [st] : [])));
    res.json(await Promise.all(l.map(async (p) => ({ ...p, ...totaisProposta(await itensDe(db, p.id)) }))));
  }));
  r.get('/propostas/:id', h(async (req, res) => {
    const p = (await db.prepare('SELECT p.*, l.nome lead_nome, l.contato, l.telefone, l.cliente_id FROM propostas p JOIN leads l ON l.id=p.lead_id WHERE p.id=?').get(id(req.params.id)));
    if (!p) throw new ErroEntrada('Proposta não encontrada', 404);
    p.itens = await itensDe(db, p.id); Object.assign(p, totaisProposta(p.itens));
    res.json(p);
  }));
  const salvarItens = async (pid, itens) => {
    if (!Array.isArray(itens) || !itens.length) throw new ErroEntrada('Inclua pelo menos um item');
    if (itens.length > 40) throw new ErroEntrada('Itens demais');
    (await db.prepare('DELETE FROM proposta_itens WHERE proposta_id=?').run(pid));
    for (const i of itens) (await db.prepare('INSERT INTO proposta_itens (proposta_id, plano_id, descricao, quantidade, valor_unit, recorrente) VALUES (?,?,?,?,?,?)').run(
      pid, idOpc(i.plano_id, 'serviço'), txt(i.descricao, { obrig: true, max: 160, nome: 'Descrição do item' }),
      numero(i.quantidade, { min: 0.01, max: 10000, nome: 'Quantidade' }) ?? 1, numero(i.valor_unit, { obrig: true, min: 0, max: 1e9, nome: 'Valor do item' }), bool(i.recorrente) ? 1 : 0));
  };
  r.post('/propostas', h(async (req, res) => {
    const b = req.body || {};
    const lead = (await db.prepare('SELECT * FROM leads WHERE id=?').get(id(b.lead_id, 'lead'))); if (!lead) throw new ErroEntrada('Lead não encontrado', 404);
    const pid = await tx(db, async () => {
      const n = Number((await db.prepare('INSERT INTO propostas (lead_id, titulo, validade, observacoes, criado_por) VALUES (?,?,?,?,?)').run(
        lead.id, txt(b.titulo, { obrig: true, max: 160, nome: 'Título' }), data(b.validade, { nome: 'Validade' }), txt(b.observacoes, { max: 4000 }), req.user.id || null)).lastInsertRowid);
      await salvarItens(n, b.itens); return n;
    });
    await registrar(db, req, 'proposta_criada', 'proposta', pid, `${b.titulo} · ${lead.nome}`);
    res.status(201).json({ id: pid });
  }));
  r.put('/propostas/:id', h(async (req, res) => {
    const p = (await db.prepare('SELECT * FROM propostas WHERE id=?').get(id(req.params.id))); if (!p) throw new ErroEntrada('Proposta não encontrada', 404);
    if (p.convertida_em) throw new ErroEntrada('Proposta convertida não pode ser editada', 409);
    const b = { ...p, ...req.body };
    await tx(db, async () => {
      (await db.prepare('UPDATE propostas SET titulo=?, validade=?, observacoes=? WHERE id=?').run(txt(b.titulo, { obrig: true, max: 160, nome: 'Título' }), data(b.validade), txt(b.observacoes, { max: 4000 }), p.id));
      if (req.body?.itens) await salvarItens(p.id, req.body.itens);
    });
    res.json({ ok: true });
  }));
  r.post('/propostas/:id/status', h(async (req, res) => {
    const p = (await db.prepare('SELECT * FROM propostas WHERE id=?').get(id(req.params.id))); if (!p) throw new ErroEntrada('Proposta não encontrada', 404);
    const st = opcao(req.body?.status, ['rascunho', 'enviada', 'perdida'], { nome: 'Status' }); // "ganha" só pela conversão
    if (p.convertida_em) throw new ErroEntrada('Proposta já convertida', 409);
    (await db.prepare('UPDATE propostas SET status=? WHERE id=?').run(st, p.id));
    if (st !== p.status && st !== 'rascunho') await registrar(db, req, st === 'enviada' ? 'proposta_enviada' : 'proposta_perdida', 'proposta', p.id, p.titulo);
    if (st === 'enviada') (await db.prepare(`UPDATE leads SET etapa='proposta', atualizado_em=datetime('now','localtime') WHERE id=? AND etapa IN ('novo','contato')`).run(p.lead_id));
    res.json({ ok: true });
  }));
  r.get('/propostas/:id/texto', h(async (req, res) => {
    const p = (await db.prepare('SELECT * FROM propostas WHERE id=?').get(id(req.params.id))); if (!p) throw new ErroEntrada('Proposta não encontrada', 404);
    const lead = (await db.prepare('SELECT * FROM leads WHERE id=?').get(p.lead_id));
    const texto = await textoProposta(db, p, lead, await itensDe(db, p.id));
    const tel = normalizarTelefone(lead.telefone);
    res.json({ texto, telefone: tel, link: tel ? `https://wa.me/${tel}?text=${encodeURIComponent(texto)}` : null });
  }));
  r.post('/propostas/:id/converter', h(async (req, res) => {
    const out = await converterProposta(db, id(req.params.id), req.body || {}, req.user.id || null);
    await registrar(db, req, 'proposta_ganha', 'proposta', req.params.id, (await db.prepare('SELECT titulo n FROM propostas WHERE id=?').get(req.params.id))?.n);
    res.status(201).json(out);
  }));
  r.delete('/propostas/:id', h(async (req, res) => { (await db.prepare('DELETE FROM propostas WHERE id=? AND convertida_em IS NULL').run(id(req.params.id))); res.json({ ok: true }); }));
  return r;
}
