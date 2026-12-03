import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = process.env.DATA_DIR || './data';
fs.mkdirSync(DATA_DIR, { recursive: true });

export function openDb(file = path.join(DATA_DIR, 'sentinel.db')) {
  const db = new DatabaseSync(file);
  db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS clientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    telefone TEXT NOT NULL,
    email TEXT,
    documento TEXT,
    origem TEXT DEFAULT 'manual',
    id_externo TEXT,
    observacoes TEXT,
    ativo INTEGER NOT NULL DEFAULT 1,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    UNIQUE(origem, id_externo)
  );
  CREATE TABLE IF NOT EXISTS planos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    valor REAL NOT NULL,
    ciclo TEXT NOT NULL DEFAULT 'mensal', -- mensal|trimestral|semestral|anual
    descricao TEXT,
    ativo INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS assinaturas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
    plano_id INTEGER NOT NULL REFERENCES planos(id),
    valor REAL,                 -- se nulo usa o valor do plano
    dia_vencimento INTEGER NOT NULL,
    proximo_vencimento TEXT NOT NULL, -- YYYY-MM-DD
    status TEXT NOT NULL DEFAULT 'ativa', -- ativa|pausada|cancelada
    cobranca_automatica INTEGER NOT NULL DEFAULT 1,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE TABLE IF NOT EXISTS faturas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    assinatura_id INTEGER REFERENCES assinaturas(id) ON DELETE CASCADE,
    cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
    descricao TEXT,
    valor REAL NOT NULL,
    vencimento TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pendente', -- pendente|paga|cancelada
    pago_em TEXT,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    UNIQUE(assinatura_id, vencimento)
  );
  CREATE TABLE IF NOT EXISTS mensagens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fatura_id INTEGER REFERENCES faturas(id) ON DELETE SET NULL,
    cliente_id INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
    gatilho TEXT NOT NULL,      -- ex: antes_3, no_dia, depois_2, manual
    telefone TEXT NOT NULL,
    texto TEXT NOT NULL,
    status TEXT NOT NULL,       -- enviada|erro
    erro TEXT,
    enviado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE UNIQUE INDEX IF NOT EXISTS ux_msg_auto ON mensagens(fatura_id, gatilho) WHERE status='enviada' AND gatilho <> 'manual';
  CREATE TABLE IF NOT EXISTS config (chave TEXT PRIMARY KEY, valor TEXT);
  `);
  const defaults = {
    regua: JSON.stringify([
      { gatilho: 'antes_3', dias: -3, ativo: true,
        texto: 'Oi, {contato}! Tudo bem? Aqui é da equipe {agencia}.\n\nPassando para lembrar que a fatura de *{plano}* ({empresa}), no valor de *{valor}*, vence em *{vencimento}*.\n\n{pagamento}\n\nQualquer dúvida, é só responder por aqui.' },
      { gatilho: 'no_dia', dias: 0, ativo: true,
        texto: 'Oi, {contato}! A fatura de *{plano}* ({empresa}) no valor de {valor} vence *hoje*, {vencimento}.\n\n{pagamento}\n\nSe já estiver resolvido, pode desconsiderar. Obrigado!\nEquipe {agencia}' },
      { gatilho: 'depois_2', dias: 2, ativo: true,
        texto: 'Oi, {contato}, tudo certo? Notamos que a fatura de *{plano}* ({empresa} · {valor}, venc. {vencimento}) segue em aberto há {dias_atraso} dia(s).\n\n{pagamento}\n\nSe o pagamento já foi feito, me avisa que eu dou baixa por aqui.\nEquipe {agencia}' },
      { gatilho: 'depois_7', dias: 7, ativo: false,
        texto: 'Oi, {contato}. A fatura de *{plano}* ({empresa} · {valor}) está com {dias_atraso} dias de atraso. Para não precisarmos pausar as entregas, conseguimos regularizar esta semana?\n\n{pagamento}\n\nEstou à disposição para combinarmos.\nEquipe {agencia}' },
    ]),
    pagamento: 'Pix: sua-chave-pix@exemplo.com',
    horario_envio: '09:00',
    dias_gerar_fatura: '5',
    agencia_nome: 'Sua Agência',
    agencia_cor: '#2340F5',
    agencia_logo: '',
  };
  const ins = db.prepare('INSERT OR IGNORE INTO config (chave, valor) VALUES (?, ?)');
  for (const [k, v] of Object.entries(defaults)) ins.run(k, v);
  migrar(db);
  return db;
}

/** Colunas adicionadas depois da v1 — idempotente (só cria o que falta). */
export const MIGRACOES = {
  clientes: { contato: 'TEXT', segmento: 'TEXT', tags: 'TEXT' },
  assinaturas: { descricao: 'TEXT', inicio: 'TEXT', fim: 'TEXT' },
};
export function migrar(db) {
  for (const [tabela, cols] of Object.entries(MIGRACOES)) {
    const tem = new Set(db.prepare(`PRAGMA table_info(${tabela})`).all().map((c) => c.name));
    for (const [col, tipo] of Object.entries(cols)) if (!tem.has(col)) db.exec(`ALTER TABLE ${tabela} ADD COLUMN ${col} ${tipo}`);
  }
}

export function getConfig(db, chave) {
  return db.prepare('SELECT valor FROM config WHERE chave=?').get(chave)?.valor;
}
export function setConfig(db, chave, valor) {
  db.prepare('INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor=excluded.valor').run(chave, String(valor));
}

export function tx(db, fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
