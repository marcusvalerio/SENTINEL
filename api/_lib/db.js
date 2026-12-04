/** Banco do bot (Neon/Postgres). Separado do SQLite do ERP. */
import { neon } from '@neondatabase/serverless';

let _sql = null;
let _pronto = null;

export function sql() {
  if (!_sql) {
    const url = process.env.CORTEX_DATABASE_URL;
    if (!url) throw new Error('CORTEX_DATABASE_URL não configurada');
    _sql = neon(url);
  }
  return _sql;
}

/** Cria as tabelas na primeira chamada de cada instância (idempotente). */
export function prontoBanco() {
  if (!_pronto) _pronto = criarTabelas().catch((e) => { _pronto = null; throw e; });
  return _pronto;
}

async function criarTabelas() {
  const q = sql();
  await q`CREATE TABLE IF NOT EXISTS ig_contas (
    ig_user_id text PRIMARY KEY,
    username text,
    token_cifrado text NOT NULL,
    token_expira_em timestamptz,
    fluxo text NOT NULL DEFAULT 'cortex',
    ativo boolean NOT NULL DEFAULT true,
    criado_em timestamptz NOT NULL DEFAULT now(),
    atualizado_em timestamptz NOT NULL DEFAULT now())`;
  await q`CREATE TABLE IF NOT EXISTS ig_conversas (
    ig_conta_id text NOT NULL,
    sender_id text NOT NULL,
    fluxo text NOT NULL,
    etapa text,
    dados jsonb NOT NULL DEFAULT '{}'::jsonb,
    atualizado_em timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (ig_conta_id, sender_id))`;
  await q`CREATE TABLE IF NOT EXISTS ig_mensagens_processadas (
    mid text PRIMARY KEY,
    recebido_em timestamptz NOT NULL DEFAULT now())`;
  await q`CREATE TABLE IF NOT EXISTS cortex_barbearias (
    id text PRIMARY KEY,
    nome text NOT NULL,
    dono_nome text NOT NULL,
    email_dono text NOT NULL,
    whatsapp text NOT NULL,
    num_barbeiros integer NOT NULL CHECK (num_barbeiros >= 1),
    instagram_username text,
    plano text NOT NULL CHECK (plano IN ('BASIC','PRO')),
    trial_ate timestamptz NOT NULL,
    status text NOT NULL DEFAULT 'trial',
    criado_em timestamptz NOT NULL DEFAULT now())`;
  await q`CREATE UNIQUE INDEX IF NOT EXISTS cortex_barbearias_email ON cortex_barbearias (lower(email_dono))`;
  await q`CREATE UNIQUE INDEX IF NOT EXISTS cortex_barbearias_insta ON cortex_barbearias (lower(instagram_username)) WHERE instagram_username IS NOT NULL`;
  await q`CREATE TABLE IF NOT EXISTS cortex_leads (
    id bigserial PRIMARY KEY,
    nome text,
    nome_barbearia text,
    email_dono text,
    whatsapp text,
    qtd_barbeiros integer,
    instagram_username text,
    data_dm timestamptz,
    plano_inicial text,
    status text NOT NULL,
    origem text NOT NULL DEFAULT 'instagram_dm',
    barbearia_id text REFERENCES cortex_barbearias(id),
    ig_conta_id text,
    ig_sender_id text,
    erro text,
    criado_em timestamptz NOT NULL DEFAULT now())`;
}
