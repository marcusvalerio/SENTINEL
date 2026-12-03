import express from 'express';
import { hashSenha, conferirSenha, criarSessao, encerrarSessao, gravarCookie, carregarUsuario, exigir, PAPEIS, limiteLogin, zerarLimite, autenticar, sessaoDe } from '../auth.js';
import { tx } from '../db.js';
import { h, txt, email, opcao, id, slug, ErroEntrada } from '../valida.js';

export const SETORES_PADRAO = ['Marketing', 'Design', 'Social', 'Comercial', 'Financeiro', 'Administrativo'];

export function criarSetor(db, nome) {
  const s = slug(nome); if (!s) throw new ErroEntrada('Nome do setor inválido');
  const ja = db.prepare('SELECT id FROM setores WHERE slug=?').get(s);
  if (ja) return ja.id;
  const sid = Number(db.prepare('INSERT INTO setores (nome, slug) VALUES (?,?)').run(nome.trim(), s).lastInsertRowid);
  db.prepare(`INSERT INTO canais (tipo, nome, setor_id) VALUES ('setor', ?, ?)`).run(s, sid); // #canal do setor
  return sid;
}
const validarSenha = (s) => { if (String(s || '').length < 8) throw new ErroEntrada('A senha precisa ter pelo menos 8 caracteres'); return String(s); };

export function criarUsuario(db, b) {
  const nome = txt(b.nome, { obrig: true, max: 80, nome: 'Nome' });
  const em = email(b.email);
  const papel = opcao(b.papel, PAPEIS, { padrao: 'membro', nome: 'Papel' });
  const uid = Number(db.prepare('INSERT INTO usuarios (nome, email, senha_hash, papel, cargo) VALUES (?,?,?,?,?)')
    .run(nome, em, hashSenha(validarSenha(b.senha)), papel, txt(b.cargo, { max: 80 })).lastInsertRowid);
  definirSetores(db, uid, b.setores);
  return uid;
}
function definirSetores(db, uid, setores) {
  if (!Array.isArray(setores)) return;
  db.prepare('DELETE FROM usuario_setores WHERE usuario_id=?').run(uid);
  const ins = db.prepare('INSERT OR IGNORE INTO usuario_setores (usuario_id, setor_id) VALUES (?,?)');
  for (const s of setores) ins.run(uid, id(s, 'setor'));
}

/** Rotas públicas de acesso: estado, configuração inicial, login, logout. */
export function rotasAcesso(db) {
  const r = express.Router();
  const temUsuarios = () => db.prepare('SELECT COUNT(*) n FROM usuarios').get().n > 0;

  r.get('/estado', (req, res) => res.json({ configurado: temUsuarios() }));
  /** Sessão atual sem 401 (o front usa no boot para não gerar erro no console). */
  r.get('/sessao', (req, res) => {
    const tok = String(req.headers.cookie || '').match(/piata_sessao=([^;]+)/);
    res.json({ usuario: tok ? sessaoDe(db, decodeURIComponent(tok[1])) : null, configurado: temUsuarios() });
  });

  /** Primeiro acesso: cria o admin + setores padrão. Só funciona com o banco sem usuários. */
  r.post('/setup', h((req, res) => {
    if (temUsuarios()) throw new ErroEntrada('A configuração inicial já foi feita', 409);
    const b = req.body || {};
    const uid = tx(db, () => {
      for (const s of SETORES_PADRAO) criarSetor(db, s);
      if (b.agencia_nome) db.prepare(`UPDATE config SET valor=? WHERE chave='agencia_nome'`).run(txt(b.agencia_nome, { max: 60 }));
      const u = criarUsuario(db, { ...b, papel: 'admin', setores: [] });
      db.prepare(`INSERT INTO canais (tipo, nome, todos, criado_por) VALUES ('grupo','geral',1,?)`).run(u);
      return u;
    });
    gravarCookie(req, res, criarSessao(db, uid));
    res.status(201).json(carregarUsuario(db, uid));
  }));

  r.post('/login', h((req, res) => {
    const em = String(req.body?.email || '').trim().toLowerCase();
    const chave = (req.ip || '') + '|' + em;
    if (!limiteLogin(chave)) throw new ErroEntrada('Muitas tentativas. Aguarde alguns minutos.', 429);
    const u = db.prepare('SELECT * FROM usuarios WHERE email=? AND ativo=1').get(em);
    if (!u || !conferirSenha(req.body?.senha || '', u.senha_hash)) throw new ErroEntrada('E-mail ou senha incorretos', 401);
    zerarLimite(chave);
    gravarCookie(req, res, criarSessao(db, u.id));
    res.json(carregarUsuario(db, u.id));
  }));

  r.post('/logout', (req, res) => {
    const m = String(req.headers.cookie || '').match(/piata_sessao=([^;]+)/);
    encerrarSessao(db, m && decodeURIComponent(m[1]));
    gravarCookie(req, res, null); res.json({ ok: true });
  });
  return r;
}

