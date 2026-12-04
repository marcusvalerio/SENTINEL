import express from 'express';
import crypto from 'node:crypto';
import { hashSenha, conferirSenha, criarSessao, encerrarSessao, gravarCookie, carregarUsuario, exigir, PAPEIS, autenticar, sessaoDe, lerCookie, COOKIE, shaToken } from '../auth.js';
import { senhaProvisoria, HORAS_PROVISORIA, conferirTotp, novoSegredoTotp, uriTotp, cifrar, decifrar, deBase32, codigosRecuperacao, hashCodigo,
  bloqueado, falhou, liberar, registrar, TIPOS_ATIVIDADE } from '../seguranca.js';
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

const expiraProvisoria = () => new Date(Date.now() + HORAS_PROVISORIA * 3600e3).toISOString();
/** Cria pessoa. Sem `senha`, gera senha provisória (devolvida em b._provisoria). */
export function criarUsuario(db, b) {
  const nome = txt(b.nome, { obrig: true, max: 80, nome: 'Nome' });
  const em = email(b.email);
  const papel = opcao(b.papel, PAPEIS, { padrao: 'membro', nome: 'Papel' });
  const prov = b.senha ? null : senhaProvisoria();
  const uid = Number(db.prepare('INSERT INTO usuarios (nome, email, senha_hash, papel, cargo, telefone, senha_provisoria, provisoria_expira) VALUES (?,?,?,?,?,?,?,?)')
    .run(nome, em, hashSenha(prov || validarSenha(b.senha)), papel, txt(b.cargo, { max: 80 }), txt(b.telefone, { max: 30 }), prov ? 1 : 0, prov ? expiraProvisoria() : null).lastInsertRowid);
  definirSetores(db, uid, b.setores);
  if (prov) b._provisoria = prov;
  return uid;
}
/** Gera novo acesso provisório e derruba as sessões da pessoa. */
export function novoAcesso(db, uid, { zerar2fa = false } = {}) {
  const prov = senhaProvisoria();
  db.prepare('UPDATE usuarios SET senha_hash=?, senha_provisoria=1, provisoria_expira=? WHERE id=?').run(hashSenha(prov), expiraProvisoria(), uid);
  db.prepare('DELETE FROM sessoes WHERE usuario_id=?').run(uid);
  if (zerar2fa) desligar2fa(db, uid);
  return prov;
}
function desligar2fa(db, uid) {
  db.prepare('UPDATE usuarios SET totp_segredo=NULL, totp_pendente=NULL, totp_ativo=0 WHERE id=?').run(uid);
  db.prepare('DELETE FROM codigos_recuperacao WHERE usuario_id=?').run(uid);
}
/** Confere código TOTP ou de recuperação (este é de uso único). */
export function conferirSegundoFator(db, uid, codigo) {
  const u = db.prepare('SELECT totp_segredo FROM usuarios WHERE id=?').get(uid);
  const c = String(codigo || '').trim();
  if (/^\d[\d ]{5,6}$/.test(c)) return !!u?.totp_segredo && conferirTotp(deBase32(decifrar(u.totp_segredo)), c.replace(/\s/g, ''));
  const r = db.prepare('SELECT id FROM codigos_recuperacao WHERE usuario_id=? AND codigo_hash=? AND usado_em IS NULL').get(uid, hashCodigo(c));
  if (!r) return false;
  db.prepare(`UPDATE codigos_recuperacao SET usado_em=datetime('now','localtime') WHERE id=?`).run(r.id);
  return 'recuperacao';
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
    gravarCookie(req, res, criarSessao(db, uid, req));
    res.status(201).json(carregarUsuario(db, uid));
  }));

  const desafios = new Map(); // token → { uid, exp }
  const entrar = (req, res, uid, via) => {
    gravarCookie(req, res, criarSessao(db, uid, req));
    registrar(db, req, 'login', 'sessao', null, via, uid);
    res.json(carregarUsuario(db, uid));
  };
  const msgBloqueio = (min) => new ErroEntrada(`Muitas tentativas erradas. Tente de novo em ${min} min.`, 429);

  r.post('/login', h((req, res) => {
    const em = String(req.body?.email || '').trim().toLowerCase();
    const chaves = [['ip', req.ip || ''], ['conta', em]];
    const min = bloqueado(chaves); if (min) throw msgBloqueio(min);
    const u = db.prepare('SELECT * FROM usuarios WHERE email=? AND ativo=1').get(em);
    if (!u || !conferirSenha(req.body?.senha || '', u.senha_hash)) {
      falhou(chaves);
      registrar(db, req, 'login_falha', 'sessao', null, em.slice(0, 80), u?.id || null);
      throw new ErroEntrada('E-mail ou senha incorretos', 401);
    }
    liberar('conta', em);
    if (u.senha_provisoria && u.provisoria_expira && u.provisoria_expira < new Date().toISOString())
      throw new ErroEntrada('Sua senha provisória expirou. Peça um novo acesso ao administrador.', 403);
    if (u.totp_ativo) {
      const desafio = crypto.randomBytes(24).toString('base64url');
      for (const [k, d] of desafios) if (d.exp < Date.now()) desafios.delete(k);
      desafios.set(desafio, { uid: u.id, exp: Date.now() + 5 * 60e3 });
      return res.json({ precisa_2fa: true, desafio });
    }
    entrar(req, res, u.id, 'senha');
  }));

  /** Segunda etapa: código do app autenticador ou código de recuperação. */
  r.post('/login/2fa', h((req, res) => {
    const d = desafios.get(String(req.body?.desafio || ''));
    if (!d || d.exp < Date.now()) throw new ErroEntrada('O tempo para digitar o código acabou. Entre de novo.', 401);
    const chaves = [['ip', req.ip || ''], ['conta', 'u' + d.uid]];
    const min = bloqueado(chaves); if (min) { desafios.delete(req.body.desafio); throw msgBloqueio(min); }
    const ok = conferirSegundoFator(db, d.uid, req.body?.codigo);
    if (!ok) {
      falhou(chaves); registrar(db, req, 'login_falha', 'sessao', null, 'código de verificação errado', d.uid);
      throw new ErroEntrada('Código incorreto', 401);
    }
    liberar('conta', 'u' + d.uid); desafios.delete(req.body.desafio);
    entrar(req, res, d.uid, ok === 'recuperacao' ? 'código de recuperação' : 'senha + código');
  }));

  /** Troca de senha: obrigatória com senha provisória (sem pedir a atual) ou pelo perfil (pede a atual). */
  r.post('/trocar-senha', h((req, res) => {
    const token = lerCookie(req, COOKIE);
    const eu = sessaoDe(db, token);
    if (!eu) throw new ErroEntrada('Sessão expirada. Entre de novo.', 401);
    if (!String(req.get('content-type') || '').includes('application/json')) throw new ErroEntrada('Envie application/json', 415);
    const b = req.body || {};
    const u = db.prepare('SELECT senha_hash, senha_provisoria FROM usuarios WHERE id=?').get(eu.id);
    if (!u.senha_provisoria && !conferirSenha(b.senha_atual || '', u.senha_hash)) throw new ErroEntrada('Senha atual incorreta');
    const nova = validarSenha(b.nova_senha);
    if (conferirSenha(nova, u.senha_hash)) throw new ErroEntrada('Escolha uma senha diferente da atual');
    db.prepare('UPDATE usuarios SET senha_hash=?, senha_provisoria=0, provisoria_expira=NULL WHERE id=?').run(hashSenha(nova), eu.id);
    db.prepare('DELETE FROM sessoes WHERE usuario_id=? AND token_hash<>?').run(eu.id, shaToken(token)); // derruba os outros aparelhos
    registrar(db, req, 'senha_trocada', 'usuario', eu.id, u.senha_provisoria ? 'criou a senha definitiva' : 'trocou a senha', eu.id);
    res.json(carregarUsuario(db, eu.id));
  }));

  r.post('/logout', (req, res) => {
    const token = lerCookie(req, COOKIE);
    const eu = sessaoDe(db, token);
    if (eu) registrar(db, req, 'logout', 'sessao', null, null, eu.id);
    encerrarSessao(db, token);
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
      db.prepare('DELETE FROM sessoes WHERE usuario_id=?').run(req.user.id); // derruba outras sessões
      gravarCookie(req, res, criarSessao(db, req.user.id, req));
      registrar(db, req, 'senha_trocada', 'usuario', req.user.id, 'trocou a senha');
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
  r.post('/usuarios', adm, h((req, res) => {
    const b = { ...(req.body || {}) };
    const uid = tx(db, () => criarUsuario(db, b));
    const u = carregarUsuario(db, uid);
    registrar(db, req, 'acesso_criado', 'usuario', uid, `${u.nome} (${u.papel})`);
    res.status(201).json(b._provisoria ? { ...u, senha_provisoria_texto: b._provisoria } : u);
  }));
  /** "Gerar novo acesso": senha provisória nova + derruba sessões (opcional: desliga a verificação em 2 etapas). */
  r.post('/usuarios/:id/novo-acesso', adm, h((req, res) => {
    const uid = id(req.params.id);
    const u = db.prepare('SELECT id, nome, ativo FROM usuarios WHERE id=?').get(uid);
    if (!u) throw new ErroEntrada('Usuário não encontrado', 404);
    if (uid === req.user.id) throw new ErroEntrada('Para a sua própria conta, use "Trocar senha" no perfil');
    const prov = tx(db, () => { const p = novoAcesso(db, uid, { zerar2fa: !!req.body?.zerar_2fa }); db.prepare('UPDATE usuarios SET ativo=1 WHERE id=?').run(uid); return p; });
    registrar(db, req, 'acesso_resetado', 'usuario', uid, u.nome + (req.body?.zerar_2fa ? ' · 2 etapas desligada' : ''));
    res.json({ ...carregarUsuario(db, uid), senha_provisoria_texto: prov });
  }));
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
      db.prepare('UPDATE usuarios SET nome=?, email=?, papel=?, cargo=?, telefone=?, ativo=? WHERE id=?')
        .run(txt(b.nome ?? atual.nome, { obrig: true, max: 80, nome: 'Nome' }), b.email ? email(b.email) : atual.email, papel, b.cargo !== undefined ? txt(b.cargo, { max: 80 }) : atual.cargo, b.telefone !== undefined ? txt(b.telefone, { max: 30 }) : atual.telefone, ativo, uid);
      if (b.senha) db.prepare('UPDATE usuarios SET senha_hash=? WHERE id=?').run(hashSenha(validarSenha(b.senha)), uid);
      if (!ativo || b.senha) db.prepare('DELETE FROM sessoes WHERE usuario_id=?').run(uid);
      definirSetores(db, uid, b.setores);
    });
    if (ativo !== atual.ativo) registrar(db, req, ativo ? 'acesso_reativado' : 'acesso_desativado', 'usuario', uid, atual.nome);
    res.json(carregarUsuario(db, uid));
  }));

  // ----- Segurança da própria conta -----
  const real = (req) => { if (req.user.integracao) throw new ErroEntrada('Indisponível para integração'); return req.user.id; };
  const senhaOk = (uid, s) => { if (!conferirSenha(s || '', db.prepare('SELECT senha_hash FROM usuarios WHERE id=?').get(uid).senha_hash)) throw new ErroEntrada('Senha incorreta'); };

  r.post('/eu/2fa/iniciar', h((req, res) => {
    const uid = real(req); senhaOk(uid, req.body?.senha);
    const seg = novoSegredoTotp();
    db.prepare('UPDATE usuarios SET totp_pendente=? WHERE id=?').run(cifrar(seg), uid);
    res.json({ segredo: seg.match(/.{1,4}/g).join(' '), uri: uriTotp(seg, req.user.email) });
  }));
  r.post('/eu/2fa/confirmar', h((req, res) => {
    const uid = real(req);
    const u = db.prepare('SELECT totp_pendente FROM usuarios WHERE id=?').get(uid);
    if (!u.totp_pendente) throw new ErroEntrada('Comece de novo a ativação');
    if (!conferirTotp(deBase32(decifrar(u.totp_pendente)), req.body?.codigo)) throw new ErroEntrada('Código incorreto. Confira o horário do celular e tente de novo.');
    const codigos = codigosRecuperacao();
    tx(db, () => {
      db.prepare('UPDATE usuarios SET totp_segredo=totp_pendente, totp_pendente=NULL, totp_ativo=1 WHERE id=?').run(uid);
      db.prepare('DELETE FROM codigos_recuperacao WHERE usuario_id=?').run(uid);
      const ins = db.prepare('INSERT INTO codigos_recuperacao (usuario_id, codigo_hash) VALUES (?,?)');
      for (const c of codigos) ins.run(uid, hashCodigo(c));
    });
    registrar(db, req, '2fa_ligado', 'usuario', uid, 'verificação em 2 etapas ligada');
    res.json({ ok: true, codigos });
  }));
  r.post('/eu/2fa/desligar', h((req, res) => {
    const uid = real(req); senhaOk(uid, req.body?.senha);
    if (!conferirSegundoFator(db, uid, req.body?.codigo)) throw new ErroEntrada('Código incorreto');
    desligar2fa(db, uid);
    registrar(db, req, '2fa_desligado', 'usuario', uid, 'verificação em 2 etapas desligada');
    res.json({ ok: true });
  }));
  r.get('/eu/2fa', (req, res) => {
    if (req.user.integracao) return res.json({ ativo: false });
    res.json({ ativo: !!req.user.totp_ativo, codigos_restantes: db.prepare('SELECT COUNT(*) n FROM codigos_recuperacao WHERE usuario_id=? AND usado_em IS NULL').get(req.user.id).n });
  });

  /** Aparelhos conectados (sessões). O id exposto é um prefixo do hash, nunca o token. */
  r.get('/eu/sessoes', (req, res) => {
    if (req.user.integracao) return res.json([]);
    const atual = shaToken(req.token);
    res.json(db.prepare('SELECT token_hash, criado_em, ultimo_uso, user_agent, ip FROM sessoes WHERE usuario_id=? AND expira_em > ? ORDER BY COALESCE(ultimo_uso, criado_em) DESC')
      .all(req.user.id, new Date().toISOString()).map((s) => ({ id: s.token_hash.slice(0, 16), criado_em: s.criado_em, ultimo_uso: s.ultimo_uso, user_agent: s.user_agent, ip: s.ip, atual: s.token_hash === atual })));
  });
  r.delete('/eu/sessoes/:sid', h((req, res) => {
    const uid = real(req); const sid = String(req.params.sid).replace(/[^0-9a-f]/g, '');
    if (sid.length !== 16) throw new ErroEntrada('Sessão inválida');
    db.prepare('DELETE FROM sessoes WHERE usuario_id=? AND substr(token_hash,1,16)=?').run(uid, sid);
    registrar(db, req, 'sessao_encerrada', 'sessao', null, 'encerrou um aparelho');
    res.json({ ok: true });
  }));
  r.post('/eu/sessoes/encerrar-outras', h((req, res) => {
    const uid = real(req);
    const n = db.prepare('DELETE FROM sessoes WHERE usuario_id=? AND token_hash<>?').run(uid, shaToken(req.token)).changes;
    registrar(db, req, 'sessao_encerrada', 'sessao', null, `saiu de ${n} outro(s) aparelho(s)`);
    res.json({ ok: true, encerradas: n });
  }));

  // ----- Atividade (somente admin) -----
  r.get('/atividades', adm, h((req, res) => {
    const q = req.query; const w = []; const p = [];
    const dias = { hoje: 0, '7d': 6, '30d': 29 }[q.periodo || '7d'] ?? 6;
    w.push(`a.criado_em >= date('now','localtime', ?)`); p.push(`-${dias} days`);
    if (q.usuario_id) { w.push('a.usuario_id=?'); p.push(id(q.usuario_id, 'pessoa')); }
    if (q.setor_id) { w.push('a.usuario_id IN (SELECT usuario_id FROM usuario_setores WHERE setor_id=?)'); p.push(id(q.setor_id, 'setor')); }
    if (q.tipo) {
      const ents = TIPOS_ATIVIDADE[q.tipo]; if (!ents) throw new ErroEntrada('Tipo inválido');
      w.push(`a.entidade IN (${ents.map(() => '?').join(',')})`); p.push(...ents);
    }
    const itens = db.prepare(`SELECT a.id, a.usuario_id, u.nome usuario_nome, a.acao, a.entidade, a.entidade_id, a.resumo, a.ip, a.criado_em
      FROM atividades a LEFT JOIN usuarios u ON u.id=a.usuario_id WHERE ${w.join(' AND ')} ORDER BY a.criado_em DESC, a.id DESC LIMIT 500`).all(...p);
    res.json({ itens, tipos: Object.keys(TIPOS_ATIVIDADE) });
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
