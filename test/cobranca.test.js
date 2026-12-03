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

test('migrações são idempotentes e preservam dados antigos', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { migrar, MIGRACOES } = await import('../src/db.js');
  const file = `/tmp/sentinel-test/legado-${process.pid}.db`;
  const fs = await import('node:fs'); fs.mkdirSync('/tmp/sentinel-test', { recursive: true }); fs.rmSync(file, { force: true });
  // banco da v1, sem as colunas novas
  const velho = new DatabaseSync(file);
  velho.exec(`CREATE TABLE clientes (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, telefone TEXT NOT NULL, email TEXT, documento TEXT,
    origem TEXT DEFAULT 'manual', id_externo TEXT, observacoes TEXT, ativo INTEGER NOT NULL DEFAULT 1, criado_em TEXT);
    CREATE TABLE assinaturas (id INTEGER PRIMARY KEY, cliente_id INTEGER, plano_id INTEGER, valor REAL, dia_vencimento INTEGER NOT NULL,
    proximo_vencimento TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ativa', cobranca_automatica INTEGER NOT NULL DEFAULT 1, criado_em TEXT);
    INSERT INTO clientes (nome, telefone) VALUES ('Padaria Sol', '5511999990000');`);
  velho.close();
  const db = openDb(file);
  migrar(db); migrar(db); // rodar de novo não quebra
  for (const [t, cols] of Object.entries(MIGRACOES)) {
    const tem = db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
    for (const c of Object.keys(cols)) assert.ok(tem.includes(c), `${t}.${c}`);
  }
  assert.equal(db.prepare('SELECT nome FROM clientes').get().nome, 'Padaria Sol');
  db.close(); openDb(file).close(); // reabrir também é seguro
});

test('variáveis {agencia} {empresa} {contato} e fim do contrato', async () => {
  const { montarMensagem } = await import('../src/cobranca.js');
  const { setConfig } = await import('../src/db.js');
  const db = openDb(':memory:');
  setConfig(db, 'agencia_nome', 'Estúdio Norte');
  const f = { cliente_nome: 'Café Aurora', contato: 'Marina Lopes', descricao: 'Gestão de redes', valor: 1800, vencimento: '2026-12-10' };
  const t = montarMensagem(db, f, '{contato}|{nome}|{empresa}|{agencia}|{plano}|{valor}', '2026-12-10');
  assert.equal(t, 'Marina|Marina|Café Aurora|Estúdio Norte|Gestão de redes|R$ 1.800,00');
  // sem contato cai no primeiro nome do cliente (compatível com a v1)
  assert.match(montarMensagem(db, { ...f, contato: null }, '{contato}'), /^Café$/);
  // mensagens padrão usam as novas variáveis e não têm emojis
  const regua = JSON.parse(db.prepare(`SELECT valor FROM config WHERE chave='regua'`).get().valor);
  for (const e of regua) { assert.match(e.texto, /\{agencia\}/); assert.doesNotMatch(e.texto, /\p{Extended_Pictographic}/u); }
  // contrato com fim: não gera faturas depois da data de término
  db.prepare(`INSERT INTO clientes (nome, telefone) VALUES ('Café Aurora','5511999998888')`).run();
  db.prepare(`INSERT INTO planos (nome, valor) VALUES ('Fee mensal', 3000)`).run();
  db.prepare(`INSERT INTO assinaturas (cliente_id, plano_id, dia_vencimento, proximo_vencimento, descricao, fim) VALUES (1,1,5,'2026-10-05','Fee — campanha verão','2026-11-30')`).run();
  assert.equal(gerarFaturas(db, '2026-12-20'), 2);
  assert.deepEqual(db.prepare('SELECT descricao d FROM faturas').all().map((x) => x.d), ['Fee — campanha verão', 'Fee — campanha verão']);
});

test('meses6 do painel', async () => {
  const { meses6 } = await import('../src/api.js');
  assert.deepEqual(meses6('2026-02-15'), ['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02']);
});

test('primeiro nome ignora pronome de tratamento', async () => {
  const { primeiro } = await import('../src/cobranca.js');
  assert.equal(primeiro('Dr. Paulo Arantes'), 'Paulo');
  assert.equal(primeiro('Marina Lopes'), 'Marina');
  assert.equal(primeiro(''), '');
});
