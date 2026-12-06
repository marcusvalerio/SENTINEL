import express from 'express';
import { registrar } from '../seguranca.js';
import { tx } from '../db.js';
import { h, txt, data, opcao, id, idOpc, bool, numero, ErroEntrada } from '../valida.js';

export const COLUNAS_PADRAO = ['Briefing', 'Criação', 'Revisão', 'Aprovação do cliente', 'Entregue'];
const STATUS = ['planejamento', 'andamento', 'pausado', 'concluido'];

export async function criarProjeto(db, b, autor) {
  const pid = Number((await db.prepare('INSERT INTO projetos (nome, cliente_id, descricao, status, prazo, responsavel_id, setor_id) VALUES (?,?,?,?,?,?,?)').run(
    txt(b.nome, { obrig: true, max: 120, nome: 'Nome do projeto' }), idOpc(b.cliente_id, 'cliente'), txt(b.descricao, { max: 4000 }),
    opcao(b.status, STATUS, { padrao: 'andamento', nome: 'Status' }), data(b.prazo, { nome: 'Prazo' }), idOpc(b.responsavel_id ?? autor, 'responsável'), idOpc(b.setor_id, 'setor'))).lastInsertRowid);
  const cols = Array.isArray(b.colunas) && b.colunas.length ? b.colunas : COLUNAS_PADRAO;
  for (const [i, n] of cols.entries()) await db.prepare('INSERT INTO colunas (projeto_id, nome, ordem, concluida) VALUES (?,?,?,?)').run(pid, txt(n, { obrig: true, max: 40, nome: 'Coluna' }), i, i === cols.length - 1 ? 1 : 0);
  return pid;
}

