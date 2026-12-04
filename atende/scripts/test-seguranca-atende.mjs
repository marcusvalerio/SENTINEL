/**
 * Correções de segurança da Fase 0 do Piatã Atende:
 * token de instalação, escopos das chaves /api/v1, chave de IA cifrada,
 * limite de login por conta, webhook por header e assinatura obrigatória da Meta, DATA_DIR.
 *   node scripts/test-seguranca-atende.mjs
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startTestServer } from './lib/servidor-de-teste.mjs';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'atende-teste-'));
// Sem ATENDE_SETUP_TOKEN: o token é gerado e salvo em DATA_DIR/setup-token.
const { api, base, stop, admin } = await startTestServer({ setup: false, env: { ATENDE_SETUP_TOKEN: '', DATA_DIR: dataDir } });
try {
  // 1) Token de instalação
  const status = (await api('/api/auth/status')).json;
  assert.equal(status.initialized, false);
  assert.equal(status.setupTokenRequired, true);
  const tokenFile = path.join(dataDir, 'setup-token');
  assert.ok(fs.existsSync(tokenFile), 'DATA_DIR é respeitado e o token fica salvo lá');
  const setupToken = fs.readFileSync(tokenFile, 'utf8').trim();
  assert.equal((await api('/api/auth/setup', { method: 'POST', body: admin })).status, 403, 'sem token: recusado');
  assert.equal((await api('/api/auth/setup', { method: 'POST', body: { ...admin, setupToken: 'errado' } })).status, 403, 'token errado: recusado');
  assert.equal((await api('/api/auth/status')).json.initialized, false, 'nenhuma conta criada');
  const ok = await api('/api/auth/setup', { method: 'POST', body: { ...admin, setupToken } });
  assert.equal(ok.status, 200, 'com o token: admin criado');
  assert.ok(!fs.existsSync(tokenFile), 'token apagado depois do uso');

  // 2) Escopos das chaves /api/v1
  const leitura = (await api('/api/system/keys', { method: 'POST', body: { name: 'só leitura' } })).json;
  assert.equal(leitura.record.scopes, 'read', 'chave nova é somente leitura por padrão');
  const escrita = (await api('/api/system/keys', { method: 'POST', body: { name: 'escrita', scopes: ['read', 'write'] } })).json;
  assert.equal(escrita.record.scopes, 'read,write');
  const v1 = (key, method) => fetch(`${base}/api/v1/contacts`, { method, headers: { Authorization: `Bearer ${key}` } });
  assert.equal((await v1(leitura.key, 'GET')).status, 200, 'leitura liberada');
  assert.equal((await v1(leitura.key, 'POST')).status, 403, 'escrita bloqueada para chave de leitura');
  assert.notEqual((await v1(escrita.key, 'POST')).status, 403, 'chave com escrita passa pelo escopo');

  // 3) Chave de IA (a cifragem é conferida em test-seguranca-segredos.mjs)
  const ia = await api('/api/settings/ai', { method: 'POST', body: { provider: 'openai', apiKey: 'sk-teste-123' } });
  assert.equal(ia.json.hasKey, true);

  // 4) Webhook: header X-Atende-Token; com App Secret, payload da Meta exige assinatura
  const { token } = (await api('/api/whatsapp/webhook-info')).json;
  const hook = (body, headers = {}) =>
    fetch(`${base}/api/whatsapp/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  assert.equal((await hook({ phone: '5566900000090', body: 'oi' }, { 'X-Atende-Token': token })).status, 200, 'token pelo header X-Atende-Token');
  await api('/api/system/connections/whatsapp/meta', {
    method: 'POST',
    body: { fields: { phoneNumberId: '123', token: 'EAAteste', verifyToken: 'v', appSecret: 'segredo-do-app' }, activate: false },
  });
  const meta = { entry: [{ changes: [{ value: { messages: [{ id: 'wamid.X', from: '5566900000091', text: { body: 'oi' } }] } }] }] };
  assert.equal((await hook(meta, { 'X-Atende-Token': token })).status, 401, 'payload Meta sem assinatura é recusado mesmo com token');
  const rawMeta = JSON.stringify(meta);
  const sig = 'sha256=' + crypto.createHmac('sha256', 'segredo-do-app').update(rawMeta).digest('hex');
  const assinado = await fetch(`${base}/api/whatsapp/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': sig }, body: rawMeta });
  assert.equal(assinado.status, 200, 'payload Meta assinado é aceito');

  // 5) Limite de login por conta (trocar de IP não ajuda: aqui todas vêm do mesmo, então conferimos a mensagem da conta)
  const login = (email, password) =>
    fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  for (let i = 0; i < 5; i += 1) assert.equal((await login(admin.email, 'SenhaErrada1')).status, 401);
  const bloqueado = await login(admin.email, admin.password);
  assert.equal(bloqueado.status, 429, 'conta bloqueada após 5 falhas, mesmo com a senha certa');
  assert.match((await bloqueado.json()).error, /conta/);

  console.log('✅ Segurança da Fase 0 do Piatã Atende.');
} finally {
  stop();
  fs.rmSync(dataDir, { recursive: true, force: true });
}

// 6) Módulos desligados por padrão (sem ATENDE_MODULES) respondem 404 e aparecem como false.
{
  const s = await startTestServer({ env: { ATENDE_MODULES: '' } });
  try {
    const mods = (await s.api('/api/settings/modules')).json.modules;
    assert.equal(mods.propostas, false);
    assert.equal(mods.financeiro, false);
    assert.equal(mods.pix, true);
    assert.equal(mods.inbox, true);
    assert.equal((await s.api('/api/proposals', { method: 'POST', body: {} })).status, 404, 'rota de propostas escondida');
    assert.equal((await s.api('/api/tracking/v3/overview')).status, 404, 'rastreamento escondido');
    const on = await s.api('/api/settings/modules', { method: 'PUT', body: { modules: { propostas: true } } });
    assert.equal(on.json.modules.propostas, true, 'pode ser religado');
    assert.notEqual((await s.api('/api/proposals', { method: 'POST', body: {} })).status, 404);
    console.log('✅ Módulos com feature flag.');
  } finally {
    s.stop();
  }
}
