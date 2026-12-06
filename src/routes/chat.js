import express from 'express';
import { exigir } from '../auth.js';
import { tx } from '../db.js';
import { h, txt, id, numero, bool, ErroEntrada } from '../valida.js';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Apelido de menção: primeiro nome sem acento (ex.: "@lívia" e "@livia" funcionam). */
export const apelido = (nome) => norm(String(nome).trim().split(/\s+/)[0]).replace(/[^a-z0-9]/g, '');

/** Hub de Server-Sent Events: usuário → conexões abertas. */
export class Hub {
  constructor() { this.conexoes = new Map(); }
  entrar(uid, res) { if (!this.conexoes.has(uid)) this.conexoes.set(uid, new Set()); this.conexoes.get(uid).add(res); }
  sair(uid, res) { const s = this.conexoes.get(uid); s?.delete(res); if (s && !s.size) this.conexoes.delete(uid); }
  online() { return [...this.conexoes.keys()]; }
  enviar(uids, evento, dados) {
    const msg = `event: ${evento}\ndata: ${JSON.stringify(dados)}\n\n`;
    for (const u of new Set(uids)) for (const res of this.conexoes.get(u) || []) res.write(msg);
  }
}

/** Funções de acesso a canais (exportadas para testes). */
export function criarChat(db) {
  const membros = async (canal) => {
    if (canal.tipo === 'setor') return (await db.prepare(`SELECT u.id FROM usuarios u WHERE u.ativo=1 AND (u.papel='admin' OR u.id IN (SELECT usuario_id FROM usuario_setores WHERE setor_id=?))`).all(canal.setor_id)).map((x) => x.id);
    if (canal.tipo === 'grupo' && canal.todos) return (await db.prepare('SELECT id FROM usuarios WHERE ativo=1').all()).map((x) => x.id);
    return (await db.prepare('SELECT cm.usuario_id id FROM canal_membros cm JOIN usuarios u ON u.id=cm.usuario_id WHERE canal_id=? AND u.ativo=1').all(canal.id)).map((x) => x.id);
  };
  const podeVer = async (canal, uid) => (await membros(canal)).includes(uid);
  const canalDe = async (cid, uid) => {
    const c = (await db.prepare('SELECT * FROM canais WHERE id=?').get(cid));
    if (!c || !await podeVer(c, uid)) throw new ErroEntrada('Canal não encontrado', 404);
    return c;
  };
  /** Canais visíveis ao usuário, com não lidas e menções. */
  const canaisDo = async (uid) => {
    const todos = (await db.prepare(`SELECT c.*, s.nome setor_nome FROM canais c LEFT JOIN setores s ON s.id=c.setor_id ORDER BY c.tipo, c.nome`).all());
    const visiveis = []; for (const c of todos) if (await podeVer(c, uid)) visiveis.push(c);
    const leit = db.prepare('SELECT ultima_lida FROM chat_leituras WHERE canal_id=? AND usuario_id=?');
    const cont = db.prepare(`SELECT COUNT(*) n, SUM(CASE WHEN mencoes LIKE ? THEN 1 ELSE 0 END) m FROM chat_mensagens WHERE canal_id=? AND id>? AND COALESCE(usuario_id,0)<>?`);
    const ult = db.prepare('SELECT m.id, m.texto, m.criado_em, u.nome autor FROM chat_mensagens m LEFT JOIN usuarios u ON u.id=m.usuario_id WHERE canal_id=? ORDER BY m.id DESC LIMIT 1');
    return Promise.all(visiveis.map(async (c) => {
      const lida = (await leit.get(c.id, uid))?.ultima_lida || 0;
      const k = await cont.get(`%,${uid},%`, c.id, lida, uid);
      const out = { id: c.id, tipo: c.tipo, nome: c.nome, descricao: c.descricao, setor_nome: c.setor_nome, nao_lidas: k.n, mencoes: k.m || 0, ultima: await ult.get(c.id) || null };
      if (c.tipo === 'dm') {
        const outro = (await db.prepare('SELECT u.id, u.nome, u.cargo FROM canal_membros cm JOIN usuarios u ON u.id=cm.usuario_id WHERE cm.canal_id=? AND u.id<>?').get(c.id, uid));
        out.nome = outro?.nome || 'Conversa'; out.outro = outro || null;
      }
      return out;
    }));
  };
  const marcarLida = async (cid, uid, ate) => (await db.prepare(`INSERT INTO chat_leituras (canal_id, usuario_id, ultima_lida) VALUES (?,?,?)
    ON CONFLICT(canal_id, usuario_id) DO UPDATE SET ultima_lida=GREATEST(chat_leituras.ultima_lida, excluded.ultima_lida)`).run(cid, uid, ate));
  const mencoesEm = async (texto) => {
    const nomes = new Set([...String(texto).matchAll(/(^|[^\w@])@([\p{L}\d_]{2,30})/gu)].map((m) => norm(m[2])));
    if (!nomes.size) return [];
    const todos = nomes.has('todos') || nomes.has('canal');
    return (await db.prepare('SELECT id, nome FROM usuarios WHERE ativo=1').all()).filter((u) => todos || nomes.has(apelido(u.nome))).map((u) => u.id);
  };
  const enviar = async (cid, uid, texto) => {
    const c = await canalDe(cid, uid);
    const t = txt(texto, { obrig: true, max: 4000, nome: 'Mensagem' });
    const quem = await membros(c);
    const menc = (await mencoesEm(t)).filter((u) => quem.includes(u));
    const mid = Number((await db.prepare('INSERT INTO chat_mensagens (canal_id, usuario_id, texto, mencoes) VALUES (?,?,?,?)').run(c.id, uid, t, menc.length ? `,${menc.join(',')},` : null)).lastInsertRowid);
    await marcarLida(c.id, uid, mid);
    const msg = (await db.prepare('SELECT m.*, u.nome autor FROM chat_mensagens m LEFT JOIN usuarios u ON u.id=m.usuario_id WHERE m.id=?').get(mid));
    return { canal: c, msg, destinatarios: quem };
  };
  const abrirDm = async (uid, outro) => {
    if (uid === outro) throw new ErroEntrada('Escolha outra pessoa');
    if (!(await db.prepare('SELECT 1 FROM usuarios WHERE id=? AND ativo=1').get(outro))) throw new ErroEntrada('Pessoa não encontrada', 404);
    const chave = [uid, outro].sort((a, b) => a - b).join(':');
    const ja = (await db.prepare('SELECT id FROM canais WHERE dm_chave=?').get(chave));
    if (ja) return ja.id;
    return await tx(db, async () => {
      const cid = Number((await db.prepare(`INSERT INTO canais (tipo, dm_chave, criado_por) VALUES ('dm', ?, ?)`).run(chave, uid)).lastInsertRowid);
      for (const u of [uid, outro]) (await db.prepare('INSERT INTO canal_membros (canal_id, usuario_id) VALUES (?,?)').run(cid, u));
      return cid;
    });
  };
  return { membros, podeVer, canalDe, canaisDo, marcarLida, enviar, abrirDm, mencoesEm };
}

