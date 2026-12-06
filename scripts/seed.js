// Popula um DATA_DIR vazio com dados de exemplo de uma agência (6 meses).
// Uso: DATA_DIR=/tmp/piata npm run seed
process.env.TZ ||= 'America/Sao_Paulo';
const { openDb, tx, setConfig, DATA_DIR } = await import('../src/db.js');
const fs = await import('node:fs'); const path = await import('node:path'); const crypto = await import('node:crypto');
const { criarSetor, criarUsuario, SETORES_PADRAO } = await import('../src/routes/equipe.js');
const { criarProjeto } = await import('../src/routes/projetos.js');
const { gerarFaturas } = await import('../src/cobranca.js');
const { gerarRecorrencias, somarMes } = await import('../src/financeiro.js');
const { hoje, addDias } = await import('../src/util.js');
const { criarChat } = await import('../src/routes/chat.js');

const db = await openDb();
if ((await db.prepare('SELECT COUNT(*) n FROM usuarios').get()).n) { console.error('Este DATA_DIR já tem usuários — use uma pasta vazia.'); process.exit(1); }

const H = hoje(); const MES = H.slice(0, 7);
const dia = (m, d) => `${m}-${String(Math.min(d, 28)).padStart(2, '0')}`;
const ins = async (sql, ...p) => Number((await db.prepare(sql).run(...p)).lastInsertRowid);
const SENHA = 'piata2026';

