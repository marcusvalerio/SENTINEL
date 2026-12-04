import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = process.env.DATA_DIR || './data';
fs.mkdirSync(DATA_DIR, { recursive: true });

/** Banco: piata.db (bancos antigos "sentinel.db" continuam sendo usados se existirem). */
export function arquivoPadrao() {
  const antigo = path.join(DATA_DIR, 'sentinel.db'); const novo = path.join(DATA_DIR, 'piata.db');
  return fs.existsSync(antigo) && !fs.existsSync(novo) ? antigo : novo;
}
export function openDb(file = arquivoPadrao()) {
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
    agencia_nome: 'Estúdio Piatã',
    caixa_inicial: '0',
    agencia_cor: '#2340F5',
    agencia_logo: '',
  };
  const ins = db.prepare('INSERT OR IGNORE INTO config (chave, valor) VALUES (?, ?)');
  for (const [k, v] of Object.entries(defaults)) ins.run(k, v);
  migrar(db);
  db.exec(ESQUEMA_V2);
  migrar(db);
  db.exec('CREATE INDEX IF NOT EXISTS idx_atividades_data ON atividades (criado_em)');
  podarAtividades(db);
  return db;
}

/** Colunas adicionadas depois da v1 — idempotente (só cria o que falta). */
export const MIGRACOES = {
  clientes: { contato: 'TEXT', segmento: 'TEXT', tags: 'TEXT' },
  assinaturas: { descricao: 'TEXT', inicio: 'TEXT', fim: 'TEXT' },
  usuarios: { senha_provisoria: 'INTEGER NOT NULL DEFAULT 0', provisoria_expira: 'TEXT', telefone: 'TEXT', totp_segredo: 'TEXT', totp_pendente: 'TEXT', totp_ativo: 'INTEGER NOT NULL DEFAULT 0' },
  sessoes: { ultimo_uso: 'TEXT', user_agent: 'TEXT', ip: 'TEXT' },
};
export function migrar(db) {
  for (const [tabela, cols] of Object.entries(MIGRACOES)) {
    const tem = new Set(db.prepare(`PRAGMA table_info(${tabela})`).all().map((c) => c.name));
    if (!tem.size) continue; // tabela ainda não criada (criada pelo esquema v2 e migrada na 2ª passada)
    for (const [col, tipo] of Object.entries(cols)) if (!tem.has(col)) db.exec(`ALTER TABLE ${tabela} ADD COLUMN ${col} ${tipo}`);
  }
}

