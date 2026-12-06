/**
 * Banco do ERP: Postgres.
 * - Produção (Vercel): Neon, via PIATA_DATABASE_URL (driver @neondatabase/serverless, Pool por WebSocket).
 * - Dev local e testes: PGlite (Postgres em WASM), em DATA_DIR/pglite ou em memória.
 * A API imita a do node:sqlite, só que assíncrona: await db.prepare(sql).get/all/run(...params).
 * O SQL pode usar "?" (vira $1, $2...), INSERT OR IGNORE e datetime('now','localtime'[,mod]); tudo é traduzido.
 * As tabelas do robô do Instagram (ig_*, leads_instagram) não são tocadas.
 */
import fs from 'node:fs';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';

export const NA_VERCEL = !!process.env.VERCEL;
export const DATA_DIR = process.env.DATA_DIR || (NA_VERCEL ? '/tmp/piata' : './data');
try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch { /* somente leitura */ }

const TZ = process.env.TZ || 'America/Sao_Paulo';
const LOCAL = `(now() AT TIME ZONE '${TZ}')`;
const AGORA = `to_char(${LOCAL}, 'YYYY-MM-DD HH24:MI:SS')`;

// ---------- Tradução SQLite → Postgres ----------
const SEM_ID = new Set(['login_desafios', 'usuario_setores', 'cartao_responsaveis', 'canal_membros', 'chat_leituras', 'config', 'sessoes']);
const cache = new Map();
export function traduzir(sql) {
  let t = cache.get(sql); if (t) return t;
  let s = sql.replace(/\b(datetime|date)\(\s*'now'(?:\s*,\s*'localtime')?(?:\s*,\s*('[^']*'|\?))?\s*\)/gi, (m, f, mod) => {
    const base = mod ? `(${LOCAL} + CAST(${mod} AS interval))` : LOCAL;
    return `to_char(${base}, '${f.toLowerCase() === 'date' ? 'YYYY-MM-DD' : 'YYYY-MM-DD HH24:MI:SS'}')`;
  });
  s = s.replace(/\bLIKE\b/g, 'ILIKE');
  let ignorar = false;
  s = s.replace(/\bINSERT\s+OR\s+IGNORE\s+INTO\b/i, () => { ignorar = true; return 'INSERT INTO'; });
  // ? → $n (fora de aspas simples)
  let n = 0, out = '', q = false;
  for (const c of s) {
    if (c === "'") q = !q;
    out += c === '?' && !q ? '$' + (++n) : c;
  }
  s = out.trim().replace(/;$/, '');
  if (ignorar) s += ' ON CONFLICT DO NOTHING';
  const ins = s.match(/^INSERT\s+INTO\s+(\w+)/i);
  const retorna = ins && !SEM_ID.has(ins[1]) && !/\bRETURNING\b/i.test(s);
  if (retorna) s += ' RETURNING id';
  t = { sql: s, retorna };
  cache.set(sql, t);
  return t;
}

// ---------- Drivers ----------
const PARSERS = { 20: Number, 1700: Number }; // int8 (COUNT/SUM) e numeric viram number

async function driverPglite(dir) {
  const { PGlite } = await import('@electric-sql/pglite');
  const pg = new PGlite(dir, { parsers: PARSERS });
  await pg.waitReady;
  const mk = (c) => ({
    query: async (sql, params) => { const r = await c.query(sql, params); return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length }; },
    exec: (sql) => c.exec(sql),
  });
  return { ...mk(pg), transaction: (fn) => pg.transaction((t) => fn(mk(t))), close: () => pg.close() };
}

async function driverNeon(url) {
  const { Pool, neonConfig, types } = await import('@neondatabase/serverless');
  if (globalThis.WebSocket && !neonConfig.webSocketConstructor) neonConfig.webSocketConstructor = globalThis.WebSocket;
  for (const [oid, f] of Object.entries(PARSERS)) types.setTypeParser(Number(oid), f);
  const pool = new Pool({ connectionString: url, max: 5 });
  const mk = (c) => ({
    query: async (sql, params) => { const r = await c.query(sql, params); return { rows: r.rows, rowCount: r.rowCount }; },
    exec: (sql) => c.query(sql),
  });
  return {
    ...mk(pool),
    async transaction(fn) {
      const c = await pool.connect();
      try { await c.query('BEGIN'); const r = await fn(mk(c)); await c.query('COMMIT'); return r; }
      catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; }
      finally { c.release(); }
    },
    close: () => pool.end(),
  };
}