await tx(db, async () => {
  await setConfig(db, 'agencia_nome', 'Estúdio Piatã');
  await setConfig(db, 'pagamento', 'Pix (CNPJ): 12.345.678/0001-90 — Estúdio Piatã Comunicação Ltda.');
  await setConfig(db, 'caixa_inicial', '38000');
  const S = {}; for (const n of SETORES_PADRAO) S[n] = await criarSetor(db, n);
  const U = {
    marina: await criarUsuario(db, { nome: 'Marina Albuquerque', email: 'marina@estudiopiata.com.br', senha: SENHA, papel: 'admin', cargo: 'Sócia e diretora de criação', setores: [S.Design, S.Comercial] }),
    rafael: await criarUsuario(db, { nome: 'Rafael Tavares', email: 'rafael@estudiopiata.com.br', senha: SENHA, papel: 'financeiro', cargo: 'Administrativo e financeiro', setores: [S.Financeiro, S.Administrativo] }),
    livia: await criarUsuario(db, { nome: 'Lívia Ramos', email: 'livia@estudiopiata.com.br', senha: SENHA, papel: 'membro', cargo: 'Designer', setores: [S.Design] }),
    caio: await criarUsuario(db, { nome: 'Caio Mendes', email: 'caio@estudiopiata.com.br', senha: SENHA, papel: 'membro', cargo: 'Social media', setores: [S.Social, S.Marketing] }),
    bia: await criarUsuario(db, { nome: 'Beatriz Nunes', email: 'beatriz@estudiopiata.com.br', senha: SENHA, papel: 'membro', cargo: 'Atendimento e comercial', setores: [S.Comercial, S.Marketing] }),
  };
  const geral = await ins(`INSERT INTO canais (tipo, nome, descricao, todos, criado_por) VALUES ('grupo','geral','Avisos e conversa de todo o estúdio',1,?)`, U.marina);

  // ---------- Serviços ----------
  const P = {
    redes: await ins(`INSERT INTO planos (nome, valor, ciclo, descricao) VALUES ('Gestão de redes sociais', 3200, 'mensal', '12 posts, 8 stories/semana, relatório mensal')`),
    trafego: await ins(`INSERT INTO planos (nome, valor, ciclo, descricao) VALUES ('Tráfego pago', 1800, 'mensal', 'Meta e Google Ads, sem verba de mídia')`),
    fee: await ins(`INSERT INTO planos (nome, valor, ciclo, descricao) VALUES ('Fee de design', 4500, 'mensal', 'Até 40 h/mês de design sob demanda')`),
    site: await ins(`INSERT INTO planos (nome, valor, ciclo, descricao) VALUES ('Manutenção de site', 650, 'mensal', 'Hospedagem, atualizações e suporte')`),
    ident: await ins(`INSERT INTO planos (nome, valor, ciclo, descricao) VALUES ('Identidade visual', 9800, 'mensal', 'Projeto pontual — usado em propostas')`),
  };

  // ---------- Clientes e contratos (6 meses de histórico) ----------
  const clientes = [
    ['Café Aurora', 'Marina Lopes', '11987654321', 'Alimentação', [[P.redes, 3200, 10], [P.trafego, 1800, 10]]],
    ['Clínica Vértice', 'Dr. Paulo Arantes', '11976543210', 'Saúde', [[P.redes, 3600, 5]]],
    ['Ateliê Jacarandá', 'Sofia Mello', '21998877665', 'Moda', [[P.fee, 4500, 15]]],
    ['Construtora Baobá', 'Henrique Sá', '31991234567', 'Construção', [[P.trafego, 2400, 20], [P.site, 650, 20]]],
    ['Escola Ipê', 'Carla Nogueira', '11955554444', 'Educação', [[P.redes, 2800, 12]]],
    ['Pousada Maré Alta', 'João Pedro Lins', '81988776655', 'Turismo', [[P.redes, 2600, 8], [P.site, 650, 8]]],
    ['Grupo Ondas Surf', 'Tiago Okamoto', '13991112222', 'Esporte', [[P.fee, 4500, 25], [P.trafego, 1800, 25]]],
  ];
  const C = {};
  for (const [ci, [nome, contato, telf, seg, contratos]] of clientes.entries()) {
    const cid = await ins(`INSERT INTO clientes (nome, contato, telefone, segmento, email, documento) VALUES (?,?,?,?,?,?)`, nome, contato, '55' + telf, seg,
      'financeiro@' + nome.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '') + '.com.br', `${10 + ci}.${200 + ci * 7}.${300 + ci}/0001-${10 + ci}`);
    C[nome] = cid;
    for (const [pid, valor, d] of contratos) {
      const inicio = dia(somarMes(MES, -6), d);
      const aid = await ins(`INSERT INTO assinaturas (cliente_id, plano_id, valor, dia_vencimento, proximo_vencimento, inicio) VALUES (?,?,?,?,?,?)`, cid, pid, valor, d, dia(MES, d), inicio);
      for (let k = -6; k <= -1; k++) {
        const m = somarMes(MES, k); const venc = dia(m, d);
        // Pousada atrasou o mês passado; Construtora pagou com atraso
        const atrasada = nome === 'Pousada Maré Alta' && k === -1;
        const pago = atrasada ? null : addDias(venc, nome === 'Construtora Baobá' ? 6 : (ci % 3));
        const desc = (await db.prepare('SELECT nome FROM planos WHERE id=?').get(pid)).nome;
        await db.prepare(`INSERT INTO faturas (assinatura_id, cliente_id, descricao, valor, vencimento, status, pago_em) VALUES (?,?,?,?,?,?,?)`)
          .run(aid, cid, desc, valor, venc, pago && pago <= H ? 'paga' : 'pendente', pago && pago <= H ? pago : null);
      }
    }
  }
  // projeto pontual pago no mês passado
  await ins(`INSERT INTO faturas (cliente_id, descricao, valor, vencimento, status, pago_em) VALUES (?,?,?,?, 'paga', ?)`, C['Escola Ipê'], 'Campanha de matrículas — key visual', 6800, dia(somarMes(MES, -2), 18), dia(somarMes(MES, -2), 19));
  // faturas do mês corrente já vencidas e pagas (o que venceu antes de hoje)

  // ---------- Fornecedores e despesas ----------
  const F = {
    adobe: await ins(`INSERT INTO fornecedores (nome, tipo, pix) VALUES ('Adobe Creative Cloud','ferramenta',NULL)`),
    figma: await ins(`INSERT INTO fornecedores (nome, tipo) VALUES ('Figma','ferramenta')`),
    google: await ins(`INSERT INTO fornecedores (nome, tipo) VALUES ('Google Workspace','ferramenta')`),
    cowork: await ins(`INSERT INTO fornecedores (nome, tipo, contato, telefone, pix) VALUES ('Coworking Vila Flor','fornecedor','Renata','11933332222','financeiro@vilaflor.com.br')`),
    grafica: await ins(`INSERT INTO fornecedores (nome, tipo, contato, pix) VALUES ('Gráfica Tipo Certo','fornecedor','Seu Antônio','12.111.222/0001-33')`),
    motion: await ins(`INSERT INTO fornecedores (nome, tipo, contato, pix) VALUES ('André Kato — motion','freela','André Kato','andre.kato@email.com')`),
    foto: await ins(`INSERT INTO fornecedores (nome, tipo, contato, pix) VALUES ('Nina Fotografia','freela','Nina Duarte','(11) 98111-2233')`),
    receita: await ins(`INSERT INTO fornecedores (nome, tipo) VALUES ('Receita Federal — Simples Nacional','governo')`),
    contador: await ins(`INSERT INTO fornecedores (nome, tipo, contato) VALUES ('Contábil Horizonte','fornecedor','Fabiana')`),
  };
  const serie = async (descricao, forn, cat, valor, d) => {
    const id = await ins(`INSERT INTO contas_pagar (descricao, fornecedor_id, categoria, valor, vencimento, recorrente, status, pago_em) VALUES (?,?,?,?,?,1,'paga',?)`, descricao, forn, cat, valor, dia(somarMes(MES, -6), d), dia(somarMes(MES, -6), d));
    await db.prepare('UPDATE contas_pagar SET serie_id=id WHERE id=?').run(id);
  };
  await serie('Adobe Creative Cloud — 3 licenças', F.adobe, 'ferramentas', 870, 6);
  await serie('Figma Professional', F.figma, 'ferramentas', 240, 9);
  await serie('Google Workspace', F.google, 'ferramentas', 210, 12);
  await serie('Coworking — 4 posições', F.cowork, 'aluguel', 3600, 5);
  await serie('Contabilidade', F.contador, 'fornecedores', 890, 10);
  await serie('Pró-labore sócias', null, 'pessoal', 6500, 5);
  await serie('Salários e benefícios', null, 'pessoal', 5200, 5);
});
await gerarRecorrencias(db, H);
await tx(db, async () => {
  // recorrências passadas: marcar como pagas no vencimento
  await db.prepare(`UPDATE contas_pagar SET status='paga', pago_em=vencimento WHERE recorrente=1 AND vencimento < ? AND status='pendente'`).run(H);
  const MESx = H.slice(0, 7);
  const F = Object.fromEntries((await db.prepare('SELECT id, nome FROM fornecedores').all()).map((f) => [f.nome.split(' ')[0].toLowerCase(), f.id]));
  for (let k = -6; k <= -1; k++) {
    const m = somarMes(MESx, k);
    const receita = (await db.prepare(`SELECT COALESCE(SUM(valor),0) v FROM faturas WHERE status='paga' AND substr(pago_em,1,7)=?`).get(m)).v;
    await db.prepare(`INSERT INTO contas_pagar (descricao, fornecedor_id, categoria, valor, vencimento, status, pago_em) VALUES (?,?,?,?,?,'paga',?)`).run(`DAS Simples Nacional — ${m.slice(5)}/${m.slice(0, 4)}`, F.receita, 'impostos', Math.round(receita * 0.06), dia(somarMes(m, 1), 20), dia(somarMes(m, 1), 20) <= H ? dia(somarMes(m, 1), 20) : null);
    if (k % 2 === 0) await db.prepare(`INSERT INTO contas_pagar (descricao, fornecedor_id, categoria, valor, vencimento, status, pago_em) VALUES (?,?,?,?,?,'paga',?)`).run('Animações para reels', F['andré'], 'freelas', 1800 + k * -100, dia(m, 22), dia(m, 22));
    if (k === -3 || k === -1) await db.prepare(`INSERT INTO contas_pagar (descricao, fornecedor_id, categoria, valor, vencimento, status, pago_em) VALUES (?,?,?,?,?,'paga',?)`).run('Ensaio de produto', F.nina, 'freelas', 2400, dia(m, 14), dia(m, 14));
  }
  await db.prepare(`UPDATE contas_pagar SET status='pendente', pago_em=NULL WHERE pago_em IS NULL AND status='paga'`).run();
  await db.prepare(`INSERT INTO contas_pagar (descricao, fornecedor_id, categoria, valor, vencimento) VALUES ('Impressão de cardápios — Café Aurora', ?, 'fornecedores', 1350, ?)`).run(F['gráfica'], addDias(H, 3));
  await db.prepare(`INSERT INTO contas_pagar (descricao, fornecedor_id, categoria, valor, vencimento) VALUES ('Ensaio fotográfico Ateliê Jacarandá', ?, 'freelas', 2800, ?)`).run(F.nina, addDias(H, -2));
  await db.prepare(`INSERT INTO contas_pagar (descricao, categoria, valor, vencimento) VALUES ('Impulsionamento do portfólio', 'marketing', 600, ?)`).run(addDias(H, 9));
});
await gerarFaturas(db, H);
// faturas deste mês que já venceram: a maioria foi paga
(await db.prepare(`UPDATE faturas SET status='paga', pago_em=vencimento WHERE status='pendente' AND vencimento < ? AND vencimento >= ? AND cliente_id NOT IN (SELECT id FROM clientes WHERE nome IN ('Pousada Maré Alta','Clínica Vértice'))`).run(H, H.slice(0, 7) + '-01'));

