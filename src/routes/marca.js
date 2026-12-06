import express from 'express';
import { registrar } from '../seguranca.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR, NA_VERCEL } from '../db.js';
import { h, txt, id, opcao, ErroEntrada } from '../valida.js';

/**
 * Arquivos da marca: o conteúdo fica no próprio Postgres (coluna BYTEA marca_arquivos.conteudo), porque na Vercel
 * não há disco persistente. Provisório: para volumes grandes, mover para um storage de objetos (ex.: Vercel Blob/R2).
 * Arquivos antigos gravados em DATA_DIR/arquivos (versão SQLite) ainda são servidos do disco quando existirem.
 */
const PASTA = path.join(DATA_DIR, 'arquivos');
const TIPOS = ['logo', 'manual', 'referencia', 'outro'];
// Na Vercel o corpo da requisição tem limite de ~4,5 MB (o base64 aumenta ~33%), então o teto lá é 3 MB.
const MAX = (NA_VERCEL ? 3 : 25) * 1024 * 1024;
const MIMES = /^(image\/(png|jpeg|gif|webp|svg\+xml)|application\/(pdf|zip|x-zip-compressed|postscript|illustrator)|font\/\w+|application\/(x-font-\w+|vnd\.ms-opentype)|application\/octet-stream)$/;
const CAMPOS = ['sobre', 'segmento', 'publico', 'tom', 'site', 'instagram', 'cores', 'fontes', 'observacoes'];

export function rotasMarca(db) {
  const r = express.Router();

  /** A marca pertence ao cliente do projeto (vale para todos os projetos dele); projeto interno tem a sua. */
  async function marcaDoProjeto(pid, criar = false) {
    const p = (await db.prepare('SELECT p.id, p.cliente_id, c.nome cliente_nome FROM projetos p LEFT JOIN clientes c ON c.id=p.cliente_id WHERE p.id=?').get(pid));
    if (!p) throw new ErroEntrada('Projeto não encontrado', 404);
    const [col, val] = p.cliente_id ? ['cliente_id', p.cliente_id] : ['projeto_id', p.id];
    let m = (await db.prepare(`SELECT * FROM marcas WHERE ${col}=?`).get(val));
    if (!m && criar) m = (await db.prepare(`SELECT * FROM marcas WHERE id=?`).get((await db.prepare(`INSERT INTO marcas (${col}) VALUES (?)`).run(val)).lastInsertRowid));
    return { p, m };
  }
  const donoMarca = async (pid) => (await db.prepare('SELECT COALESCE(c.nome, p.nome) n FROM projetos p LEFT JOIN clientes c ON c.id=p.cliente_id WHERE p.id=?').get(id(pid)))?.n;
  const arquivos = async (mid) => (await db.prepare(`SELECT a.id, a.tipo, a.nome, a.mime, a.tamanho, a.criado_em, u.nome enviado_por_nome
    FROM marca_arquivos a LEFT JOIN usuarios u ON u.id=a.enviado_por WHERE a.marca_id=? ORDER BY a.tipo, a.id`).all(mid));

  r.get('/projetos/:id/marca', h(async (req, res) => {
    const { p, m } = await marcaDoProjeto(id(req.params.id));
    res.json({ dono: p.cliente_id ? 'cliente' : 'projeto', cliente_nome: p.cliente_nome, ...(m || {}), arquivos: m ? await arquivos(m.id) : [] });
  }));

  r.put('/projetos/:id/marca', h(async (req, res) => {
    const { m } = await marcaDoProjeto(id(req.params.id), true); const b = req.body || {};
    const v = CAMPOS.map((c) => txt(b[c] ?? m[c], { max: c === 'sobre' || c === 'observacoes' ? 6000 : 600, nome: c }));
    (await db.prepare(`UPDATE marcas SET ${CAMPOS.map((c) => c + '=?').join(', ')}, atualizado_em=datetime('now','localtime') WHERE id=?`).run(...v, m.id));
    await registrar(db, req, 'marca_editada', 'marca', m.id, await donoMarca(req.params.id));
    res.json({ ok: true });
  }));

  /** Envio em JSON (base64), igual ao resto da API: o celular manda o arquivo direto do seletor. */
  r.post('/projetos/:id/marca/arquivos', h(async (req, res) => {
    const { m } = await marcaDoProjeto(id(req.params.id), true); const b = req.body || {};
    const nome = txt(b.nome, { obrig: true, max: 160, nome: 'Nome do arquivo' }).replace(/[\\/]/g, '_');
    const mime = String(b.mime || 'application/octet-stream').toLowerCase();
    if (!MIMES.test(mime)) throw new ErroEntrada('Tipo de arquivo não aceito. Use imagem, PDF, SVG, AI/EPS, fonte ou ZIP.');
    const bin = Buffer.from(String(b.base64 || '').replace(/^data:[^,]*,/, ''), 'base64');
    if (!bin.length) throw new ErroEntrada('Arquivo vazio');
    if (bin.length > MAX) throw new ErroEntrada(`Arquivo acima de ${MAX / 1024 / 1024} MB`);
    const tipo = opcao(b.tipo, TIPOS, { padrao: mime === 'application/pdf' ? 'manual' : mime.startsWith('image/') ? 'logo' : 'outro', nome: 'Tipo' });
    const arquivo = crypto.randomUUID();
    const aid = Number((await db.prepare('INSERT INTO marca_arquivos (marca_id, tipo, nome, mime, tamanho, arquivo, enviado_por, conteudo) VALUES (?,?,?,?,?,?,?,?)')
      .run(m.id, tipo, nome, mime, bin.length, arquivo, req.user.id || null, bin)).lastInsertRowid);
    await registrar(db, req, 'marca_arquivo', 'marca', m.id, `${nome} · ${await donoMarca(req.params.id)}`);
    res.status(201).json({ id: aid, tipo });
  }));

  const registro = async (aid) => { const a = (await db.prepare('SELECT id, marca_id, tipo, nome, mime, tamanho, arquivo FROM marca_arquivos WHERE id=?').get(aid)); if (!a) throw new ErroEntrada('Arquivo não encontrado', 404); return a; };

  r.put('/marca/arquivos/:id', h(async (req, res) => {
    const a = await registro(id(req.params.id));
    (await db.prepare('UPDATE marca_arquivos SET tipo=?, nome=? WHERE id=?').run(opcao(req.body?.tipo ?? a.tipo, TIPOS), txt(req.body?.nome ?? a.nome, { obrig: true, max: 160 }), a.id));
    res.json({ ok: true });
  }));
  r.delete('/marca/arquivos/:id', h(async (req, res) => {
    const a = await registro(id(req.params.id));
    (await db.prepare('DELETE FROM marca_arquivos WHERE id=?').run(a.id));
    fs.rm(path.join(PASTA, a.arquivo), { force: true }, () => {}); // legado (versão com disco)
    res.json({ ok: true });
  }));

  /** Serve o arquivo (só para quem está logado). SVG vai com CSP restrita para não executar script. */
  r.get('/marca/arquivos/:id/conteudo', h(async (req, res) => {
    const a = await registro(id(req.params.id));
    const inline = /^image\/|^application\/pdf$/.test(a.mime) && req.query.baixar === undefined;
    res.setHeader('Content-Type', a.mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox");
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(a.nome)}`);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    const bin = (await db.prepare('SELECT conteudo FROM marca_arquivos WHERE id=?').get(a.id))?.conteudo;
    if (bin) return res.end(Buffer.from(bin));
    fs.createReadStream(path.join(PASTA, a.arquivo)).on('error', () => res.status(404).end()).pipe(res);
  }));

  return r;
}
