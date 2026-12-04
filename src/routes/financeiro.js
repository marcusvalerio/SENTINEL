import express from 'express';
import { registrar } from '../seguranca.js';
import { exigir } from '../auth.js';
import { setConfig } from '../db.js';
import { hoje } from '../util.js';
import { CATEGORIAS, gerarRecorrencias, fluxoCaixa, resultadoMes } from '../financeiro.js';
import { h, txt, numero, data, opcao, id, idOpc, bool, mes, ErroEntrada } from '../valida.js';

const TIPOS_FORN = ['fornecedor', 'freela', 'ferramenta', 'governo'];

export function rotasFinanceiro(db) {
  const r = express.Router();
  r.use(['/fornecedores', '/contas-pagar', '/financeiro'], exigir('financeiro'));

  // ---------- Fornecedores ----------
  r.get('/fornecedores', (req, res) => res.json(db.prepare(`SELECT f.*,
    (SELECT COALESCE(SUM(valor),0) FROM contas_pagar c WHERE c.fornecedor_id=f.id AND c.status='paga' AND c.pago_em >= date('now','-12 months')) pago_12m,
    (SELECT COUNT(*) FROM contas_pagar c WHERE c.fornecedor_id=f.id AND c.status='pendente') pendentes
    FROM fornecedores f ORDER BY f.nome`).all()));
  const salvarForn = (b, fid) => {
    const v = [txt(b.nome, { obrig: true, max: 120, nome: 'Nome' }), opcao(b.tipo, TIPOS_FORN, { padrao: 'fornecedor', nome: 'Tipo' }),
      txt(b.documento, { max: 30 }), txt(b.contato, { max: 80 }), txt(b.telefone, { max: 30 }), txt(b.email, { max: 160 }), txt(b.pix, { max: 160 }), txt(b.observacoes, { max: 2000 })];
    if (fid) { db.prepare('UPDATE fornecedores SET nome=?, tipo=?, documento=?, contato=?, telefone=?, email=?, pix=?, observacoes=? WHERE id=?').run(...v, fid); return fid; }
    return Number(db.prepare('INSERT INTO fornecedores (nome, tipo, documento, contato, telefone, email, pix, observacoes) VALUES (?,?,?,?,?,?,?,?)').run(...v).lastInsertRowid);
  };
  r.post('/fornecedores', h((req, res) => res.status(201).json({ id: salvarForn(req.body || {}) })));
  r.put('/fornecedores/:id', h((req, res) => res.json({ id: salvarForn(req.body || {}, id(req.params.id)) })));
  r.delete('/fornecedores/:id', h((req, res) => { db.prepare('DELETE FROM fornecedores WHERE id=?').run(id(req.params.id)); res.json({ ok: true }); }));

  // ---------- Contas a pagar ----------
  r.get('/contas-pagar', h((req, res) => {
    gerarRecorrencias(db);
    const st = req.query.status || 'pendente'; const h0 = hoje();
    const cond = { pendente: `c.status='pendente'`, vencida: `c.status='pendente' AND c.vencimento < '${h0}'`, paga: `c.status='paga'`, cancelada: `c.status='cancelada'`, todas: '1=1' }[st];
    if (!cond) throw new ErroEntrada('Filtro inválido');
    const m = req.query.mes ? mes(req.query.mes) : null;
    res.json(db.prepare(`SELECT c.*, f.nome fornecedor_nome FROM contas_pagar c LEFT JOIN fornecedores f ON f.id=c.fornecedor_id
      WHERE ${cond} ${m ? `AND substr(COALESCE(${st === 'paga' ? 'c.pago_em' : 'c.vencimento'}, c.vencimento),1,7)=?` : ''}
      ORDER BY ${st === 'paga' ? 'c.pago_em DESC' : 'c.vencimento'} LIMIT 500`).all(...(m ? [m] : [])));
  }));
  r.get('/contas-pagar/categorias', (req, res) => res.json(CATEGORIAS));
  const camposConta = (b) => [txt(b.descricao, { obrig: true, max: 160, nome: 'Descrição' }), idOpc(b.fornecedor_id, 'fornecedor'),
    opcao(b.categoria, Object.keys(CATEGORIAS), { padrao: 'outros', nome: 'Categoria' }), numero(b.valor, { obrig: true, min: 0.01, max: 1e9, nome: 'Valor' }),
    data(b.vencimento, { obrig: true, nome: 'Vencimento' }), txt(b.observacoes, { max: 2000 })];
  r.post('/contas-pagar', h((req, res) => {
    const b = req.body || {};
    const v = camposConta(b); const rec = bool(b.recorrente) ? 1 : 0;
    const cid = Number(db.prepare('INSERT INTO contas_pagar (descricao, fornecedor_id, categoria, valor, vencimento, observacoes, recorrente) VALUES (?,?,?,?,?,?,?)').run(...v, rec).lastInsertRowid);
    if (rec) db.prepare('UPDATE contas_pagar SET serie_id=id WHERE id=?').run(cid);
    if (bool(b.paga)) db.prepare(`UPDATE contas_pagar SET status='paga', pago_em=? WHERE id=?`).run(data(b.pago_em) || v[4], cid);
    gerarRecorrencias(db);
    res.status(201).json({ id: cid });
  }));
  r.put('/contas-pagar/:id', h((req, res) => {
    const cid = id(req.params.id);
    db.prepare('UPDATE contas_pagar SET descricao=?, fornecedor_id=?, categoria=?, valor=?, vencimento=?, observacoes=? WHERE id=?').run(...camposConta(req.body || {}), cid);
    res.json({ ok: true });
  }));
  r.post('/contas-pagar/:id/pagar', h((req, res) => {
    db.prepare(`UPDATE contas_pagar SET status='paga', pago_em=? WHERE id=?`).run(data(req.body?.pago_em) || hoje(), id(req.params.id));
    registrar(db, req, 'conta_paga', 'conta', req.params.id, db.prepare('SELECT descricao n FROM contas_pagar WHERE id=?').get(req.params.id)?.n); res.json({ ok: true });
  }));
  r.post('/contas-pagar/:id/reabrir', h((req, res) => { db.prepare(`UPDATE contas_pagar SET status='pendente', pago_em=NULL WHERE id=?`).run(id(req.params.id)); res.json({ ok: true }); }));
  r.post('/contas-pagar/:id/cancelar', h((req, res) => { db.prepare(`UPDATE contas_pagar SET status='cancelada' WHERE id=?`).run(id(req.params.id)); res.json({ ok: true }); }));
  /** Encerra a recorrência: remove instâncias futuras em aberto e para de gerar. */
  r.post('/contas-pagar/:id/parar-recorrencia', h((req, res) => {
    const c = db.prepare('SELECT * FROM contas_pagar WHERE id=?').get(id(req.params.id));
    if (!c?.serie_id) throw new ErroEntrada('Conta não é recorrente');
    db.prepare(`DELETE FROM contas_pagar WHERE serie_id=? AND status='pendente' AND vencimento > ?`).run(c.serie_id, c.vencimento);
    db.prepare('UPDATE contas_pagar SET recorrente=0 WHERE serie_id=?').run(c.serie_id);
    res.json({ ok: true });
  }));
  r.delete('/contas-pagar/:id', h((req, res) => { db.prepare('DELETE FROM contas_pagar WHERE id=?').run(id(req.params.id)); res.json({ ok: true }); }));

  // ---------- Relatórios ----------
  r.get('/financeiro/fluxo', h((req, res) => res.json(fluxoCaixa(db, {
    passados: numero(req.query.passados, { min: 1, max: 24 }) ?? 6, futuros: numero(req.query.futuros, { min: 0, max: 12 }) ?? 3,
  }))));
  r.get('/financeiro/resultado', h((req, res) => {
    const m = req.query.mes ? mes(req.query.mes) : hoje().slice(0, 7);
    res.json(resultadoMes(db, m));
  }));
  r.put('/financeiro/caixa-inicial', h((req, res) => { setConfig(db, 'caixa_inicial', numero(req.body?.valor, { obrig: true, min: -1e10, max: 1e10, nome: 'Saldo' })); res.json({ ok: true }); }));
  return r;
}