export function rotasChat(db, hub = new Hub()) {
  const r = express.Router();
  const chat = criarChat(db);
  const real = (req) => { if (!req.user.id) throw new ErroEntrada('Chat indisponível para integração', 403); return req.user.id; };

  /** Tempo real: SSE. Eventos: mensagem, lida, pronto. */
  r.get('/chat/stream', (req, res) => {
    if (!req.user.id) return res.status(403).end();
    res.set({ 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    res.write('retry: 3000\n\n');
    hub.entrar(req.user.id, res);
    res.write(`event: pronto\ndata: ${JSON.stringify({ online: hub.online() })}\n\n`);
    hub.enviar(hub.online().filter((u) => u !== req.user.id), 'presenca', { online: hub.online() });
    const pulso = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => { clearInterval(pulso); hub.sair(req.user.id, res); hub.enviar(hub.online(), 'presenca', { online: hub.online() }); });
  });

  /** Alternativa ao SSE em serverless: mensagens novas (id > desde) dos canais que a pessoa vê. desde=0 só devolve o último id. */
  r.get('/chat/novas', h(async (req, res) => {
    const uid = real(req);
    const desde = Math.max(0, Math.floor(numero(req.query.desde, { min: 0, max: 2147483647 }) ?? 0));
    const ultimo = (await db.prepare('SELECT COALESCE(MAX(id),0) m FROM chat_mensagens').get()).m;
    if (!desde) return res.json({ ultimo, itens: [] });
    const l = await db.prepare('SELECT m.*, u.nome autor FROM chat_mensagens m LEFT JOIN usuarios u ON u.id=m.usuario_id WHERE m.id>? ORDER BY m.id LIMIT 200').all(desde);
    const vis = new Map(); const itens = [];
    for (const m of l) {
      if (!vis.has(m.canal_id)) { const c = await db.prepare('SELECT * FROM canais WHERE id=?').get(m.canal_id); vis.set(m.canal_id, !!c && await chat.podeVer(c, uid)); }
      if (vis.get(m.canal_id)) itens.push({ canal_id: m.canal_id, msg: m });
    }
    res.json({ ultimo: l.length ? l.at(-1).id : ultimo, itens });
  }));
  r.get('/chat/canais', h(async (req, res) => res.json(await chat.canaisDo(real(req)))));
  r.get('/chat/nao-lidas', h(async (req, res) => {
    const l = await chat.canaisDo(real(req));
    res.json({ total: l.reduce((s, c) => s + c.nao_lidas, 0), mencoes: l.reduce((s, c) => s + c.mencoes, 0) });
  }));
  /** Histórico paginado: ?antes=<id>&limite=40 (mais recentes primeiro na consulta, devolvidos em ordem cronológica). */
  r.get('/chat/canais/:id/mensagens', h(async (req, res) => {
    const uid = real(req); const c = await chat.canalDe(id(req.params.id), uid);
    const lim = numero(req.query.limite, { min: 1, max: 100 }) ?? 40;
    const antes = req.query.antes ? id(req.query.antes) : 2147483647;
    const l = (await db.prepare(`SELECT m.*, u.nome autor FROM chat_mensagens m LEFT JOIN usuarios u ON u.id=m.usuario_id WHERE canal_id=? AND m.id<? ORDER BY m.id DESC LIMIT ?`).all(c.id, antes, lim + 1));
    const mais = l.length > lim;
    const ultimaLida = (await db.prepare('SELECT ultima_lida FROM chat_leituras WHERE canal_id=? AND usuario_id=?').get(c.id, uid))?.ultima_lida || 0;
    res.json({ mensagens: l.slice(0, lim).reverse(), mais, ultima_lida: ultimaLida, membros: (await chat.membros(c)).length });
  }));
  r.post('/chat/canais/:id/mensagens', h(async (req, res) => {
    const { canal, msg, destinatarios } = await chat.enviar(id(req.params.id), real(req), req.body?.texto);
    hub.enviar(destinatarios, 'mensagem', { canal_id: canal.id, msg });
    res.status(201).json(msg);
  }));
  r.post('/chat/canais/:id/lida', h(async (req, res) => {
    const uid = real(req); const c = await chat.canalDe(id(req.params.id), uid);
    const ate = req.body?.ate ? id(req.body.ate) : ((await db.prepare('SELECT MAX(id) m FROM chat_mensagens WHERE canal_id=?').get(c.id)).m || 0);
    await chat.marcarLida(c.id, uid, ate);
    hub.enviar([uid], 'lida', { canal_id: c.id });
    res.json({ ok: true });
  }));
  r.post('/chat/dm', h(async (req, res) => res.json({ id: await chat.abrirDm(real(req), id(req.body?.usuario_id, 'pessoa')) })));

  // canais criados pelo admin
  r.post('/chat/canais', exigir('admin'), h(async (req, res) => {
    const b = req.body || {};
    const nome = String(txt(b.nome, { obrig: true, max: 40, nome: 'Nome do canal' })).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!nome) throw new ErroEntrada('Nome do canal inválido');
    const cid = await tx(db, async () => {
      const n = Number((await db.prepare(`INSERT INTO canais (tipo, nome, descricao, todos, criado_por) VALUES ('grupo',?,?,?,?)`).run(nome, txt(b.descricao, { max: 200 }), bool(b.todos) ? 1 : 0, req.user.id || null)).lastInsertRowid);
      if (!bool(b.todos)) for (const u of new Set([...(b.membros || []), req.user.id].filter(Boolean))) (await db.prepare('INSERT OR IGNORE INTO canal_membros (canal_id, usuario_id) VALUES (?,?)').run(n, id(u, 'membro')));
      return n;
    });
    res.status(201).json({ id: cid });
  }));
  r.delete('/chat/canais/:id', exigir('admin'), h(async (req, res) => {
    const c = (await db.prepare('SELECT * FROM canais WHERE id=?').get(id(req.params.id)));
    if (!c || c.tipo !== 'grupo') throw new ErroEntrada('Só canais criados podem ser excluídos', 400);
    (await db.prepare('DELETE FROM canais WHERE id=?').run(c.id)); res.json({ ok: true });
  }));
  r.hub = hub; r.chat = chat;
  return r;
}
