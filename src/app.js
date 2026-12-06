import express from 'express';
import fs from 'node:fs';
import { autenticar, exigir } from './auth.js';
import { marca, criarApi } from './routes/carteira.js';
import { rotasAcesso, rotasEquipe } from './routes/equipe.js';
import { rotasFinanceiro } from './routes/financeiro.js';
import { rotasProjetos } from './routes/projetos.js';
import { rotasMarca } from './routes/marca.js';
import { rotasComercial } from './routes/comercial.js';
import { rotasChat, Hub } from './routes/chat.js';
import { rotasInicio } from './routes/inicio.js';
import { NA_VERCEL } from './db.js';

const RAIZ = new URL('..', import.meta.url).pathname;
const BRAND = RAIZ + 'brand';

/** Sem processo persistente (Vercel) não há como manter a sessão do WhatsApp (Baileys/QR) nem o agendador. */
export const waIndisponivel = {
  status: () => ({ status: 'indisponivel', qr: null, numero: null, motivo: 'O envio automático pelo WhatsApp precisa de um servidor sempre ligado e não funciona na hospedagem atual (Vercel). Use a cobrança manual.' }),
  conectar: async () => {}, desconectar: async () => {},
  enviar: async () => { throw new Error('WhatsApp indisponível nesta hospedagem'); },
};
const waNulo = { status: () => ({ status: 'desconectado', qr: null, numero: null }), conectar: async () => {}, desconectar: async () => {}, enviar: async () => { throw new Error('WhatsApp não conectado'); } };

/** Monta o app (usado pelo servidor e pelos testes). */
export function criarApp(db, { apiKey = process.env.API_KEY, wa = NA_VERCEL ? waIndisponivel : waNulo, hub = new Hub(), serverless = NA_VERCEL } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY' }); next(); });
  app.use(express.json({ limit: '40mb' }));

  // ---- Públicas ----
  app.get('/api/marca', async (req, res) => res.json(await marca(db)));
  app.use('/api/auth', rotasAcesso(db));

  // ---- Autenticadas (cookie de sessão ou x-api-key) ----
  app.use('/api', autenticar(db, apiKey));
  app.get('/api/sistema', (req, res) => res.json({ serverless, whatsapp: wa.status().status !== 'indisponivel' }));
  app.use('/api', rotasEquipe(db));
  app.use('/api', rotasInicio(db));
  app.use('/api', rotasProjetos(db));
  app.use('/api', rotasMarca(db));
  app.use('/api', rotasChat(db, hub));
  app.use('/api', rotasComercial(db));
  app.use('/api', rotasFinanceiro(db));
  app.use('/api', exigir('financeiro'), criarApi(db, wa)); // carteira + régua: admin e financeiro
  app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada' }));
  app.use('/api', (err, req, res, next) => { console.error(err); res.status(err.status || 500).json({ erro: err.type === 'entity.parse.failed' ? 'JSON inválido' : 'Erro interno' }); });

  // ---- Marca do Estúdio Piatã (pasta brand/, criada pela equipe de identidade) ----
  // /brand.css sempre responde (vazio se brand/tokens.css ainda não existir) para não gerar 404 no console.
  app.get('/brand.css', (req, res) => { // reescreve url(./fonts) para /brand/fonts
    res.type('text/css').set('Cache-Control', 'no-cache');
    const f0 = BRAND + '/tokens.css';
    if (fs.existsSync(f0)) return res.send(fs.readFileSync(f0, 'utf8').replaceAll('url("./', 'url("brand/')); // relativo: vale em / e em /app
    res.type('text/css').set('Cache-Control', 'no-cache');
    const f = BRAND + '/tokens.css';
    res.send(fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '/* brand/tokens.css ainda não existe — usando os tokens padrão de public/theme.css */\n');
  });
  app.use('/brand', (req, res, next) => (fs.existsSync(BRAND) ? express.static(BRAND)(req, res, next) : res.status(404).end()));
  app.use(express.static(RAIZ + 'public'));
  return app;
}
