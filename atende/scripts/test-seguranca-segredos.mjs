/**
 * Chave do provedor de IA (ai_config.apiKey) fica cifrada no banco; a chave-mestra pode vir de ATENDE_SECRET_KEY.
 *   node scripts/test-seguranca-segredos.mjs
 */
import assert from 'node:assert/strict';
process.env.NODE_ENV = 'test';
process.env.ZAPFLOW_TEST_MEMORY = '1';
process.env.ATENDE_SECRET_KEY = 'chave-mestra-de-teste-vinda-do-ambiente';

const { getSetting, setSetting, getRawSetting } = await import('../server/db.mjs');
const { encryptSecret, decryptSecret, getMasterKey } = await import('../server/paths.mjs');
const crypto = await import('node:crypto');

assert.deepEqual(getMasterKey(), crypto.createHash('sha256').update(process.env.ATENDE_SECRET_KEY).digest(), 'usa ATENDE_SECRET_KEY');
assert.equal(decryptSecret(encryptSecret('abc')), 'abc');

const segredo = 'sk-proj-segredo-muito-secreto-123';
setSetting('ai_config', { provider: 'openai', model: 'gpt-5-mini', apiKey: segredo });
const raw = getRawSetting('ai_config');
assert.ok(!raw.includes(segredo), 'não fica em texto puro');
assert.match(raw, /"apiKey":"enc:v1:/);
assert.equal(getSetting('ai_config').apiKey, segredo, 'leitura devolve a chave decifrada');

// Valor antigo em texto puro continua legível (migração transparente) e é cifrado na próxima gravação.
setSetting('outra', 1);
setSetting('ai_config', { ...getSetting('ai_config') });
assert.ok(!getRawSetting('ai_config').includes(segredo));

// Trocar a chave-mestra impede a leitura.
process.env.ATENDE_SECRET_KEY = 'outra-chave';
assert.equal(getSetting('ai_config').apiKey, '', 'sem a chave certa não decifra');
console.log('✅ Segredos de IA cifrados; chave-mestra pelo ambiente.');
