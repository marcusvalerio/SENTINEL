import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.DATA_DIR = '/tmp/sentinel-test';
const { openDb } = await import('../src/db.js');
const { gerarFaturas, pendentesDeEnvio, rodarCobranca } = await import('../src/cobranca.js');
const { avancarCiclo, normalizarTelefone, parseCSV } = await import('../src/util.js');

test('utilitários', () => {
  assert.equal(avancarCiclo('2026-01-31', 'mensal', 31), '2026-02-28');
  assert.equal(avancarCiclo('2026-02-28', 'mensal', 31), '2026-03-31');
  assert.equal(avancarCiclo('2026-01-10', 'anual', 10), '2027-01-10');
  assert.equal(normalizarTelefone('(11) 98765-4321'), '5511987654321');
  assert.deepEqual(parseCSV('Nome;Telefone\n"Ana, Silva";11999998888\n'), [{ nome: 'Ana, Silva', telefone: '11999998888' }]);
});

test('régua de cobrança', async () => {
  const db = openDb(':memory:');
  db.prepare(`INSERT INTO clientes (nome, telefone) VALUES ('Ana Souza','5511999998888')`).run();
  db.prepare(`INSERT INTO planos (nome, valor) VALUES ('Pro', 99.9)`).run();
  db.prepare(`INSERT INTO assinaturas (cliente_id, plano_id, dia_vencimento, proximo_vencimento) VALUES (1,1,10,'2026-12-10')`).run();
  assert.equal(gerarFaturas(db, '2026-12-01'), 0);
  assert.equal(gerarFaturas(db, '2026-12-05'), 1);
  assert.equal(db.prepare('SELECT proximo_vencimento p FROM assinaturas').get().p, '2027-01-10');
  assert.equal(pendentesDeEnvio(db, '2026-12-06').length, 0);
  const enviados = [];
  const enviar = async (t, m) => enviados.push([t, m]);
  let r = await rodarCobranca(db, enviar, { ref: '2026-12-07', intervaloMs: 0 });
  assert.equal(r.enviadas, 1); assert.match(enviados[0][1], /Ana.*Pro.*99,90.*10\/12\/2026/s);
  r = await rodarCobranca(db, enviar, { ref: '2026-12-07', intervaloMs: 0 });
  assert.equal(r.enviadas, 0, 'não repete no mesmo dia');
  r = await rodarCobranca(db, enviar, { ref: '2026-12-10', intervaloMs: 0 });
  assert.equal(enviados.at(-1)[1].includes('hoje'), true);
  db.prepare(`UPDATE faturas SET status='paga'`).run();
  r = await rodarCobranca(db, enviar, { ref: '2026-12-12', intervaloMs: 0 });
  assert.equal(r.enviadas, 0, 'fatura paga não é cobrada');
});
