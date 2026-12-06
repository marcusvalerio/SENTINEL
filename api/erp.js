/**
 * Piatã ERP na Vercel: o app Express inteiro (API + front de public/) roda nesta função, publicado em /app.
 * vercel.json reescreve /app e /app/* para cá. Banco: Neon (PIATA_DATABASE_URL), criado/atualizado na 1ª chamada.
 * O que depende de processo persistente (WhatsApp via Baileys, agendador diário, SSE do chat) fica desligado aqui;
 * a UI mostra o aviso e o chat passa a consultar mensagens novas periodicamente.
 */
import express from 'express';

process.env.TZ ||= 'America/Sao_Paulo';
const PREFIXO = '/app';
let pronto = null;

async function montar() {
  const { openDb } = await import('../src/db.js');
  const { criarApp } = await import('../src/app.js');
  const db = await openDb();
  const app = criarApp(db, { serverless: true });
  const raiz = express();
  raiz.disable('x-powered-by');
  raiz.set('trust proxy', true);
  raiz.use((req, res, next) => (req.url.split('?')[0] === PREFIXO ? res.redirect(308, PREFIXO + '/' + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '')) : next()));
  raiz.use(PREFIXO, app);
  raiz.use((req, res) => res.status(404).json({ erro: 'Não encontrado' }));
  return raiz;
}

export default async function handler(req, res) {
  // Se a Vercel entregar a URL reescrita (/api/erp?p=...), reconstrói o caminho original em /app.
  if (!req.url.startsWith(PREFIXO)) {
    const u = new URL(req.url, 'http://x');
    const p = u.searchParams.get('p'); u.searchParams.delete('p');
    const q = u.searchParams.toString();
    req.url = PREFIXO + (p != null ? '/' + p : '') + (q ? '?' + q : '');
  }
  try {
    if (!pronto) pronto = montar().catch((e) => { pronto = null; throw e; });
    const app = await pronto;
    app(req, res);
  } catch (e) {
    console.error('[erp]', e);
    res.statusCode = 500; res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ erro: 'Falha ao iniciar o Piatã (banco indisponível?)' }));
  }
}
