/** Banco do robô do Instagram (Neon "piata"). Separado do SQLite do ERP e dos bancos dos clientes. */
import { neon } from '@neondatabase/serverless';

let _sql = null;
let _pronto = null;

export function sql() {
  if (!_sql) {
    const url = process.env.PIATA_DATABASE_URL;
    if (!url) throw new Error('PIATA_DATABASE_URL não configurada');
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
    fluxo text,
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
  await q`CREATE TABLE IF NOT EXISTS leads_instagram (
    id bigserial PRIMARY KEY,
    fluxo text NOT NULL,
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
    ref_externa text,
    dados jsonb NOT NULL DEFAULT '{}'::jsonb,
    ig_conta_id text,
    ig_sender_id text,
    erro text,
    criado_em timestamptz NOT NULL DEFAULT now())`;
  await q`CREATE INDEX IF NOT EXISTS leads_instagram_email ON leads_instagram (lower(email_dono))`;
}