export function rotasProjetos(db) {
  const r = express.Router();
  const projeto = async (pid) => { const p = (await db.prepare('SELECT * FROM projetos WHERE id=?').get(pid)); if (!p) throw new ErroEntrada('Projeto não encontrado', 404); return p; };
  const cartao = async (cid) => { const c = (await db.prepare('SELECT * FROM cartoes WHERE id=?').get(cid)); if (!c) throw new ErroEntrada('Cartão não encontrado', 404); return c; };
  const toque = async (cid) => (await db.prepare(`UPDATE cartoes SET atualizado_em=datetime('now','localtime') WHERE id=?`).run(cid));

  const LISTA = `SELECT p.*, c.nome cliente_nome, u.nome responsavel_nome, s.nome setor_nome,
      (SELECT COUNT(*) FROM cartoes k WHERE k.projeto_id=p.id) cartoes,
      (SELECT COUNT(*) FROM cartoes k JOIN colunas co ON co.id=k.coluna_id WHERE k.projeto_id=p.id AND co.concluida=1) entregues,
      (SELECT COUNT(*) FROM cartoes k JOIN colunas co ON co.id=k.coluna_id WHERE k.projeto_id=p.id AND co.concluida=0 AND k.prazo < date('now','localtime')) atrasados
    FROM projetos p LEFT JOIN clientes c ON c.id=p.cliente_id LEFT JOIN usuarios u ON u.id=p.responsavel_id LEFT JOIN setores s ON s.id=p.setor_id`;
  r.get('/projetos', h(async (req, res) => {
    const st = req.query.status;
    if (st && st !== 'todos') opcao(st, STATUS);
    res.json(await db.prepare(`${LISTA} WHERE ${st && st !== 'todos' ? 'p.status=?' : `p.status<>'concluido'`} ORDER BY CASE WHEN p.prazo IS NULL THEN 1 ELSE 0 END, p.prazo, p.nome`).all(...(st && st !== 'todos' ? [st] : [])));
  }));
  r.post('/projetos', h(async (req, res) => {
    const pid = await tx(db, async () => await criarProjeto(db, req.body || {}, req.user.id || null));
    await registrar(db, req, 'projeto_criado', 'projeto', pid, req.body.nome); res.status(201).json({ id: pid });
  }));
  r.put('/projetos/:id', h(async (req, res) => {
    const p = await projeto(id(req.params.id)); const b = { ...p, ...req.body };
    (await db.prepare('UPDATE projetos SET nome=?, cliente_id=?, descricao=?, status=?, prazo=?, responsavel_id=?, setor_id=? WHERE id=?').run(
      txt(b.nome, { obrig: true, max: 120, nome: 'Nome' }), idOpc(b.cliente_id), txt(b.descricao, { max: 4000 }), opcao(b.status, STATUS, { nome: 'Status' }),
      data(b.prazo), idOpc(b.responsavel_id), idOpc(b.setor_id), p.id));
    res.json({ ok: true });
  }));
  r.delete('/projetos/:id', h(async (req, res) => {
    if (req.user.papel !== 'admin') throw new ErroEntrada('Só admin exclui projetos', 403);
    const n = (await db.prepare('SELECT nome n FROM projetos WHERE id=?').get(id(req.params.id)))?.n;
    (await db.prepare('DELETE FROM projetos WHERE id=?').run(id(req.params.id))); if (n) await registrar(db, req, 'projeto_excluido', 'projeto', req.params.id, n); res.json({ ok: true });
  }));

  /** Quadro completo do projeto: colunas + cartões (com responsáveis e progresso do checklist). */
  r.get('/projetos/:id/quadro', h(async (req, res) => {
    const pid = id(req.params.id);
    const p = (await db.prepare(`${LISTA} WHERE p.id=?`).get(pid)); if (!p) throw new ErroEntrada('Projeto não encontrado', 404);
    p.colunas = (await db.prepare('SELECT * FROM colunas WHERE projeto_id=? ORDER BY ordem, id').all(pid));
    const cards = (await db.prepare(`SELECT k.*,
        (SELECT COUNT(*) FROM checklist x WHERE x.cartao_id=k.id) chk_total, (SELECT COUNT(*) FROM checklist x WHERE x.cartao_id=k.id AND x.feito=1) chk_feitos,
        (SELECT COUNT(*) FROM comentarios x WHERE x.cartao_id=k.id) comentarios
      FROM cartoes k WHERE k.projeto_id=? ORDER BY k.ordem, k.id`).all(pid));
    const resp = (await db.prepare('SELECT cr.cartao_id, u.id, u.nome FROM cartao_responsaveis cr JOIN usuarios u ON u.id=cr.usuario_id JOIN cartoes k ON k.id=cr.cartao_id WHERE k.projeto_id=?').all(pid));
    for (const c of cards) c.responsaveis = resp.filter((x) => x.cartao_id === c.id).map(({ id: i, nome }) => ({ id: i, nome }));
    for (const col of p.colunas) col.cartoes = cards.filter((c) => c.coluna_id === col.id);
    res.json(p);
  }));

  // ---------- Colunas ----------
  r.post('/projetos/:id/colunas', h(async (req, res) => {
    const p = await projeto(id(req.params.id));
    const ordem = (await db.prepare('SELECT COALESCE(MAX(ordem),-1)+1 o FROM colunas WHERE projeto_id=?').get(p.id)).o;
    res.status(201).json({ id: Number((await db.prepare('INSERT INTO colunas (projeto_id, nome, ordem) VALUES (?,?,?)').run(p.id, txt(req.body?.nome, { obrig: true, max: 40, nome: 'Nome da coluna' }), ordem)).lastInsertRowid) });
  }));
  r.put('/colunas/:id', h(async (req, res) => {
    const c = (await db.prepare('SELECT * FROM colunas WHERE id=?').get(id(req.params.id))); if (!c) throw new ErroEntrada('Coluna não encontrada', 404);
    (await db.prepare('UPDATE colunas SET nome=?, concluida=? WHERE id=?').run(txt(req.body?.nome ?? c.nome, { obrig: true, max: 40, nome: 'Nome' }), req.body?.concluida === undefined ? c.concluida : (bool(req.body.concluida) ? 1 : 0), c.id));
    res.json({ ok: true });
  }));
  /** Reordena colunas: { ids: [..] } */
  r.put('/projetos/:id/colunas/ordem', h(async (req, res) => {
    const pid = id(req.params.id); const ids = (req.body?.ids || []).map((x) => id(x));
    await tx(db, async () => { for (const [i, cid] of ids.entries()) await db.prepare('UPDATE colunas SET ordem=? WHERE id=? AND projeto_id=?').run(i, cid, pid); });
    res.json({ ok: true });
  }));
  r.delete('/colunas/:id', h(async (req, res) => {
    const c = (await db.prepare('SELECT * FROM colunas WHERE id=?').get(id(req.params.id))); if (!c) throw new ErroEntrada('Coluna não encontrada', 404);
    if ((await db.prepare('SELECT COUNT(*) n FROM cartoes WHERE coluna_id=?').get(c.id)).n) throw new ErroEntrada('Mova os cartões antes de excluir a coluna', 409);
    (await db.prepare('DELETE FROM colunas WHERE id=?').run(c.id)); res.json({ ok: true });
  }));

  // ---------- Cartões ----------
  const definirResp = async (cid, lista) => {
    if (!Array.isArray(lista)) return;
    (await db.prepare('DELETE FROM cartao_responsaveis WHERE cartao_id=?').run(cid));
    for (const u of lista) (await db.prepare('INSERT OR IGNORE INTO cartao_responsaveis (cartao_id, usuario_id) VALUES (?,?)').run(cid, id(u, 'responsável')));
  };
  const etiquetas = (v) => (Array.isArray(v) ? v : String(v || '').split(',')).map((s) => String(s).trim()).filter(Boolean).slice(0, 8).join(',') || null;
  r.post('/projetos/:id/cartoes', h(async (req, res) => {
    const p = await projeto(id(req.params.id)); const b = req.body || {};
    const col = b.coluna_id ? (await db.prepare('SELECT * FROM colunas WHERE id=? AND projeto_id=?').get(id(b.coluna_id), p.id))
      : (await db.prepare('SELECT * FROM colunas WHERE projeto_id=? ORDER BY ordem LIMIT 1').get(p.id));
    if (!col) throw new ErroEntrada('Coluna inválida');
    const ordem = (await db.prepare('SELECT COALESCE(MAX(ordem),0)+1 o FROM cartoes WHERE coluna_id=?').get(col.id)).o;
    const cid = await tx(db, async () => {
      const n = Number((await db.prepare('INSERT INTO cartoes (projeto_id, coluna_id, titulo, descricao, prazo, etiquetas, ordem, criado_por) VALUES (?,?,?,?,?,?,?,?)').run(
        p.id, col.id, txt(b.titulo, { obrig: true, max: 200, nome: 'Título' }), txt(b.descricao, { max: 8000 }), data(b.prazo, { nome: 'Prazo' }), etiquetas(b.etiquetas), ordem, req.user.id || null)).lastInsertRowid);
      await definirResp(n, b.responsaveis); return n;
    });
    await registrar(db, req, 'cartao_criado', 'cartao', cid, `${b.titulo} · ${p.nome}`);
    res.status(201).json({ id: cid });
  }));
  r.get('/cartoes/:id', h(async (req, res) => {
    const c = (await db.prepare('SELECT k.*, p.nome projeto_nome, co.nome coluna_nome FROM cartoes k JOIN projetos p ON p.id=k.projeto_id JOIN colunas co ON co.id=k.coluna_id WHERE k.id=?').get(id(req.params.id)));
    if (!c) throw new ErroEntrada('Cartão não encontrado', 404);
    c.responsaveis = (await db.prepare('SELECT u.id, u.nome FROM cartao_responsaveis cr JOIN usuarios u ON u.id=cr.usuario_id WHERE cr.cartao_id=?').all(c.id));
    c.checklist = (await db.prepare('SELECT * FROM checklist WHERE cartao_id=? ORDER BY ordem, id').all(c.id));
    c.comentarios = (await db.prepare('SELECT x.*, u.nome autor FROM comentarios x LEFT JOIN usuarios u ON u.id=x.usuario_id WHERE x.cartao_id=? ORDER BY x.id').all(c.id));
    res.json(c);
  }));
  r.put('/cartoes/:id', h(async (req, res) => {
    const c = await cartao(id(req.params.id)); const b = { ...c, ...req.body };
    await tx(db, async () => {
      (await db.prepare(`UPDATE cartoes SET titulo=?, descricao=?, prazo=?, etiquetas=? WHERE id=?`).run(
        txt(b.titulo, { obrig: true, max: 200, nome: 'Título' }), txt(b.descricao, { max: 8000 }), data(b.prazo), etiquetas(b.etiquetas), c.id));
      await definirResp(c.id, req.body?.responsaveis); await toque(c.id);
    });
    res.json({ ok: true });
  }));
  /** Move: { coluna_id, posicao } (posição 0-based na coluna de destino). */
  r.post('/cartoes/:id/mover', h(async (req, res) => {
    const c = await cartao(id(req.params.id));
    const col = (await db.prepare('SELECT * FROM colunas WHERE id=? AND projeto_id=?').get(id(req.body?.coluna_id, 'coluna'), c.projeto_id));
    if (!col) throw new ErroEntrada('Coluna de outro projeto');
    const pos = Math.max(0, Math.floor(numero(req.body?.posicao, { min: 0, max: 1e6 }) ?? 1e6));
    await tx(db, async () => {
      const irmaos = (await db.prepare('SELECT id FROM cartoes WHERE coluna_id=? AND id<>? ORDER BY ordem, id').all(col.id, c.id)).map((x) => x.id);
      irmaos.splice(Math.min(pos, irmaos.length), 0, c.id);
      for (const [i, cid] of irmaos.entries()) await db.prepare('UPDATE cartoes SET ordem=?, coluna_id=? WHERE id=?').run(i + 1, col.id, cid);
      await toque(c.id);
    });
    if (col.id !== c.coluna_id) {
      const ultima = (await db.prepare('SELECT id FROM colunas WHERE projeto_id=? ORDER BY ordem DESC LIMIT 1').get(c.projeto_id))?.id === col.id;
      await registrar(db, req, ultima ? 'cartao_concluido' : 'cartao_movido', 'cartao', c.id, `${c.titulo} → ${col.nome}`);
    }
    res.json({ ok: true, coluna: col.nome });
  }));
  r.delete('/cartoes/:id', h(async (req, res) => { (await db.prepare('DELETE FROM cartoes WHERE id=?').run((await cartao(id(req.params.id))).id)); res.json({ ok: true }); }));

  // checklist
  r.post('/cartoes/:id/checklist', h(async (req, res) => {
    const c = await cartao(id(req.params.id));
    const o = (await db.prepare('SELECT COALESCE(MAX(ordem),0)+1 o FROM checklist WHERE cartao_id=?').get(c.id)).o;
    res.status(201).json({ id: Number((await db.prepare('INSERT INTO checklist (cartao_id, texto, ordem) VALUES (?,?,?)').run(c.id, txt(req.body?.texto, { obrig: true, max: 300, nome: 'Item' }), o)).lastInsertRowid) });
  }));
  r.put('/checklist/:id', h(async (req, res) => {
    const it = (await db.prepare('SELECT * FROM checklist WHERE id=?').get(id(req.params.id))); if (!it) throw new ErroEntrada('Item não encontrado', 404);
    (await db.prepare('UPDATE checklist SET texto=?, feito=? WHERE id=?').run(txt(req.body?.texto ?? it.texto, { obrig: true, max: 300 }), req.body?.feito === undefined ? it.feito : (bool(req.body.feito) ? 1 : 0), it.id));
    res.json({ ok: true });
  }));
  r.delete('/checklist/:id', h(async (req, res) => { (await db.prepare('DELETE FROM checklist WHERE id=?').run(id(req.params.id))); res.json({ ok: true }); }));

  // comentários
  r.post('/cartoes/:id/comentarios', h(async (req, res) => {
    const c = await cartao(id(req.params.id));
    const n = (await db.prepare('INSERT INTO comentarios (cartao_id, usuario_id, texto) VALUES (?,?,?)').run(c.id, req.user.id || null, txt(req.body?.texto, { obrig: true, max: 4000, nome: 'Comentário' }))).lastInsertRowid;
    await toque(c.id); res.status(201).json({ id: Number(n) });
  }));
  r.delete('/comentarios/:id', h(async (req, res) => {
    const x = (await db.prepare('SELECT * FROM comentarios WHERE id=?').get(id(req.params.id))); if (!x) throw new ErroEntrada('Comentário não encontrado', 404);
    if (x.usuario_id !== req.user.id && req.user.papel !== 'admin') throw new ErroEntrada('Só o autor pode excluir', 403);
    (await db.prepare('DELETE FROM comentarios WHERE id=?').run(x.id)); res.json({ ok: true });
  }));

  /** Minhas tarefas: cartões em que sou responsável, fora das colunas de entrega. */
  r.get('/minhas-tarefas', h(async (req, res) => {
    const uid = req.query.usuario ? id(req.query.usuario) : req.user.id;
    res.json(await db.prepare(`SELECT k.id, k.titulo, k.prazo, k.etiquetas, k.projeto_id, p.nome projeto_nome, c.nome cliente_nome, co.nome coluna_nome, co.concluida,
        (SELECT COUNT(*) FROM checklist x WHERE x.cartao_id=k.id) chk_total, (SELECT COUNT(*) FROM checklist x WHERE x.cartao_id=k.id AND x.feito=1) chk_feitos
      FROM cartoes k JOIN cartao_responsaveis cr ON cr.cartao_id=k.id JOIN projetos p ON p.id=k.projeto_id JOIN colunas co ON co.id=k.coluna_id
      LEFT JOIN clientes c ON c.id=p.cliente_id
      WHERE cr.usuario_id=? AND (co.concluida=0 OR ?=1) AND p.status<>'concluido'
      ORDER BY co.concluida, CASE WHEN k.prazo IS NULL THEN 1 ELSE 0 END, k.prazo, k.id`).all(uid, req.query.todas ? 1 : 0));
  }));
  return r;
}