// ---------- Fachada (estilo node:sqlite, assíncrona) ----------
class Banco {
  constructor(driver, tipo) { this.d = driver; this.tipo = tipo; this.als = new AsyncLocalStorage(); }
  get c() { return this.als.getStore() || this.d; }
  async query(sql, params = []) { return this.c.query(sql, params.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v))); }
  exec(sql) { return this.c.exec(sql); }
  prepare(sql) {
    const t = traduzir(sql);
    return {
      get: async (...p) => (await this.query(t.sql, p)).rows[0],
      all: async (...p) => (await this.query(t.sql, p)).rows,
      run: async (...p) => { const r = await this.query(t.sql, p); return { changes: r.rowCount, lastInsertRowid: t.retorna ? r.rows[0]?.id : undefined }; },
    };
  }
  /** Transação: tudo que usar este db dentro de fn (mesmo em funções chamadas) vai na mesma conexão. */
  async tx(fn) {
    if (this.als.getStore()) return fn();
    return this.d.transaction((c) => this.als.run(c, fn));
  }
  close() { return this.d.close(); }
}

/**
 * Abre o banco e cria o esquema (idempotente).
 * openDb() → Neon se PIATA_DATABASE_URL existir, senão PGlite em DATA_DIR/pglite.
 * openDb(':memory:') → PGlite em memória (testes). openDb('/pasta') → PGlite nessa pasta.
 */
export async function openDb(alvo) {
  let driver, tipo;
  if (alvo === undefined && process.env.PIATA_DATABASE_URL) { driver = await driverNeon(process.env.PIATA_DATABASE_URL); tipo = 'neon'; }
  else {
    const dir = alvo === ':memory:' ? undefined : (alvo || path.join(DATA_DIR, 'pglite'));
    if (dir) fs.mkdirSync(dir, { recursive: true });
    driver = await driverPglite(dir); tipo = 'pglite';
  }
  const db = new Banco(driver, tipo);
  await criarEsquema(db);
  return db;
}

let _prontos = new WeakMap();
export async function criarEsquema(db) {
  if (_prontos.get(db)) return;
  try { await db.exec(ESQUEMA); await migrar(db); }
  catch (e) { // duas instâncias frias criando o esquema ao mesmo tempo: tenta de novo uma vez
    await new Promise((r) => setTimeout(r, 300)); await db.exec(ESQUEMA); await migrar(db);
  }
  const defaults = DEFAULTS;
  for (const [k, v] of Object.entries(defaults)) await db.prepare('INSERT OR IGNORE INTO config (chave, valor) VALUES (?, ?)').run(k, v);
  await podarAtividades(db);
  _prontos.set(db, true);
}

/** Colunas adicionadas depois da v1 — idempotente (só cria o que falta). */
export const MIGRACOES = {
  clientes: { contato: 'TEXT', segmento: 'TEXT', tags: 'TEXT' },
  assinaturas: { descricao: 'TEXT', inicio: 'TEXT', fim: 'TEXT' },
  usuarios: { senha_provisoria: 'INTEGER NOT NULL DEFAULT 0', provisoria_expira: 'TEXT', telefone: 'TEXT', totp_segredo: 'TEXT', totp_pendente: 'TEXT', totp_ativo: 'INTEGER NOT NULL DEFAULT 0' },
  sessoes: { ultimo_uso: 'TEXT', user_agent: 'TEXT', ip: 'TEXT' },
  marca_arquivos: { conteudo: 'BYTEA' },
};
export async function migrar(db) {
  for (const [tabela, cols] of Object.entries(MIGRACOES))
    for (const [col, tipo] of Object.entries(cols)) await db.exec(`ALTER TABLE ${tabela} ADD COLUMN IF NOT EXISTS ${col} ${tipo}`);
}

/** Colunas de uma tabela (para conferência). */
export async function colunas(db, tabela) {
  return (await db.prepare(`SELECT column_name AS name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ?`).all(tabela)).map((c) => c.name);
}