// ---------- Projetos e cartões ----------
const U = Object.fromEntries((await db.prepare('SELECT id, email FROM usuarios').all()).map((u) => [u.email.split('@')[0], u.id]));
const S = Object.fromEntries((await db.prepare('SELECT id, slug FROM setores').all()).map((s) => [s.slug, s.id]));
const C = Object.fromEntries((await db.prepare('SELECT id, nome FROM clientes').all()).map((c) => [c.nome, c.id]));
await tx(db, async () => {
  const proj = async (nome, cliente, setor, resp, prazo, cartoes) => {
    const pid = await criarProjeto(db, { nome, cliente_id: C[cliente], setor_id: S[setor], responsavel_id: U[resp], prazo, descricao: `Projeto ${nome} para ${cliente}.` }, U.marina);
    const cols = (await db.prepare('SELECT id FROM colunas WHERE projeto_id=? ORDER BY ordem').all(pid)).map((c) => c.id);
    for (const [i, [titulo, col, resps, prazoC, etq, chk, desc]] of cartoes.entries()) {
      const kid = await ins('INSERT INTO cartoes (projeto_id, coluna_id, titulo, descricao, prazo, etiquetas, ordem, criado_por) VALUES (?,?,?,?,?,?,?,?)', pid, cols[col], titulo, desc || null, prazoC, etq, i + 1, U.marina);
      for (const r of resps) await db.prepare('INSERT INTO cartao_responsaveis (cartao_id, usuario_id) VALUES (?,?)').run(kid, U[r]);
      for (const [j, [t, f]] of (chk || []).entries()) await db.prepare('INSERT INTO checklist (cartao_id, texto, feito, ordem) VALUES (?,?,?,?)').run(kid, t, f ? 1 : 0, j);
    }
    return pid;
  };
  const d = (n) => addDias(H, n);
  const p1 = await proj('Campanha de verão', 'Café Aurora', 'social', 'caio', d(12), [
    ['Briefing com a Marina (cliente)', 4, ['caio'], d(-10), 'reunião', [['Pauta enviada', 1], ['Ata no drive', 1]]],
    ['Moodboard tropical', 2, ['livia'], d(1), 'design', [['Referências de paleta', 1], ['Texturas', 1], ['Tipografia', 0]], 'Ver referências no drive: https://drive.exemplo.com/aurora-verao'],
    ['Calendário editorial de janeiro', 1, ['caio'], d(3), 'social', [['Datas comemorativas', 1], ['Pilares de conteúdo', 0]]],
    ['Roteiro dos 4 reels', 1, ['caio', 'livia'], d(5), 'vídeo'],
    ['Key visual da campanha', 1, ['livia'], d(-1), 'design,urgente', [['3 rotas', 1], ['Rota escolhida refinada', 0]]],
    ['Cardápio de verão (impressão)', 3, ['livia'], d(2), 'impresso'],
    ['Captação de fotos dos drinks', 0, ['beatriz'], d(8), 'produção'],
    ['Aprovar verba de mídia', 0, ['marina'], d(4), 'tráfego'],
  ]);
  await proj('Rebranding', 'Ateliê Jacarandá', 'design', 'livia', d(25), [
    ['Pesquisa de marca e entrevistas', 4, ['marina'], d(-20), 'estratégia'],
    ['Plataforma de marca', 4, ['marina'], d(-8), 'estratégia'],
    ['Logotipo — 3 rotas', 2, ['livia', 'marina'], d(0), 'design', [['Rota orgânica', 1], ['Rota tipográfica', 1], ['Rota monograma', 1]]],
    ['Paleta e tipografia', 1, ['livia'], d(6), 'design'],
    ['Aplicações: etiqueta e sacola', 0, ['livia'], d(14), 'design'],
    ['Manual da marca', 0, ['livia'], d(22), 'design'],
  ]);
  await proj('Site institucional', 'Construtora Baobá', 'marketing', 'marina', d(40), [
    ['Arquitetura de informação', 1, ['marina'], d(4), 'web'],
    ['Textos das páginas', 0, ['beatriz', 'caio'], d(10), 'conteúdo'],
    ['Layout home (desktop + mobile)', 0, ['livia'], d(15), 'web,design'],
  ]);
  await proj('Lançamento matrículas 2027', 'Escola Ipê', 'social', 'caio', d(-3), [
    ['Posts de contagem regressiva', 3, ['caio'], d(-4), 'social'],
    ['Relatório de resultados', 1, ['caio', 'beatriz'], d(2), 'relatório'],
  ]);
  await ins(`INSERT INTO comentarios (cartao_id, usuario_id, texto, criado_em) VALUES ((SELECT id FROM cartoes WHERE titulo='Key visual da campanha'), ?, 'Cliente pediu para testar o laranja mais quente na rota 2.', datetime('now','localtime','-3 hours'))`, U.marina);
  await ins(`INSERT INTO comentarios (cartao_id, usuario_id, texto, criado_em) VALUES ((SELECT id FROM cartoes WHERE titulo='Key visual da campanha'), ?, 'Feito, subi as duas versões no Figma.', datetime('now','localtime','-1 hours'))`, U.livia);

  // ---------- Comercial ----------
  const lead = async (nome, contato, tel, seg, origem, etapa, valor, resp, obs) => await ins(`INSERT INTO leads (nome, contato, telefone, segmento, origem, etapa, valor_estimado, responsavel_id, observacoes, ordem) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    nome, contato, tel, seg, origem, etapa, valor, U[resp], obs ?? null, Math.random());
  const l1 = await lead('Bistrô Lume', 'Rafa Mota', '11988887777', 'Gastronomia', 'Indicação do Café Aurora', 'negociacao', 5000, 'beatriz', 'Quer começar em janeiro, com identidade nova.');
  const l2 = await lead('Studio Pilates Raiz', 'Ana Beatriz', '11977776666', 'Bem-estar', 'Instagram', 'proposta', 3200, 'beatriz');
  await lead('Ótica Horizonte', 'Marcos Paiva', '11966665555', 'Varejo', 'Site', 'contato', 2500, 'beatriz');
  await lead('Vinícola Serra Azul', 'Helena Bruck', '54999998888', 'Bebidas', 'Evento ABEMD', 'novo', 8000, 'marina');
  await lead('Pet Shop Quintal', 'Diego Rocha', '11955553333', 'Pet', 'Indicação', 'novo', 1800, 'beatriz');
  await lead('Advocacia Prado & Lima', 'Dra. Cecília Prado', '11944442222', 'Jurídico', 'LinkedIn', 'contato', 2200, 'marina');
  await lead('Hamburgueria Brasa', 'Téo', '11933331111', 'Gastronomia', 'Instagram', 'perdido', 2800, 'beatriz');
  await db.prepare(`UPDATE leads SET motivo_perda='Fechou com freelancer mais barato' WHERE nome='Hamburgueria Brasa'`).run();
  const pr = await ins(`INSERT INTO propostas (lead_id, titulo, validade, status, observacoes, criado_por) VALUES (?,?,?,?,?,?)`, l1, 'Identidade + redes sociais', d(10), 'enviada', 'Início das entregas em até 10 dias após o aceite.', U.beatriz);
  await db.prepare(`INSERT INTO proposta_itens (proposta_id, plano_id, descricao, quantidade, valor_unit, recorrente) VALUES (?,?,?,?,?,1),(?,?,?,?,?,1),(?,?,?,?,?,0)`)
    .run(pr, (await db.prepare(`SELECT id FROM planos WHERE nome='Gestão de redes sociais'`).get()).id, 'Gestão de redes sociais', 1, 3200, pr, (await db.prepare(`SELECT id FROM planos WHERE nome='Tráfego pago'`).get()).id, 'Tráfego pago', 1, 1800, pr, null, 'Identidade visual completa', 1, 9800);
  const pr2 = await ins(`INSERT INTO propostas (lead_id, titulo, validade, status, criado_por) VALUES (?,?,?,?,?)`, l2, 'Redes sociais — plano essencial', d(5), 'rascunho', U.beatriz);
  await db.prepare(`INSERT INTO proposta_itens (proposta_id, descricao, quantidade, valor_unit, recorrente) VALUES (?, 'Gestão de redes sociais (8 posts)', 1, 2400, 1),(?, 'Sessão de fotos do espaço', 1, 1500, 0)`).run(pr2, pr2);
});

// ---------- Chat ----------
const chat = criarChat(db);
const canal = async (nome) => (await db.prepare(`SELECT id FROM canais WHERE nome=?`).get(nome)).id;
const falar = async (cid, quem, texto, minutosAtras) => {
  const { msg } = await chat.enviar(cid, U[quem], texto);
  (await db.prepare(`UPDATE chat_mensagens SET criado_em=datetime('now','localtime',?) WHERE id=?`).run(`-${minutosAtras} minutes`, msg.id));
};
const geral = await canal('geral');
await falar(geral, 'marina', 'Bom dia, time! Lembrando: sexta tem revisão de portfólio às 16h.', 60 * 26);
await falar(geral, 'rafael', 'Pessoal, notas de reembolso até dia 25, por favor.', 60 * 25);
await falar(geral, 'caio', 'Anotado! @rafael mando hoje as do Uber da captação.', 60 * 24);
await falar(geral, 'beatriz', 'Bistrô Lume respondeu a proposta, estão animados. Reunião quinta.', 90);
await falar(geral, 'marina', 'Boa, @beatriz! Me inclui no convite.', 80);
const design = await canal('design');
await falar(design, 'livia', 'Subi as 3 rotas do Jacarandá no Figma: https://figma.com/file/jacaranda-rotas', 240);
await falar(design, 'marina', 'A rota 2 está linda. Vamos refinar o monograma?', 200);
await falar(design, 'livia', 'Bora. Faço até amanhã cedo.', 190);
await falar(await canal('social'), 'caio', 'Calendário de janeiro do Café Aurora quase fechado. @livia preciso do KV até quarta.', 50);
const dm = await chat.abrirDm(U.marina, U.livia);
await falar(dm, 'marina', 'Lívia, consegue revisar o cardápio de verão antes de ir pra gráfica?', 35);
await falar(dm, 'livia', 'Consigo sim, olho depois do almoço.', 30);
// Marina leu tudo menos as últimas
for (const c of await chat.canaisDo(U.marina)) await chat.marcarLida(c.id, U.marina, 0);

console.log(`Dados de exemplo criados em ${process.env.DATA_DIR || './data'}.
Usuários (senha: ${SENHA}):
  marina@estudiopiata.com.br  — admin
  rafael@estudiopiata.com.br  — financeiro
  livia@estudiopiata.com.br   — membro (Design)
  caio@estudiopiata.com.br    — membro (Social, Marketing)
  beatriz@estudiopiata.com.br — membro (Comercial, Marketing)`);

// ---------- Marca do cliente: Café Aurora (informações + logos, manual e referências) ----------
{
  const cli = C['Café Aurora'];
  const mid = await ins(`INSERT INTO marcas (cliente_id, sobre, segmento, publico, tom, site, instagram, cores, fontes, observacoes) VALUES (?,?,?,?,?,?,?,?,?,?)`, cli,
    'Cafeteria de especialidade aberta em 2019 no centro, com torra própria e uma pequena padaria de fermentação natural. Duas lojas e um delivery que cresce rápido. Querem parecer menos "hipster" e mais acolhedores para famílias e quem trabalha por perto.',
    'Cafeteria de especialidade e padaria', 'Adultos de 25 a 45 anos, moradores e trabalhadores do centro', 'Acolhedor, direto, com humor leve. Sem gírias nem termos técnicos de barista.',
    'cafeaurora.com.br', '@cafeaurora', '#1B3A2F verde-mata, #F2E8D5 creme, #C8553D terracota, #E9B44C mel', 'Títulos: Fraunces · Textos: Work Sans',
    'Aprovação sempre com a Marina (sócia). Não usar fotos de banco com pessoas. Logo nunca sobre a terracota. Datas fixas: aniversário da loja em 14/03.');
  const arq = async (tipo, nome, mime, conteudo) => { const a = crypto.randomUUID(); const b = Buffer.from(conteudo);
    return await ins('INSERT INTO marca_arquivos (marca_id, tipo, nome, mime, tamanho, arquivo, enviado_por, conteudo) VALUES (?,?,?,?,?,?,?,?)', mid, tipo, nome, mime, b.length, a, U.beatriz, b); };
  const sol = (c) => `<circle cx="60" cy="60" r="34" fill="${c}"/><path d="M14 74h92" stroke="${c}" stroke-width="8"/><path d="M28 88h64" stroke="${c}" stroke-width="8"/>`;
  const logo = (fundo, a, b) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 120">${fundo ? `<rect width="420" height="120" fill="${fundo}"/>` : ''}<clipPath id="c"><rect width="120" height="74"/></clipPath><g clip-path="url(#c)">${sol(b)}</g><path d="M14 74h92M28 88h64" stroke="${a}" stroke-width="8"/><text x="130" y="78" font-family="Georgia,serif" font-size="58" font-weight="700" fill="${a}">aurora</text></svg>`;
  await arq('logo', 'aurora-logo-principal.svg', 'image/svg+xml', logo('', '#1B3A2F', '#C8553D'));
  await arq('logo', 'aurora-logo-negativo.svg', 'image/svg+xml', logo('#1B3A2F', '#F2E8D5', '#E9B44C'));
  await arq('logo', 'aurora-simbolo.svg', 'image/svg+xml', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="28" fill="#C8553D"/><clipPath id="c"><rect width="120" height="74"/></clipPath><g clip-path="url(#c)">${sol('#F2E8D5')}</g><path d="M14 74h92M28 88h64" stroke="#F2E8D5" stroke-width="8"/></svg>`);
  const ref = (a, b, c) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${a}"/><circle cx="290" cy="120" r="80" fill="${b}"/><rect x="0" y="210" width="400" height="90" fill="${c}"/></svg>`;
  await arq('referencia', 'moodboard-manha.svg', 'image/svg+xml', ref('#F2E8D5', '#E9B44C', '#1B3A2F'));
  await arq('referencia', 'moodboard-loja.svg', 'image/svg+xml', ref('#1B3A2F', '#C8553D', '#F2E8D5'));
  const pdf = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj 4 0 obj<</Length 60>>stream\nBT /F1 28 Tf 60 760 Td (Cafe Aurora - Manual da marca) Tj ET\nendstream endobj 5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF';
  await arq('manual', 'Aurora — Manual da marca v2.pdf', 'application/pdf', pdf);
  await arq('outro', 'Fontes Aurora (Fraunces + Work Sans).zip', 'application/zip', 'PK\x05\x06' + '\0'.repeat(18));
}

// ---------- Acesso pendente + registro de atividade (últimos dias) ----------
{
  const prov = {}; const sid = (await db.prepare(`SELECT id FROM setores WHERE slug='design'`).get()).id;
  const joana = await criarUsuario(db, { nome: 'Joana Prado', email: 'joana@estudiopiata.com.br', papel: 'membro', cargo: 'Designer júnior', telefone: '11977776666', setores: [sid] });
  // um segundo aparelho da Marina (o primeiro é o navegador que gravar a demonstração)
  (await db.prepare('INSERT INTO sessoes (token_hash, usuario_id, expira_em, criado_em, ultimo_uso, user_agent, ip) VALUES (?,?,?,?,?,?,?)').run(
    crypto.createHash('sha256').update(crypto.randomBytes(16)).digest('hex'), U.marina, new Date(Date.now() + 20 * 864e5).toISOString(),
    addDias(H, -6) + ' 08:40:00', new Date(Date.now() - 26 * 3600e3).toISOString(), 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15', '177.92.10.4'));
  const cli = (await db.prepare('SELECT id, nome FROM clientes ORDER BY id LIMIT 4').all());
  const pj = (await db.prepare('SELECT id, nome FROM projetos ORDER BY id LIMIT 3').all());
  const fat = (await db.prepare(`SELECT f.id, f.descricao, f.valor, c.nome FROM faturas f JOIN clientes c ON c.id=f.cliente_id WHERE f.status='paga' ORDER BY f.pago_em DESC LIMIT 3`).all());
  const rs = (f) => `${f.nome} · ${f.descricao} · R$ ${Number(f.valor).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
  const A = [ // [dias atrás, hh:mm, usuário, ação, entidade, id, resumo]
    [0, '08:52', 'marina', 'login', 'sessao', null, 'senha'],
    [0, '09:05', 'rafael', 'login', 'sessao', null, 'senha'],
    [0, '09:14', 'rafael', 'cobranca_marcada', 'cobranca', fat[0]?.id, fat[0] && rs(fat[0])],
    [0, '09:31', 'livia', 'cartao_movido', 'cartao', null, `Cardápio de verão → Revisão`],
    [0, '10:02', 'marina', 'acesso_criado', 'usuario', joana, 'Joana Prado (membro)'],
    [0, '10:20', 'beatriz', 'proposta_enviada', 'proposta', null, 'Identidade + redes · Bistrô Lume'],
    [0, '11:08', null, 'login_falha', 'sessao', null, 'joana@estudiopiata.com'],
    [0, '11:40', 'caio', 'cartao_concluido', 'cartao', null, `Posts da semana → Entregue`],
    [1, '09:12', 'rafael', 'fatura_paga', 'fatura', fat[1]?.id, fat[1] && rs(fat[1])],
    [1, '10:45', 'beatriz', 'lead_movido', 'lead', null, 'Studio Pilates Ar → Negociação'],
    [1, '14:03', 'marina', 'marca_arquivo', 'marca', null, `Aurora — Manual da marca v2.pdf · ${cli[0]?.nome}`],
    [1, '15:30', 'livia', 'cartao_criado', 'cartao', null, `Ícones do app · ${pj[0]?.nome}`],
    [1, '17:52', 'rafael', 'conta_paga', 'conta', null, 'Adobe Creative Cloud'],
    [2, '09:20', 'beatriz', 'lead_criado', 'lead', null, 'Ótica Visão Clara'],
    [2, '11:00', 'marina', 'projeto_criado', 'projeto', pj[1]?.id, pj[1]?.nome],
    [2, '16:41', 'rafael', 'cliente_editado', 'cliente', cli[1]?.id, cli[1]?.nome],
    [3, '10:15', 'marina', '2fa_desligado', 'usuario', null, 'verificação em 2 etapas desligada'],
    [3, '13:37', 'caio', 'cartao_movido', 'cartao', null, 'Reels lançamento → Aprovação do cliente'],
    [4, '09:02', 'rafael', 'contrato_criado', 'contrato', null, cli[2]?.nome],
    [4, '15:22', 'beatriz', 'proposta_ganha', 'proposta', null, 'Gestão de redes · Padaria Trigo'],
    [5, '10:30', 'rafael', 'fatura_paga', 'fatura', fat[2]?.id, fat[2] && rs(fat[2])],
    [6, '18:10', 'marina', 'acesso_desativado', 'usuario', null, 'Pedro (freela)'],
  ];
  const insA = db.prepare('INSERT INTO atividades (usuario_id, acao, entidade, entidade_id, resumo, ip, criado_em) VALUES (?,?,?,?,?,?,?)');
  for (const [d, hm, u, acao, ent, eid, res] of A) await insA.run(u ? U[u] : null, acao, ent, eid ?? null, res || null, '177.92.10.4', `${addDias(H, -d)} ${hm}:00`);
  prov.joana = joana;
}