/** Rotas autenticadas: eu, usuários, setores. */
export function rotasEquipe(db) {
  const r = express.Router();
  r.get('/eu', (req, res) => res.json(req.user));
  r.put('/eu', h((req, res) => {
    if (req.user.integracao) throw new ErroEntrada('Indisponível para integração');
    const b = req.body || {};
    db.prepare('UPDATE usuarios SET nome=?, cargo=? WHERE id=?').run(txt(b.nome, { obrig: true, max: 80, nome: 'Nome' }), txt(b.cargo, { max: 80 }), req.user.id);
    if (b.nova_senha) {
      const u = db.prepare('SELECT senha_hash FROM usuarios WHERE id=?').get(req.user.id);
      if (!conferirSenha(b.senha_atual || '', u.senha_hash)) throw new ErroEntrada('Senha atual incorreta');
      db.prepare('UPDATE usuarios SET senha_hash=? WHERE id=?').run(hashSenha(validarSenha(b.nova_senha)), req.user.id);
      db.prepare('DELETE FROM sessoes WHERE usuario_id=? AND token_hash<>?').run(req.user.id, ''); // derruba outras sessões
      gravarCookie(req, res, criarSessao(db, req.user.id));
    }
    res.json(carregarUsuario(db, req.user.id));
  }));

  /** Lista leve da equipe (todos veem: responsáveis, menções, DMs). */
  r.get('/equipe', (req, res) => {
    const us = db.prepare('SELECT id, nome, cargo, papel, ativo FROM usuarios WHERE ativo=1 ORDER BY nome').all();
    const st = db.prepare('SELECT us.usuario_id, s.id, s.nome, s.slug FROM usuario_setores us JOIN setores s ON s.id=us.setor_id').all();
    for (const u of us) u.setores = st.filter((s) => s.usuario_id === u.id).map(({ id: i, nome, slug: sl }) => ({ id: i, nome, slug: sl }));
    res.json(us);
  });
  r.get('/setores', (req, res) => res.json(db.prepare(`SELECT s.*, (SELECT COUNT(*) FROM usuario_setores us JOIN usuarios u ON u.id=us.usuario_id WHERE us.setor_id=s.id AND u.ativo=1) membros FROM setores s ORDER BY nome`).all()));
  /** Nomes de clientes (para projetos) — sem valores, visível a todos. */
  r.get('/clientes-nomes', (req, res) => res.json(db.prepare('SELECT id, nome FROM clientes WHERE ativo=1 ORDER BY nome').all()));

  // ----- Administração (somente admin) -----
  const adm = exigir('admin');
  r.get('/usuarios', adm, (req, res) => {
    const us = db.prepare('SELECT id FROM usuarios ORDER BY ativo DESC, nome').all();
    res.json(us.map((u) => carregarUsuario(db, u.id)));
  });
  r.post('/usuarios', adm, h((req, res) => res.status(201).json(carregarUsuario(db, tx(db, () => criarUsuario(db, req.body || {}))))));
  r.put('/usuarios/:id', adm, h((req, res) => {
    const uid = id(req.params.id); const b = req.body || {};
    const atual = db.prepare('SELECT * FROM usuarios WHERE id=?').get(uid);
    if (!atual) throw new ErroEntrada('Usuário não encontrado', 404);
    const papel = opcao(b.papel ?? atual.papel, PAPEIS, { nome: 'Papel' });
    const ativo = b.ativo === undefined ? atual.ativo : (b.ativo ? 1 : 0);
    // nunca deixar o estúdio sem nenhum admin ativo
    if (atual.papel === 'admin' && (papel !== 'admin' || !ativo)
      && db.prepare(`SELECT COUNT(*) n FROM usuarios WHERE papel='admin' AND ativo=1 AND id<>?`).get(uid).n === 0)
      throw new ErroEntrada('É preciso manter pelo menos um admin ativo');
    tx(db, () => {
      db.prepare('UPDATE usuarios SET nome=?, email=?, papel=?, cargo=?, ativo=? WHERE id=?')
        .run(txt(b.nome ?? atual.nome, { obrig: true, max: 80, nome: 'Nome' }), b.email ? email(b.email) : atual.email, papel, b.cargo !== undefined ? txt(b.cargo, { max: 80 }) : atual.cargo, ativo, uid);
      if (b.senha) db.prepare('UPDATE usuarios SET senha_hash=? WHERE id=?').run(hashSenha(validarSenha(b.senha)), uid);
      if (!ativo || b.senha) db.prepare('DELETE FROM sessoes WHERE usuario_id=?').run(uid);
      definirSetores(db, uid, b.setores);
    });
    res.json(carregarUsuario(db, uid));
  }));

  r.post('/setores', adm, h((req, res) => res.status(201).json({ id: criarSetor(db, txt(req.body?.nome, { obrig: true, max: 40, nome: 'Nome do setor' })) })));
  r.put('/setores/:id', adm, h((req, res) => {
    const nome = txt(req.body?.nome, { obrig: true, max: 40, nome: 'Nome do setor' });
    db.prepare('UPDATE setores SET nome=? WHERE id=?').run(nome, id(req.params.id)); res.json({ ok: true });
  }));
  r.delete('/setores/:id', adm, h((req, res) => { db.prepare('DELETE FROM setores WHERE id=?').run(id(req.params.id)); res.json({ ok: true }); }));
  return r;
}
export { autenticar };