/** Módulos do ERP (v2). Tudo CREATE IF NOT EXISTS — rodar de novo é seguro. */
export const ESQUEMA_V2 = `
  CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    senha_hash TEXT NOT NULL,
    papel TEXT NOT NULL DEFAULT 'membro' CHECK (papel IN ('admin','financeiro','membro')),
    cargo TEXT,
    ativo INTEGER NOT NULL DEFAULT 1,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE TABLE IF NOT EXISTS setores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS fornecedores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    tipo TEXT NOT NULL DEFAULT 'fornecedor', -- fornecedor|freela|ferramenta|governo
    documento TEXT, contato TEXT, telefone TEXT, email TEXT, pix TEXT, observacoes TEXT,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE TABLE IF NOT EXISTS contas_pagar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    descricao TEXT NOT NULL,
    fornecedor_id INTEGER REFERENCES fornecedores(id) ON DELETE SET NULL,
    categoria TEXT NOT NULL DEFAULT 'outros',
    valor REAL NOT NULL,
    vencimento TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pendente', -- pendente|paga|cancelada
    pago_em TEXT,
    recorrente INTEGER NOT NULL DEFAULT 0,
    serie_id INTEGER, -- 1ª conta da série recorrente
    observacoes TEXT,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE UNIQUE INDEX IF NOT EXISTS ux_conta_serie ON contas_pagar(serie_id, vencimento) WHERE serie_id IS NOT NULL;

  CREATE TABLE IF NOT EXISTS projetos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    cliente_id INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
    descricao TEXT,
    status TEXT NOT NULL DEFAULT 'andamento', -- planejamento|andamento|pausado|concluido
    prazo TEXT,
    responsavel_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    setor_id INTEGER REFERENCES setores(id) ON DELETE SET NULL,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE TABLE IF NOT EXISTS colunas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    projeto_id INTEGER NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
    nome TEXT NOT NULL,
    ordem INTEGER NOT NULL DEFAULT 0,
    concluida INTEGER NOT NULL DEFAULT 0 -- cartões aqui contam como entregues
  );
  CREATE TABLE IF NOT EXISTS cartoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    projeto_id INTEGER NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
    coluna_id INTEGER NOT NULL REFERENCES colunas(id) ON DELETE CASCADE,
    titulo TEXT NOT NULL,
    descricao TEXT,
    prazo TEXT,
    etiquetas TEXT,
    ordem REAL NOT NULL DEFAULT 0,
    criado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    atualizado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE TABLE IF NOT EXISTS cartao_responsaveis (
    cartao_id INTEGER NOT NULL REFERENCES cartoes(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    PRIMARY KEY (cartao_id, usuario_id)
  );
  CREATE TABLE IF NOT EXISTS checklist (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cartao_id INTEGER NOT NULL REFERENCES cartoes(id) ON DELETE CASCADE,
    texto TEXT NOT NULL,
    feito INTEGER NOT NULL DEFAULT 0,
    ordem INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS comentarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cartao_id INTEGER NOT NULL REFERENCES cartoes(id) ON DELETE CASCADE,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    texto TEXT NOT NULL,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    contato TEXT, telefone TEXT, email TEXT, segmento TEXT, origem TEXT,
    etapa TEXT NOT NULL DEFAULT 'novo', -- novo|contato|proposta|negociacao|ganho|perdido
    valor_estimado REAL,
    responsavel_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    observacoes TEXT,
    motivo_perda TEXT,
    ordem REAL NOT NULL DEFAULT 0,
    cliente_id INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    atualizado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE TABLE IF NOT EXISTS propostas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    titulo TEXT NOT NULL,
    validade TEXT,
    status TEXT NOT NULL DEFAULT 'rascunho', -- rascunho|enviada|ganha|perdida
    observacoes TEXT,
    criado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    convertida_em TEXT,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE TABLE IF NOT EXISTS proposta_itens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    proposta_id INTEGER NOT NULL REFERENCES propostas(id) ON DELETE CASCADE,
    plano_id INTEGER REFERENCES planos(id) ON DELETE SET NULL,
    descricao TEXT NOT NULL,
    quantidade REAL NOT NULL DEFAULT 1,
    valor_unit REAL NOT NULL DEFAULT 0,
    recorrente INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS canais (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo TEXT NOT NULL, -- setor|grupo|dm
    nome TEXT,
    descricao TEXT,
    setor_id INTEGER REFERENCES setores(id) ON DELETE CASCADE,
    todos INTEGER NOT NULL DEFAULT 0, -- grupo aberto a toda a equipe
    dm_chave TEXT UNIQUE, -- "menorId:maiorId"
    criado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE TABLE IF NOT EXISTS canal_membros (
    canal_id INTEGER NOT NULL REFERENCES canais(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    PRIMARY KEY (canal_id, usuario_id)
  );
  CREATE TABLE IF NOT EXISTS chat_mensagens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    canal_id INTEGER NOT NULL REFERENCES canais(id) ON DELETE CASCADE,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    texto TEXT NOT NULL,
    mencoes TEXT, -- ",3,7," ids mencionados
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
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
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    codigo_hash TEXT NOT NULL,
    usado_em TEXT
  );
  CREATE TABLE IF NOT EXISTS atividades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    acao TEXT NOT NULL,
    entidade TEXT,
    entidade_id INTEGER,
    resumo TEXT,
    ip TEXT,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE TABLE IF NOT EXISTS marcas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente_id INTEGER UNIQUE REFERENCES clientes(id) ON DELETE CASCADE,
    projeto_id INTEGER UNIQUE REFERENCES projetos(id) ON DELETE CASCADE,
    sobre TEXT, segmento TEXT, publico TEXT, tom TEXT, site TEXT, instagram TEXT,
    cores TEXT, fontes TEXT, observacoes TEXT,
    atualizado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE TABLE IF NOT EXISTS marca_arquivos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    marca_id INTEGER NOT NULL REFERENCES marcas(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL DEFAULT 'outro', -- logo|manual|referencia|outro
    nome TEXT NOT NULL, mime TEXT NOT NULL, tamanho INTEGER NOT NULL, arquivo TEXT NOT NULL,
    enviado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
`;

/** Retenção do registro de atividade: 180 dias. */
export function podarAtividades(db) {
  return db.prepare(`DELETE FROM atividades WHERE criado_em < datetime('now','localtime','-180 days')`).run().changes;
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
