import fs from 'node:fs';
// carrega .env simples, sem dependência
if (fs.existsSync('.env')) for (const l of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
}
process.env.TZ ||= 'America/Sao_Paulo';

const express = (await import('express')).default;
const cron = (await import('node-cron')).default;
const { openDb, getConfig } = await import('./db.js');
const { criarApi, marca } = await import('./api.js');
const { rodarCobranca } = await import('./cobranca.js');
const W = await import('./whatsapp.js');

const db = openDb();
const API_KEY = process.env.API_KEY;
if (!API_KEY || API_KEY === 'troque-esta-chave') console.warn('[aviso] Defina API_KEY no .env — a API está sem senha forte.');

let tarefa;
function reagendar() {
  tarefa?.stop();
  const [h, m] = (getConfig(db, 'horario_envio') || '09:00').split(':').map(Number);
  tarefa = cron.schedule(`${m} ${h} * * *`, async () => {
    if (W.statusWhatsApp().status !== 'conectado') return console.warn('[cobrança] WhatsApp desconectado — envio do dia não realizado');
    const r = await rodarCobranca(db, W.enviarMensagem);
    console.log('[cobrança]', r);
  }, { timezone: process.env.TZ });
  console.log(`[cobrança] agendada diariamente às ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
}

const wa = { status: W.statusWhatsApp, conectar: W.conectarWhatsApp, desconectar: W.desconectarWhatsApp, enviar: W.enviarMensagem, reagendar };

const app = express();
app.use(express.json({ limit: '10mb' }));
app.get('/api/marca', (req, res) => res.json(marca(db))); // público: login mostra a marca da agência
app.use('/api', (req, res, next) => {
  if (API_KEY && req.get('x-api-key') !== API_KEY) return res.status(401).json({ erro: 'Não autorizado' });
  next();
}, criarApi(db, wa));
app.use(express.static(new URL('../public', import.meta.url).pathname));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`SENTINEL rodando em http://localhost:${PORT}`));
reagendar();
if (W.temSessaoSalva()) W.conectarWhatsApp();
