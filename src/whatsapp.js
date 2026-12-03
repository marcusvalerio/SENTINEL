import path from 'node:path';
import fs from 'node:fs';
import QRCode from 'qrcode';
import pino from 'pino';
import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } from '@whiskeysockets/baileys';
import { DATA_DIR } from './db.js';

const AUTH_DIR = path.join(DATA_DIR, 'whatsapp-auth');
const estado = { status: 'desconectado', qr: null, numero: null };
let sock = null;
let iniciando = false;

export function statusWhatsApp() { return { ...estado }; }

export async function conectarWhatsApp() {
  if (iniciando || estado.status === 'conectado') return;
  iniciando = true;
  try {
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    const { version } = await fetchLatestBaileysVersion().catch(() => ({}));
    sock = makeWASocket({ auth: state, version, logger: pino({ level: 'silent' }), browser: ['SENTINEL', 'Chrome', '1.0'] });
    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
      if (qr) { estado.status = 'aguardando_qr'; estado.qr = await QRCode.toDataURL(qr); }
      if (connection === 'open') {
        estado.status = 'conectado'; estado.qr = null;
        estado.numero = sock.user?.id?.split(':')[0]?.split('@')[0] ?? null;
        console.log('[whatsapp] conectado', estado.numero);
      }
      if (connection === 'close') {
        const code = lastDisconnect?.error?.output?.statusCode;
        estado.status = 'desconectado'; estado.numero = null; sock = null;
        if (code === DisconnectReason.loggedOut) {
          fs.rmSync(AUTH_DIR, { recursive: true, force: true });
          console.log('[whatsapp] sessão encerrada no celular');
        } else {
          setTimeout(() => conectarWhatsApp(), 3000);
        }
      }
    });
  } finally { iniciando = false; }
}

export async function desconectarWhatsApp() {
  try { await sock?.logout(); } catch {}
  fs.rmSync(AUTH_DIR, { recursive: true, force: true });
  estado.status = 'desconectado'; estado.qr = null; estado.numero = null; sock = null;
}

/** Envia texto; resolve o JID real (trata o 9º dígito do Brasil). */
export async function enviarMensagem(telefone, texto) {
  if (!sock || estado.status !== 'conectado') throw new Error('WhatsApp não conectado');
  const [res] = await sock.onWhatsApp(telefone);
  if (!res?.exists) throw new Error('Número sem WhatsApp: ' + telefone);
  await sock.sendMessage(res.jid, { text: texto });
}

export function temSessaoSalva() { return fs.existsSync(path.join(AUTH_DIR, 'creds.json')); }