const DEFAULTS = (() => {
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
    agencia_nome: 'Estúdio Piatã',
    caixa_inicial: '0',
    agencia_cor: '#2340F5',
    agencia_logo: '',
  };
  return defaults;
})();

export const ESQUEMA = `
CREATE TABLE IF NOT EXISTS clientes (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    nome TEXT NOT NULL,
    telefone TEXT NOT NULL,
    email TEXT,
    documento TEXT,
    origem TEXT DEFAULT 'manual',
    id_externo TEXT,
    observacoes TEXT,
    ativo INTEGER NOT NULL DEFAULT 1,
    criado_em TEXT NOT NULL DEFAULT (${AGORA}),
    UNIQUE(origem, id_externo)
  );
  CREATE TABLE IF NOT EXISTS planos (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    nome TEXT NOT NULL,
    valor DOUBLE PRECISION NOT NULL,
    ciclo TEXT NOT NULL DEFAULT 'mensal', -- mensal|trimestral|semestral|anual
    descricao TEXT,
    ativo INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS assinaturas (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
    plano_id INTEGER NOT NULL REFERENCES planos(id),
    valor DOUBLE PRECISION,                 -- se nulo usa o valor do plano
    dia_vencimento INTEGER NOT NULL,
    proximo_vencimento TEXT NOT NULL, -- YYYY-MM-DD
    status TEXT NOT NULL DEFAULT 'ativa', -- ativa|pausada|cancelada
    cobranca_automatica INTEGER NOT NULL DEFAULT 1,
    criado_em TEXT NOT NULL DEFAULT (${AGORA})
  );
  CREATE TABLE IF NOT EXISTS faturas (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    assinatura_id INTEGER REFERENCES assinaturas(id) ON DELETE CASCADE,
    cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
    descricao TEXT,
    valor DOUBLE PRECISION NOT NULL,
    vencimento TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pendente', -- pendente|paga|cancelada
    pago_em TEXT,
    criado_em TEXT NOT NULL DEFAULT (${AGORA}),
    UNIQUE(assinatura_id, vencimento)
  );
  CREATE TABLE IF NOT EXISTS mensagens (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    fatura_id INTEGER REFERENCES faturas(id) ON DELETE SET NULL,
    cliente_id INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
    gatilho TEXT NOT NULL,      -- ex: antes_3, no_dia, depois_2, manual
    telefone TEXT NOT NULL,
    texto TEXT NOT NULL,
    status TEXT NOT NULL,       -- enviada|erro
    erro TEXT,
    enviado_em TEXT NOT NULL DEFAULT (${AGORA})
  );
  CREATE UNIQUE INDEX IF NOT EXISTS ux_msg_auto ON mensagens(fatura_id, gatilho) WHERE status='enviada' AND gatilho <> 'manual';
  CREATE TABLE IF NOT EXISTS config (chave TEXT PRIMARY KEY, valor TEXT);


  CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    nome TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    senha_hash TEXT NOT NULL,
    papel TEXT NOT NULL DEFAULT 'membro' CHECK (papel IN ('admin','financeiro','membro')),
    cargo TEXT,
    ativo INTEGER NOT NULL DEFAULT 1,
    criado_em TEXT NOT NULL DEFAULT (${AGORA})
  );
  CREATE TABLE IF NOT EXISTS setores (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    nome TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE
  );
  CREATE TABLE IF NOT EXISTS usuario_setores (
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    setor_id INTEGER NOT NULL REFERENCES setores(id) ON DELETE CASCADE,
    PRIMARY KEY (usuario_id, setor_id)
  );
  CREATE TABLE IF NOT EXISTS sessoes (
    token_hash TEXT PRIMARY KEY,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    expira_em TEXT NOT NULL,
    criado_em TEXT NOT NULL DEFAULT (${AGORA})
  );

  CREATE TABLE IF NOT EXISTS fornecedores (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    nome TEXT NOT NULL,
    tipo TEXT NOT NULL DEFAULT 'fornecedor', -- fornecedor|freela|ferramenta|governo
    documento TEXT, contato TEXT, telefone TEXT, email TEXT, pix TEXT, observacoes TEXT,
    criado_em TEXT NOT NULL DEFAULT (${AGORA})
  );
  CREATE TABLE IF NOT EXISTS contas_pagar (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    descricao TEXT NOT NULL,
    fornecedor_id INTEGER REFERENCES fornecedores(id) ON DELETE SET NULL,
    categoria TEXT NOT NULL DEFAULT 'outros',
    valor DOUBLE PRECISION NOT NULL,
    vencimento TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pendente', -- pendente|paga|cancelada
    pago_em TEXT,
    recorrente INTEGER NOT NULL DEFAULT 0,
    serie_id INTEGER, -- 1ª conta da série recorrente
    observacoes TEXT,
    criado_em TEXT NOT NULL DEFAULT (${AGORA})
  );
  CREATE UNIQUE INDEX IF NOT EXISTS ux_conta_serie ON contas_pagar(serie_id, vencimento) WHERE serie_id IS NOT NULL;

  CREATE TABLE IF NOT EXISTS projetos (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    nome TEXT NOT NULL,
    cliente_id INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
    descricao TEXT,
    status TEXT NOT NULL DEFAULT 'andamento', -- planejamento|andamento|pausado|concluido
    prazo TEXT,
    responsavel_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    setor_id INTEGER REFERENCES setores(id) ON DELETE SET NULL,
    criado_em TEXT NOT NULL DEFAULT (${AGORA})
  );
  CREATE TABLE IF NOT EXISTS colunas (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    projeto_id INTEGER NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
    nome TEXT NOT NULL,
    ordem INTEGER NOT NULL DEFAULT 0,
    concluida INTEGER NOT NULL DEFAULT 0 -- cartões aqui contam como entregues
  );
  CREATE TABLE IF NOT EXISTS cartoes (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    projeto_id INTEGER NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
    coluna_id INTEGER NOT NULL REFERENCES colunas(id) ON DELETE CASCADE,
    titulo TEXT NOT NULL,
    descricao TEXT,
    prazo TEXT,
    etiquetas TEXT,
    ordem DOUBLE PRECISION NOT NULL DEFAULT 0,
    criado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    criado_em TEXT NOT NULL DEFAULT (${AGORA}),
    atualizado_em TEXT NOT NULL DEFAULT (${AGORA})
  );
  CREATE TABLE IF NOT EXISTS cartao_responsaveis (
    cartao_id INTEGER NOT NULL REFERENCES cartoes(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    PRIMARY KEY (cartao_id, usuario_id)
  );
  CREATE TABLE IF NOT EXISTS checklist (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    cartao_id INTEGER NOT NULL REFERENCES cartoes(id) ON DELETE CASCADE,
    texto TEXT NOT NULL,
    feito INTEGER NOT NULL DEFAULT 0,
    ordem INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS comentarios (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    cartao_id INTEGER NOT NULL REFERENCES cartoes(id) ON DELETE CASCADE,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    texto TEXT NOT NULL,
    criado_em TEXT NOT NULL DEFAULT (${AGORA})
  );

  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    nome TEXT NOT NULL,
    contato TEXT, telefone TEXT, email TEXT, segmento TEXT, origem TEXT,
    etapa TEXT NOT NULL DEFAULT 'novo', -- novo|contato|proposta|negociacao|ganho|perdido
    valor_estimado DOUBLE PRECISION,
    responsavel_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    observacoes TEXT,
    motivo_perda TEXT,
    ordem DOUBLE PRECISION NOT NULL DEFAULT 0,
    cliente_id INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
    criado_em TEXT NOT NULL DEFAULT (${AGORA}),
    atualizado_em TEXT NOT NULL DEFAULT (${AGORA})
  );
  CREATE TABLE IF NOT EXISTS propostas (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    titulo TEXT NOT NULL,
    validade TEXT,
    status TEXT NOT NULL DEFAULT 'rascunho', -- rascunho|enviada|ganha|perdida
    observacoes TEXT,
    criado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    convertida_em TEXT,
    criado_em TEXT NOT NULL DEFAULT (${AGORA})
  );
  CREATE TABLE IF NOT EXISTS proposta_itens (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    proposta_id INTEGER NOT NULL REFERENCES propostas(id) ON DELETE CASCADE,
    plano_id INTEGER REFERENCES planos(id) ON DELETE SET NULL,
    descricao TEXT NOT NULL,
    quantidade DOUBLE PRECISION NOT NULL DEFAULT 1,
    valor_unit DOUBLE PRECISION NOT NULL DEFAULT 0,
    recorrente INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS canais (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    tipo TEXT NOT NULL, -- setor|grupo|dm
    nome TEXT,
    descricao TEXT,
    setor_id INTEGER REFERENCES setores(id) ON DELETE CASCADE,
    todos INTEGER NOT NULL DEFAULT 0, -- grupo aberto a toda a equipe
    dm_chave TEXT UNIQUE, -- "menorId:maiorId"
    criado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    criado_em TEXT NOT NULL DEFAULT (${AGORA})
  );
  CREATE TABLE IF NOT EXISTS canal_membros (
    canal_id INTEGER NOT NULL REFERENCES canais(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    PRIMARY KEY (canal_id, usuario_id)
  );
  CREATE TABLE IF NOT EXISTS chat_mensagens (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    canal_id INTEGER NOT NULL REFERENCES canais(id) ON DELETE CASCADE,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    texto TEXT NOT NULL,
    mencoes TEXT, -- ",3,7," ids mencionados
    criado_em TEXT NOT NULL DEFAULT (${AGORA})
  );
  CREATE INDEX IF NOT EXISTS ix_chat_canal ON chat_mensagens(canal_id, id);
  CREATE TABLE IF NOT EXISTS chat_leituras (
    canal_id INTEGER NOT NULL REFERENCES canais(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    ultima_lida INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (canal_id, usuario_id)
  );

  -- Marca do cliente (ou do projeto, quando é interno): briefing, cores, fontes e arquivos.
  CREATE TABLE IF NOT EXISTS codigos_recuperacao (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    codigo_hash TEXT NOT NULL,
    usado_em TEXT
  );
  CREATE TABLE IF NOT EXISTS atividades (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    acao TEXT NOT NULL,
    entidade TEXT,
    entidade_id INTEGER,
    resumo TEXT,
    ip TEXT,
    criado_em TEXT NOT NULL DEFAULT (${AGORA})
  );
  CREATE TABLE IF NOT EXISTS marcas (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    cliente_id INTEGER UNIQUE REFERENCES clientes(id) ON DELETE CASCADE,
    projeto_id INTEGER UNIQUE REFERENCES projetos(id) ON DELETE CASCADE,
    sobre TEXT, segmento TEXT, publico TEXT, tom TEXT, site TEXT, instagram TEXT,
    cores TEXT, fontes TEXT, observacoes TEXT,
    atualizado_em TEXT NOT NULL DEFAULT (${AGORA})
  );
  CREATE TABLE IF NOT EXISTS marca_arquivos (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    marca_id INTEGER NOT NULL REFERENCES marcas(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL DEFAULT 'outro', -- logo|manual|referencia|outro
    nome TEXT NOT NULL, mime TEXT NOT NULL, tamanho INTEGER NOT NULL, arquivo TEXT NOT NULL,
    enviado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    criado_em TEXT NOT NULL DEFAULT (${AGORA})
  );

  CREATE INDEX IF NOT EXISTS idx_atividades_data ON atividades (criado_em);
  CREATE TABLE IF NOT EXISTS login_desafios (token TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, expira BIGINT NOT NULL);
  CREATE UNIQUE INDEX IF NOT EXISTS ux_usuarios_email ON usuarios (lower(email));
`;

/** Retenção do registro de atividade: 180 dias. */
export async function podarAtividades(db) {
  return (await db.prepare(`DELETE FROM atividades WHERE criado_em < datetime('now','localtime','-180 days')`).run()).changes;
}

export async function getConfig(db, chave) {
  return (await db.prepare('SELECT valor FROM config WHERE chave=?').get(chave))?.valor;
}
export async function setConfig(db, chave, valor) {
  await db.prepare('INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor=excluded.valor').run(chave, String(valor));
}

/** await tx(db, async () => {...}) — transação; as consultas dentro dela usam a mesma conexão. */
export function tx(db, fn) { return db.tx(fn); }
