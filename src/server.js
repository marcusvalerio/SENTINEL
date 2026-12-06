import fs from 'node:fs';
// carrega .env simples, sem dependência
if (fs.existsSync('.env')) for (const l of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
}
process.env.TZ ||= 'America/Sao_Paulo';

const cron = (await import('node-cron')).default;
const { openDb, getConfig, podarAtividades } = await import('./db.js');
const { criarApp } = await import('./app.js');
const { rodarCobranca } = await import('./cobranca.js');
const { gerarRecorrencias } = await import('./financeiro.js');
const W = await import('./whatsapp.js');

const db = await openDb();
console.log(`[banco] ${db.tipo === 'neon' ? 'Neon (PIATA_DATABASE_URL)' : 'PGlite local em ' + (process.env.DATA_DIR || './data') + '/pglite'}`);
const API_KEY = process.env.API_KEY;
if (!API_KEY || API_KEY === 'troque-esta-chave') console.warn('[aviso] API_KEY não definida: integrações por x-api-key ficam desligadas (o painel usa login).');

let tarefa;
async function reagendar() {
  tarefa?.stop();
  const [h, m] = (await getConfig(db, 'horario_envio') || '09:00').split(':').map(Number);
  tarefa = cron.schedule(`${m} ${h} * * *`, async () => {
    await gerarRecorrencias(db); await podarAtividades(db);
    if (W.statusWhatsApp().status !== 'conectado') return console.warn('[cobrança] WhatsApp desconectado — envio do dia não realizado');
    const r = await rodarCobranca(db, W.enviarMensagem);
    console.log('[cobrança]', r);
  }, { timezone: process.env.TZ });
  console.log(`[cobrança] agendada diariamente às ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
}

const wa = { status: W.statusWhatsApp, conectar: W.conectarWhatsApp, desconectar: W.desconectarWhatsApp, enviar: W.enviarMensagem, reagendar };
const app = criarApp(db, { apiKey: API_KEY, wa });
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Piatã rodando em http://localhost:${PORT}`));
await reagendar();
if (W.temSessaoSalva()) W.conectarWhatsApp();
