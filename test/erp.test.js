import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
process.env.DATA_DIR = '/tmp/piata-test';
const { openDb } = await import('../src/db.js');
const { criarApp } = await import('../src/app.js');
const { hashSenha, conferirSenha, pode } = await import('../src/auth.js');
const { fluxoCaixa, gerarRecorrencias, resultadoMes, somarMes } = await import('../src/financeiro.js');
const { converterProposta, textoProposta } = await import('../src/routes/comercial.js');
const { criarChat, apelido } = await import('../src/routes/chat.js');
const { hoje } = await import('../src/util.js');

// ---------- cliente HTTP com cookie ----------
let srv, base; const db = await openDb(':memory:');
before(async () => { srv = criarApp(db, { apiKey: 'chave-teste' }).listen(0); await new Promise((r) => srv.once('listening', r)); base = `http://127.0.0.1:${srv.address().port}`; });
after(async () => { srv.closeAllConnections(); srv.close(); await db.close(); });
function sessao() {
  let cookie = '';
  const f = async (metodo, path, body, extra = {}) => {
    const r = await fetch(base + '/api' + path, { method: metodo, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    return { status: r.status, json: await r.json().catch(() => null) };
  };
  f.cookie = () => cookie;
  return f;
}

test('senha com scrypt', () => {
  const h = hashSenha('segredo-forte');
  assert.match(h, /^scrypt\$/);
  assert.ok(conferirSenha('segredo-forte', h));
  assert.ok(!conferirSenha('outra', h));
  assert.ok(!conferirSenha('x', 'lixo'));
});

test('auth: configuração inicial, login, papéis e permissões no servidor', async () => {
  const anon = sessao();
  assert.equal((await anon('GET', '/auth/estado')).json.configurado, false);
  assert.equal((await anon('GET', '/clientes')).status, 401, 'sem sessão não entra');

  const admin = sessao();
  const s = await admin('POST', '/auth/setup', { nome: 'Ana Piatã', email: 'ana@piata.com', senha: 'senha-admin-1' });
  assert.equal(s.status, 201); assert.equal(s.json.papel, 'admin');
  assert.equal((await anon('POST', '/auth/setup', { nome: 'X', email: 'x@x.com', senha: '12345678' })).status, 409, 'setup só uma vez');
  assert.equal((await admin('GET', '/eu')).json.email, 'ana@piata.com');
  assert.ok(admin.cookie().startsWith('piata_sessao='));

  const setores = (await admin('GET', '/setores')).json;
  assert.deepEqual(setores.map((x) => x.nome).sort(), ['Administrativo', 'Comercial', 'Design', 'Financeiro', 'Marketing', 'Social']);
  const sid = (n) => setores.find((x) => x.nome === n).id;
  const m = await admin('POST', '/usuarios', { nome: 'Bruno Design', email: 'bruno@piata.com', senha: 'senha-bruno', papel: 'membro', setores: [sid('Design')] });
  assert.equal(m.status, 201);
  await admin('POST', '/usuarios', { nome: 'Carla Fin', email: 'carla@piata.com', senha: 'senha-carla', papel: 'financeiro', setores: [sid('Financeiro')] });
  assert.equal((await admin('POST', '/usuarios', { nome: 'Curta', email: 'c@piata.com', senha: '123' })).status, 400, 'senha curta');
  assert.equal((await admin('POST', '/usuarios', { nome: 'Dup', email: 'BRUNO@piata.com', senha: '12345678' })).status, 409, 'e-mail único');

  const bruno = sessao();
  assert.equal((await bruno('POST', '/auth/login', { email: 'bruno@piata.com', senha: 'errada' })).status, 401);
  const lg = await bruno('POST', '/auth/login', { email: 'Bruno@Piata.com', senha: 'senha-bruno' });
  assert.equal(lg.status, 200); assert.deepEqual(lg.json.permissoes, { financeiro: false, comercial: false, admin: false });
  // membro: sem financeiro, cobrança, contratos, comercial, gestão de equipe
  for (const p of ['/dashboard', '/faturas', '/assinaturas', '/clientes', '/cobranca/previa', '/contas-pagar', '/financeiro/fluxo', '/leads', '/propostas', '/usuarios'])
    assert.equal((await bruno('GET', p)).status, 403, 'membro bloqueado em ' + p);
  assert.equal((await bruno('POST', '/faturas/1/pagar', {})).status, 403);
  // mas vê projetos, chat, equipe e nomes de clientes
  for (const p of ['/projetos', '/minhas-tarefas', '/chat/canais', '/equipe', '/clientes-nomes', '/inicio']) assert.equal((await bruno('GET', p)).status, 200, p);
  assert.equal((await bruno('GET', '/inicio')).json.financeiro, undefined, 'início do membro sem caixa');

  const carla = sessao();
  await carla('POST', '/auth/login', { email: 'carla@piata.com', senha: 'senha-carla' });
  assert.equal((await carla('GET', '/dashboard')).status, 200);
  assert.equal((await carla('GET', '/contas-pagar')).status, 200);
  assert.equal((await carla('GET', '/usuarios')).status, 403, 'financeiro não gerencia equipe');
  assert.ok((await carla('GET', '/inicio')).json.financeiro);

  // membro do setor Comercial acessa o funil
  const u = (await admin('GET', '/usuarios')).json.find((x) => x.email === 'bruno@piata.com');
  await admin('PUT', '/usuarios/' + u.id, { setores: [sid('Design'), sid('Comercial')] });
  assert.equal((await bruno('GET', '/leads')).status, 200);
  assert.equal((await bruno('GET', '/faturas')).status, 403);

  // x-api-key continua funcionando para integrações
  const integ = await fetch(base + '/api/clientes', { headers: { 'x-api-key': 'chave-teste' } });
  assert.equal(integ.status, 200);
  assert.equal((await fetch(base + '/api/clientes', { headers: { 'x-api-key': 'errada' } })).status, 401);
  // CSRF: alteração com cookie exige JSON
  const form = await fetch(base + '/api/faturas', { method: 'POST', headers: { cookie: carla.cookie(), 'content-type': 'application/x-www-form-urlencoded' }, body: 'a=1' });
  assert.equal(form.status, 415);
  // não pode remover o último admin; desativar derruba a sessão
  const ana = (await admin('GET', '/eu')).json;
  assert.equal((await admin('PUT', '/usuarios/' + ana.id, { papel: 'membro' })).status, 400);
  await admin('PUT', '/usuarios/' + u.id, { ativo: false });
  assert.equal((await bruno('GET', '/projetos')).status, 401);
  // logout
  await carla('POST', '/auth/logout', {});
  assert.equal((await carla('GET', '/eu')).status, 401);
  assert.equal(pode({ papel: 'membro', setores: [] }, 'financeiro'), false);
});

test('financeiro: recorrência, fluxo de caixa e resultado do mês', async () => {
  const d = await openDb(':memory:');
  const ref = '2026-12-15';
  (await d.prepare(`UPDATE config SET valor='10000' WHERE chave='caixa_inicial'`).run());
  (await d.prepare(`INSERT INTO clientes (nome, telefone) VALUES ('Café Aurora','5511999990000')`).run());
  (await d.prepare(`INSERT INTO planos (nome, valor) VALUES ('Gestão de redes', 3000)`).run());
  // recebido em out e nov; dezembro em aberto
  (await d.prepare(`INSERT INTO faturas (cliente_id, descricao, valor, vencimento, status, pago_em) VALUES (1,'Fee',3000,'2026-10-10','paga','2026-10-11'),(1,'Fee',3000,'2026-11-10','paga','2026-11-12'),(1,'Fee',3000,'2026-12-10','pendente',NULL)`).run());
  // contrato ativo: projeta jan e fev
  (await d.prepare(`INSERT INTO assinaturas (cliente_id, plano_id, valor, dia_vencimento, proximo_vencimento) VALUES (1,1,3000,10,'2027-01-10')`).run());
  // despesas: uma paga em nov; ferramenta recorrente desde out
  (await d.prepare(`INSERT INTO contas_pagar (descricao, categoria, valor, vencimento, status, pago_em) VALUES ('Freela motion','freelas',1200,'2026-11-20','paga','2026-11-20')`).run());
  const id = (await d.prepare(`INSERT INTO contas_pagar (descricao, categoria, valor, vencimento, recorrente, status, pago_em) VALUES ('Adobe CC','ferramentas',300,'2026-10-05',1,'paga','2026-10-05')`).run()).lastInsertRowid;
  (await d.prepare('UPDATE contas_pagar SET serie_id=id WHERE id=?').run(id));

  assert.equal(await gerarRecorrencias(d, ref), 3, 'gera nov, dez e jan');
  assert.equal(await gerarRecorrencias(d, ref), 0, 'idempotente');
  assert.equal(somarMes('2026-12', 1), '2027-01');

  const f = await fluxoCaixa(d, { ref, passados: 3, futuros: 3 });
  assert.deepEqual(f.meses.map((m) => m.mes), ['2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03']);
  const [out, nov, dez, jan, fev] = f.meses;
  assert.equal(out.tipo, 'realizado'); assert.equal(out.entradas, 3000); assert.equal(out.saidas, 300);
  assert.equal(out.saldo, 10000 + 3000 - 300);
  assert.equal(nov.saidas, 1200); assert.equal(nov.a_pagar, 0, 'mês passado não tem previsto');
  assert.equal(dez.tipo, 'atual'); assert.equal(dez.a_receber, 3000);
  assert.equal(dez.a_pagar, 600, 'Adobe de nov (vencida) + dez');
  assert.equal(jan.a_receber, 3000, 'contrato projetado'); assert.equal(jan.a_pagar, 300, 'recorrência gerada');
  assert.equal(fev.a_pagar, 300, 'recorrência projetada além do gerado');
  assert.equal(fev.saldo, jan.saldo + 3000 - 300);
  assert.equal(f.saldo_hoje, 10000 + 6000 - 300 - 1200);

  const r = await resultadoMes(d, '2026-11');
  assert.equal(r.receita, 3000); assert.equal(r.despesas, 1200); assert.equal(r.lucro, 1800);
  assert.equal(r.categorias[0].nome, 'Freelas'); assert.equal(Math.round(r.margem * 100), 60);
});

test('comercial: proposta ganha vira cliente + contratos + fatura + projeto', async () => {
  const d = await openDb(':memory:');
  (await d.prepare(`INSERT INTO planos (nome, valor) VALUES ('Gestão de redes', 3200)`).run());
  const lead = (await d.prepare(`INSERT INTO leads (nome, contato, telefone, email, segmento, etapa) VALUES ('Bistrô Lume','Rafa Mota','11 98888-7777','rafa@lume.com','Gastronomia','negociacao')`).run()).lastInsertRowid;
  const p = (await d.prepare(`INSERT INTO propostas (lead_id, titulo, validade) VALUES (?, 'Redes + identidade', '2026-12-31')`).run(lead)).lastInsertRowid;
  (await d.prepare(`INSERT INTO proposta_itens (proposta_id, plano_id, descricao, quantidade, valor_unit, recorrente) VALUES (?,1,'Gestão de redes',1,3200,1),(?,NULL,'Tráfego pago',1,1500,1),(?,NULL,'Identidade visual',1,9000,0)`).run(p, p, p));

  const texto = await textoProposta(d, await d.prepare('SELECT * FROM propostas WHERE id=?').get(p), await d.prepare('SELECT * FROM leads WHERE id=?').get(lead),
    await d.prepare('SELECT *, quantidade*valor_unit total FROM proposta_itens WHERE proposta_id=?').all(p));
  assert.match(texto, /Olá, Rafa!/); assert.match(texto, /Total mensal: \*R\$\s4\.700,00\*/); assert.match(texto, /Identidade visual — R\$\s9\.000,00/);

  const r = await converterProposta(d, p, { dia_vencimento: 15, criar_projeto: true });
  const cli = (await d.prepare('SELECT * FROM clientes WHERE id=?').get(r.cliente_id));
  assert.equal(cli.nome, 'Bistrô Lume'); assert.equal(cli.telefone, '5511988887777'); assert.equal(cli.contato, 'Rafa Mota');
  assert.equal(r.contratos.length, 2); assert.equal(r.faturas.length, 1);
  const subs = (await d.prepare('SELECT a.*, p.nome plano FROM assinaturas a JOIN planos p ON p.id=a.plano_id ORDER BY a.id').all());
  assert.deepEqual(subs.map((s) => [s.plano, s.valor, s.dia_vencimento]), [['Gestão de redes', 3200, 15], ['Tráfego pago', 1500, 15]]);
  assert.ok(await d.prepare(`SELECT 1 FROM faturas WHERE descricao='Identidade visual' AND valor=9000`).get());
  assert.equal((await d.prepare('SELECT etapa FROM leads WHERE id=?').get(lead)).etapa, 'ganho');
  assert.equal((await d.prepare('SELECT status FROM propostas WHERE id=?').get(p)).status, 'ganha');
  const proj = (await d.prepare('SELECT * FROM projetos WHERE id=?').get(r.projeto_id));
  assert.equal(proj.cliente_id, r.cliente_id);
  assert.deepEqual((await d.prepare('SELECT nome FROM colunas WHERE projeto_id=? ORDER BY ordem').all(proj.id)).map((c) => c.nome), ['Briefing', 'Criação', 'Revisão', 'Aprovação do cliente', 'Entregue']);
  await assert.rejects(() => converterProposta(d, p, {}), /já foi convertida/);
  // sem telefone não converte (e nada é gravado)
  const l2 = (await d.prepare(`INSERT INTO leads (nome) VALUES ('Sem Fone')`).run()).lastInsertRowid;
  const p2 = (await d.prepare(`INSERT INTO propostas (lead_id, titulo) VALUES (?, 'X')`).run(l2)).lastInsertRowid;
  (await d.prepare(`INSERT INTO proposta_itens (proposta_id, descricao, valor_unit) VALUES (?,'Post',100)`).run(p2));
  const antes = (await d.prepare('SELECT COUNT(*) n FROM clientes').get()).n;
  await assert.rejects(() => converterProposta(d, p2, {}), /WhatsApp/);
  assert.equal((await d.prepare('SELECT COUNT(*) n FROM clientes').get()).n, antes);
});

test('chat: canais por setor, DMs, menções, não lidas e tempo real (SSE)', async () => {
  // usa o servidor HTTP do primeiro teste (Ana admin, Carla financeiro; Bruno foi desativado)
  const ana = sessao(); await ana('POST', '/auth/login', { email: 'ana@piata.com', senha: 'senha-admin-1' });
  const setores = (await ana('GET', '/setores')).json;
  const social = setores.find((s) => s.nome === 'Social').id; const design = setores.find((s) => s.nome === 'Design').id;
  await ana('POST', '/usuarios', { nome: 'Dani Social', email: 'dani@piata.com', senha: 'senha-dani', setores: [social] });
  await ana('POST', '/usuarios', { nome: 'Edu Design', email: 'edu@piata.com', senha: 'senha-edu', setores: [design] });
  const dani = sessao(); await dani('POST', '/auth/login', { email: 'dani@piata.com', senha: 'senha-dani' });
  const edu = sessao(); await edu('POST', '/auth/login', { email: 'edu@piata.com', senha: 'senha-edu' });

  const canaisDani = (await dani('GET', '/chat/canais')).json;
  const cSocial = canaisDani.find((c) => c.nome === 'social');
  assert.ok(cSocial, 'vê o canal do próprio setor'); assert.ok(canaisDani.find((c) => c.nome === 'geral'));
  assert.ok(!canaisDani.find((c) => c.nome === 'design'), 'não vê canal de outro setor');
  assert.equal((await edu('GET', `/chat/canais/${cSocial.id}/mensagens`)).status, 404, 'fora do setor não lê');
  assert.equal((await edu('POST', `/chat/canais/${cSocial.id}/mensagens`, { texto: 'oi' })).status, 404, 'fora do setor não escreve');

  // SSE: Edu abre o stream e recebe a DM da Dani em tempo real
  const ctrl = new AbortController();
  const resp = await fetch(base + '/api/chat/stream', { headers: { cookie: edu.cookie() }, signal: ctrl.signal });
  assert.equal(resp.headers.get('content-type').split(';')[0], 'text/event-stream');
  const leitor = resp.body.getReader(); const dec = new TextDecoder(); let buf = '';
  const esperar = async (re) => { const fim = Date.now() + 3000; while (Date.now() < fim) { const m = buf.match(re); if (m) return m; const { value } = await leitor.read(); buf += dec.decode(value); } throw new Error('timeout SSE: ' + buf); };
  await esperar(/event: pronto/);
  const eduId = (await edu('GET', '/eu')).json.id;
  const dm = (await dani('POST', '/chat/dm', { usuario_id: eduId })).json.id;
  assert.equal((await dani('POST', '/chat/dm', { usuario_id: eduId })).json.id, dm, 'DM é única por par');
  await dani('POST', `/chat/canais/${dm}/mensagens`, { texto: 'Oi @Edu, viu o <b>briefing</b>? https://exemplo.com' });
  const ev = await esperar(/event: mensagem\ndata: (.+)\n/);
  const dados = JSON.parse(ev[1]);
  assert.equal(dados.canal_id, dm); assert.equal(dados.msg.autor, 'Dani Social');
  assert.equal(dados.msg.texto, 'Oi @Edu, viu o <b>briefing</b>? https://exemplo.com', 'texto guardado cru; escape é na tela');
  assert.match(dados.msg.mencoes, new RegExp(`,${eduId},`));
  ctrl.abort();

  // não lidas + menções
  let nl = (await edu('GET', '/chat/nao-lidas')).json;
  assert.deepEqual(nl, { total: 1, mencoes: 1 });
  await edu('POST', `/chat/canais/${dm}/lida`, {});
  nl = (await edu('GET', '/chat/nao-lidas')).json;
  assert.equal(nl.total, 0);

  // histórico paginado
  for (let i = 1; i <= 7; i++) await dani('POST', `/chat/canais/${cSocial.id}/mensagens`, { texto: 'msg ' + i });
  const p1 = (await dani('GET', `/chat/canais/${cSocial.id}/mensagens?limite=3`)).json;
  assert.deepEqual(p1.mensagens.map((m) => m.texto), ['msg 5', 'msg 6', 'msg 7']); assert.equal(p1.mais, true);
  const p2 = (await dani('GET', `/chat/canais/${cSocial.id}/mensagens?limite=3&antes=${p1.mensagens[0].id}`)).json;
  assert.deepEqual(p2.mensagens.map((m) => m.texto), ['msg 2', 'msg 3', 'msg 4']);
  // admin vê canais de setor; só admin cria canal
  assert.ok((await ana('GET', '/chat/canais')).json.find((c) => c.nome === 'social'));
  assert.equal((await dani('POST', '/chat/canais', { nome: 'Campanha Verão', todos: true })).status, 403);
  assert.equal((await ana('POST', '/chat/canais', { nome: 'Campanha Verão', membros: [eduId] })).status, 201);
  assert.ok((await edu('GET', '/chat/canais')).json.find((c) => c.nome === 'campanha-verao'));
  assert.ok(!(await dani('GET', '/chat/canais')).json.find((c) => c.nome === 'campanha-verao'));
  assert.equal(apelido('Lívia Ramos'), 'livia');
  assert.ok((await criarChat(db).mencoesEm('fala @todos')).length >= 3);
});

test('projetos: quadro, mover cartão e minhas tarefas', async () => {
  const ana = sessao(); await ana('POST', '/auth/login', { email: 'ana@piata.com', senha: 'senha-admin-1' });
  const me = (await ana('GET', '/eu')).json;
  const pid = (await ana('POST', '/projetos', { nome: 'Rebrand Lume', prazo: hoje() })).json.id;
  const q = (await ana('GET', `/projetos/${pid}/quadro`)).json;
  assert.equal(q.colunas.length, 5); assert.equal(q.colunas[4].concluida, 1);
  const c1 = (await ana('POST', `/projetos/${pid}/cartoes`, { titulo: 'Moodboard', responsaveis: [me.id], etiquetas: 'branding, urgente' })).json.id;
  const c2 = (await ana('POST', `/projetos/${pid}/cartoes`, { titulo: 'Paleta' })).json.id;
  assert.equal((await ana('POST', `/projetos/${pid}/cartoes`, { titulo: '' })).status, 400);
  await ana('POST', `/cartoes/${c1}/checklist`, { texto: 'Referências' });
  await ana('POST', `/cartoes/${c1}/comentarios`, { texto: 'Bora!' });
  await ana('POST', `/cartoes/${c2}/mover`, { coluna_id: q.colunas[1].id, posicao: 0 });
  await ana('POST', `/cartoes/${c1}/mover`, { coluna_id: q.colunas[1].id, posicao: 0 });
  let q2 = (await ana('GET', `/projetos/${pid}/quadro`)).json;
  assert.deepEqual(q2.colunas[1].cartoes.map((c) => c.titulo), ['Moodboard', 'Paleta']);
  assert.equal(q2.colunas[1].cartoes[0].chk_total, 1); assert.equal(q2.colunas[1].cartoes[0].etiquetas, 'branding,urgente');
  assert.equal((await ana('GET', '/minhas-tarefas')).json.length, 1);
  await ana('POST', `/cartoes/${c1}/mover`, { coluna_id: q.colunas[4].id });
  assert.equal((await ana('GET', '/minhas-tarefas')).json.length, 0, 'entregue sai de minhas tarefas');
  const outro = (await ana('POST', '/projetos', { nome: 'Outro' })).json.id;
  const qo = (await ana('GET', `/projetos/${outro}/quadro`)).json;
  assert.equal((await ana('POST', `/cartoes/${c2}/mover`, { coluna_id: qo.colunas[0].id })).status, 400, 'não move para outro projeto');
});

test('marca do cliente: informações compartilhadas entre projetos e arquivos', async () => {
  const ana = sessao(); await ana('POST', '/auth/login', { email: 'ana@piata.com', senha: 'senha-admin-1' });
  const cli = (await ana('POST', '/clientes', { nome: 'Café Aurora', telefone: '11988887777' })).json.id;
  const p1 = (await ana('POST', '/projetos', { nome: 'Rebrand Aurora', cliente_id: cli })).json.id;
  const p2 = (await ana('POST', '/projetos', { nome: 'Social Aurora', cliente_id: cli })).json.id;
  assert.equal((await ana('GET', `/projetos/${p1}/marca`)).json.arquivos.length, 0);
  assert.equal((await ana('PUT', `/projetos/${p1}/marca`, { sobre: 'Café de especialidade', cores: '#1B3A2F, #F2E8D5' })).status, 200);
  const m2 = (await ana('GET', `/projetos/${p2}/marca`)).json;
  assert.equal(m2.dono, 'cliente'); assert.equal(m2.sobre, 'Café de especialidade', 'a marca é do cliente, vale nos dois projetos');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';
  const up = await ana('POST', `/projetos/${p2}/marca/arquivos`, { nome: 'logo.svg', mime: 'image/svg+xml', base64: Buffer.from(svg).toString('base64') });
  assert.equal(up.status, 201); assert.equal(up.json.tipo, 'logo');
  assert.equal((await ana('POST', `/projetos/${p2}/marca/arquivos`, { nome: 'x.exe', mime: 'application/x-msdownload', base64: 'AA==' })).status, 400);
  const r = await fetch(`${base}/api/marca/arquivos/${up.json.id}/conteudo`, { headers: { cookie: ana.cookie() } });
  assert.equal(r.headers.get('content-type'), 'image/svg+xml'); assert.match(r.headers.get('content-security-policy'), /sandbox/);
  assert.equal(await r.text(), svg);
  assert.equal((await fetch(`${base}/api/marca/arquivos/${up.json.id}/conteudo`)).status, 401, 'arquivo só com sessão');
  assert.equal((await ana('GET', `/projetos/${p1}/marca`)).json.arquivos.length, 1);
  assert.equal((await ana('DELETE', `/marca/arquivos/${up.json.id}`)).status, 200);
  const interno = (await ana('POST', '/projetos', { nome: 'Site Piatã' })).json.id;
  assert.equal((await ana('GET', `/projetos/${interno}/marca`)).json.dono, 'projeto');
});

// ---------- Acesso, 2 etapas, limite de tentativas e atividade ----------
const S = await import('../src/seguranca.js');
async function servidorNovo() {
  const d = await openDb(':memory:');
  const s = criarApp(d, { apiKey: 'k2' }).listen(0); await new Promise((r) => s.once('listening', r));
  const b = `http://127.0.0.1:${s.address().port}`;
  const cli = () => {
    let cookie = '';
    const f = async (metodo, path, body) => {
      const r = await fetch(b + '/api' + path, { method: metodo, headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 (iPhone) Safari', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
      const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
      return { status: r.status, json: await r.json().catch(() => null) };
    };
    return f;
  };
  const admin = cli();
  await admin('POST', '/auth/setup', { nome: 'Ana', email: 'ana@x.com', senha: 'senha-admin-1' });
  return { d, s, cli, admin };
}

test('TOTP: vetor do RFC 6238 (SHA-1) e janela de ±30s', () => {
  const seg = Buffer.from('12345678901234567890');
  assert.equal(S.totp(seg, 59, { digitos: 8 }), '94287082');
  assert.equal(S.totp(seg, 59), '287082');
  assert.equal(S.totp(seg, 1111111109, { digitos: 8 }), '07081804');
  assert.ok(S.conferirTotp(seg, '287082', 59 + 30), 'aceita o passo anterior');
  assert.ok(!S.conferirTotp(seg, '287082', 59 + 90), 'recusa fora da janela');
  assert.deepEqual(S.deBase32(S.base32(seg)), seg);
  assert.equal(S.decifrar(S.cifrar('JBSWY3DP')), 'JBSWY3DP');
});

test('acesso provisório: criação, troca obrigatória, expiração, reset e desativação', async () => {
  S._zerarLimites();
  const { d, s, cli, admin } = await servidorNovo();
  try {
    const setor = (await admin('GET', '/setores')).json.find((x) => x.nome === 'Design');
    const c = await admin('POST', '/usuarios', { nome: 'Bia', email: 'bia@x.com', papel: 'membro', setores: [setor.id] });
    assert.equal(c.status, 201);
    const prov = c.json.senha_provisoria_texto;
    assert.match(prov, /^[a-z]+-[a-z]+-[a-z]+-\d{2}$/);
    const row = (await d.prepare('SELECT senha_hash, senha_provisoria, provisoria_expira FROM usuarios WHERE id=?').get(c.json.id));
    assert.ok(!row.senha_hash.includes(prov) && row.senha_hash.startsWith('scrypt$'));
    assert.equal(row.senha_provisoria, 1); assert.ok(row.provisoria_expira > new Date().toISOString());

    // login com a provisória: sessão limitada
    const bia = cli();
    const lg = await bia('POST', '/auth/login', { email: 'bia@x.com', senha: prov });
    assert.equal(lg.status, 200); assert.equal(lg.json.senha_provisoria, 1);
    const bloq = await bia('GET', '/projetos');
    assert.equal(bloq.status, 403); assert.equal(bloq.json.trocar_senha, true);
    assert.equal((await bia('GET', '/auth/sessao')).json.usuario.id, c.json.id);
    assert.equal((await bia('POST', '/auth/trocar-senha', { nova_senha: '1234' })).status, 400);
    const tr = await bia('POST', '/auth/trocar-senha', { nova_senha: 'senha-da-bia' });
    assert.equal(tr.status, 200); assert.equal(tr.json.senha_provisoria, 0);
    assert.equal((await bia('GET', '/projetos')).status, 200, 'liberada após criar a senha');
    // troca pelo perfil exige a senha atual
    assert.equal((await bia('POST', '/auth/trocar-senha', { senha_atual: 'errada', nova_senha: 'outra-senha-1' })).status, 400);
    assert.equal((await bia('POST', '/auth/trocar-senha', { senha_atual: 'senha-da-bia', nova_senha: 'outra-senha-1' })).status, 200);

    // reset: nova provisória e sessões derrubadas
    const outro = cli(); await outro('POST', '/auth/login', { email: 'bia@x.com', senha: 'outra-senha-1' });
    assert.equal((await bia('GET', '/eu/sessoes')).json.length, 2);
    const rs = await admin('POST', `/usuarios/${c.json.id}/novo-acesso`, {});
    assert.equal(rs.status, 200); assert.ok(rs.json.senha_provisoria_texto);
    assert.equal((await bia('GET', '/eu')).status, 401); assert.equal((await outro('GET', '/eu')).status, 401);
    assert.equal((await bia('POST', '/auth/login', { email: 'bia@x.com', senha: 'outra-senha-1' })).status, 401, 'senha antiga não vale');
    // expirada
    (await d.prepare(`UPDATE usuarios SET provisoria_expira='2000-01-01T00:00:00Z' WHERE id=?`).run(c.json.id));
    const ex = await bia('POST', '/auth/login', { email: 'bia@x.com', senha: rs.json.senha_provisoria_texto });
    assert.equal(ex.status, 403); assert.match(ex.json.erro, /novo acesso ao administrador/);

    // desativar: derruba sessões e impede login; reativar volta
    const rs2 = await admin('POST', `/usuarios/${c.json.id}/novo-acesso`, {});
    await bia('POST', '/auth/login', { email: 'bia@x.com', senha: rs2.json.senha_provisoria_texto });
    await bia('POST', '/auth/trocar-senha', { nova_senha: 'senha-final-1' });
    await admin('PUT', '/usuarios/' + c.json.id, { ativo: false });
    assert.equal((await bia('GET', '/eu')).status, 401);
    assert.equal((await bia('POST', '/auth/login', { email: 'bia@x.com', senha: 'senha-final-1' })).status, 401);
    await admin('PUT', '/usuarios/' + c.json.id, { ativo: true });
    assert.equal((await bia('POST', '/auth/login', { email: 'bia@x.com', senha: 'senha-final-1' })).status, 200);

    // aparelhos: encerrar os outros
    const a2 = cli(); await a2('POST', '/auth/login', { email: 'ana@x.com', senha: 'senha-admin-1' });
    const ses = (await admin('GET', '/eu/sessoes')).json;
    assert.equal(ses.length, 2); assert.equal(ses.filter((x) => x.atual).length, 1); assert.match(ses[0].user_agent, /iPhone/);
    assert.equal((await admin('POST', '/eu/sessoes/encerrar-outras', {})).json.encerradas, 1);
    assert.equal((await a2('GET', '/eu')).status, 401);
  } finally { s.closeAllConnections(); s.close(); await d.close(); }
});

test('verificação em 2 etapas: ativação, desafio no login, código de recuperação de uso único', async () => {
  S._zerarLimites();
  const { d, s, cli, admin } = await servidorNovo();
  try {
    assert.equal((await admin('POST', '/eu/2fa/iniciar', { senha: 'errada' })).status, 400);
    const ini = (await admin('POST', '/eu/2fa/iniciar', { senha: 'senha-admin-1' })).json;
    assert.match(ini.uri, /^otpauth:\/\/totp\/.+secret=[A-Z2-7]+/);
    const seg = S.deBase32(ini.segredo);
    const bruto = (await d.prepare('SELECT totp_pendente FROM usuarios WHERE id=1').get()).totp_pendente;
    assert.ok(!bruto.includes(ini.segredo.replace(/ /g, '')), 'segredo cifrado no banco');
    assert.equal((await admin('POST', '/eu/2fa/confirmar', { codigo: '000000' })).status, 400);
    const conf = (await admin('POST', '/eu/2fa/confirmar', { codigo: S.totp(seg) })).json;
    assert.equal(conf.codigos.length, 8);
    assert.equal((await d.prepare('SELECT COUNT(*) n FROM codigos_recuperacao WHERE usuario_id=1').get()).n, 8);

    const c = cli();
    const l1 = await c('POST', '/auth/login', { email: 'ana@x.com', senha: 'senha-admin-1' });
    assert.equal(l1.json.precisa_2fa, true); assert.ok(l1.json.desafio);
    assert.equal((await c('GET', '/eu')).status, 401, 'sem sessão antes do código');
    assert.equal((await c('POST', '/auth/login/2fa', { desafio: l1.json.desafio, codigo: '111111' })).status, 401);
    assert.equal((await c('POST', '/auth/login/2fa', { desafio: l1.json.desafio, codigo: S.totp(seg) })).status, 200);
    assert.equal((await c('GET', '/eu')).status, 200);
    assert.equal((await c('POST', '/auth/login/2fa', { desafio: l1.json.desafio, codigo: S.totp(seg) })).status, 401, 'desafio não se reusa');

    const rec = conf.codigos[0];
    const l2 = await c('POST', '/auth/login', { email: 'ana@x.com', senha: 'senha-admin-1' });
    assert.equal((await c('POST', '/auth/login/2fa', { desafio: l2.json.desafio, codigo: rec.toLowerCase() })).status, 200);
    const l3 = await c('POST', '/auth/login', { email: 'ana@x.com', senha: 'senha-admin-1' });
    assert.equal((await c('POST', '/auth/login/2fa', { desafio: l3.json.desafio, codigo: rec })).status, 401, 'código de recuperação é de uso único');
    assert.equal((await c('GET', '/eu/2fa')).json.codigos_restantes, 7);

    assert.equal((await c('POST', '/eu/2fa/desligar', { senha: 'senha-admin-1', codigo: '123456' })).status, 400);
    assert.equal((await c('POST', '/eu/2fa/desligar', { senha: 'senha-admin-1', codigo: S.totp(seg) })).status, 200);
    assert.equal((await cli()('POST', '/auth/login', { email: 'ana@x.com', senha: 'senha-admin-1' })).json.precisa_2fa, undefined);
  } finally { s.closeAllConnections(); s.close(); await d.close(); }
});

test('limite de tentativas por conta (senha e código)', async () => {
  S._zerarLimites();
  const { s, cli } = await servidorNovo();
  try {
    const c = cli();
    for (let i = 0; i < 5; i++) assert.equal((await c('POST', '/auth/login', { email: 'ana@x.com', senha: 'errada' + i })).status, 401);
    const b = await c('POST', '/auth/login', { email: 'ana@x.com', senha: 'senha-admin-1' });
    assert.equal(b.status, 429, 'bloqueia mesmo com a senha certa'); assert.match(b.json.erro, /Tente de novo em \d+ min/);
    S._zerarLimites();
    assert.equal((await c('POST', '/auth/login', { email: 'ana@x.com', senha: 'senha-admin-1' })).status, 200);
  } finally { s.closeAllConnections(); s.close(); S._zerarLimites(); }
});

test('atividade: registro das ações, filtros por pessoa, setor e tipo; só admin', async () => {
  S._zerarLimites();
  const { d, s, cli, admin } = await servidorNovo();
  try {
    const setores = (await admin('GET', '/setores')).json; const sid = (n) => setores.find((x) => x.nome === n).id;
    await admin('POST', '/usuarios', { nome: 'Caio', email: 'caio@x.com', senha: 'senha-caio-1', papel: 'financeiro', setores: [sid('Financeiro')] });
    await admin('POST', '/usuarios', { nome: 'Duda', email: 'duda@x.com', senha: 'senha-duda-1', papel: 'membro', setores: [sid('Design')] });
    const caio = cli(); await caio('POST', '/auth/login', { email: 'caio@x.com', senha: 'senha-caio-1' });
    const duda = cli(); await duda('POST', '/auth/login', { email: 'duda@x.com', senha: 'senha-duda-1' });
    const cl = (await caio('POST', '/clientes', { nome: 'Café Aurora', telefone: '11999990000' })).json.id;
    const f = (await caio('POST', '/faturas', { cliente_id: cl, valor: 900, vencimento: '2026-12-10' })).json.id;
    await caio('POST', `/faturas/${f}/pagar`, {});
    const pj = (await duda('POST', '/projetos', { nome: 'Site Aurora' })).json.id;
    await duda('POST', `/projetos/${pj}/cartoes`, { titulo: 'Wireframe' });
    await cli()('POST', '/auth/login', { email: 'duda@x.com', senha: 'errada' });

    assert.equal((await caio('GET', '/atividades')).status, 403, 'financeiro não vê atividade');
    assert.equal((await duda('GET', '/atividades')).status, 403);
    const tudo = (await admin('GET', '/atividades?periodo=hoje')).json.itens;
    const acoes = tudo.map((a) => a.acao);
    for (const a of ['acesso_criado', 'login', 'cliente_criado', 'fatura_paga', 'projeto_criado', 'cartao_criado', 'login_falha']) assert.ok(acoes.includes(a), a);
    assert.match(tudo.find((a) => a.acao === 'fatura_paga').resumo, /Café Aurora/);

    const caioId = (await d.prepare(`SELECT id FROM usuarios WHERE email='caio@x.com'`).get()).id;
    const porPessoa = (await admin('GET', '/atividades?usuario_id=' + caioId)).json.itens;
    assert.ok(porPessoa.length >= 3 && porPessoa.every((a) => a.usuario_id === caioId));
    const porSetor = (await admin('GET', '/atividades?setor_id=' + sid('Design'))).json.itens;
    assert.ok(porSetor.some((a) => a.acao === 'projeto_criado') && porSetor.every((a) => a.usuario_nome === 'Duda'));
    const fin = (await admin('GET', '/atividades?tipo=financeiro')).json.itens;
    assert.deepEqual([...new Set(fin.map((a) => a.acao))], ['fatura_paga']);
    assert.equal((await admin('GET', '/atividades?tipo=xyz')).status, 400);

    // retenção de 180 dias
    (await d.prepare(`INSERT INTO atividades (acao, entidade, criado_em) VALUES ('login','sessao', datetime('now','localtime','-200 days'))`).run());
    const { podarAtividades } = await import('../src/db.js');
    assert.equal(await podarAtividades(d), 1);
  } finally { s.closeAllConnections(); s.close(); await d.close(); }
});
