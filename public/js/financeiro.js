/* Financeiro completo: contas a pagar, fornecedores, fluxo de caixa e resultado do mês (gráficos SVG próprios). */
const CATS = { fornecedores: 'Fornecedores', freelas: 'Freelas', ferramentas: 'Ferramentas e assinaturas', impostos: 'Impostos e taxas', pessoal: 'Equipe e pró-labore', aluguel: 'Aluguel e estrutura', marketing: 'Marketing próprio', outros: 'Outros' };
const TIPO_FORN = { fornecedor: 'Fornecedor', freela: 'Freela', ferramenta: 'Ferramenta', governo: 'Governo / impostos' };
const mesAtual = () => hoje().slice(0, 7);
const somaMes = (m, n) => { const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

Object.assign(views, {
  async pagar() {
    const st = views._cpst || 'pendente';
    const l = await api('/contas-pagar?status=' + st); views._contas = l;
    const h = hoje(); const total = l.reduce((s, c) => s + c.valor, 0);
    const venc = l.filter((c) => c.status === 'pendente' && c.vencimento < h);
    return cab('A pagar', `${l.length} conta(s) · <span class="num">${brl(total)}</span>${venc.length ? ` · <span class="atraso-v">${venc.length} vencida(s)</span>` : ''}`,
      `<button onclick="location.hash='fornecedores'">${ic('fornecedor')}Fornecedores</button><button class="pri" onclick="editConta()">${ic('mais_')}Nova despesa</button>`) +
      `<div class="bar">${seg([['pendente', 'Em aberto'], ['vencida', 'Vencidas'], ['paga', 'Pagas'], ['cancelada', 'Canceladas'], ['todas', 'Todas']], st, 'filtroContas', 'Situação')}</div>` +
      tb(`<tr><th>Vencimento</th><th>Despesa</th><th>Categoria</th><th>Status</th><th class="n">Valor</th><th></th></tr>
      ${l.map((c, i) => { const s = c.status === 'pendente' && c.vencimento < h ? 'vencida' : c.status;
        return `<tr><td class="num" data-m="esconde">${dt(c.vencimento)}</td>
        <td data-m="a" class="nome"><b>${esc(c.descricao)}</b>${c.recorrente ? ' <span class="chip">mensal</span>' : ''}<div class="sub">${esc(c.fornecedor_nome || 'Sem fornecedor')}<span class="so-m"> · vence ${dtCurta(c.vencimento)}</span></div></td>
        <td data-m="lin" data-l="Categoria">${esc(CATS[c.categoria] || c.categoria)}</td>
        <td data-m="b2">${tag(s, s === 'paga' && c.pago_em ? 'Paga em ' + dtCurta(c.pago_em) : null)}</td>
        <td class="n" data-m="b"><b class="num">${brl(c.valor)}</b></td>
        <td class="acoes">${c.status === 'pendente' ? `<button class="sm" onclick="contaAcao(${c.id},'pagar')">${ic('ok')}Pagar</button>` : ''}${btnMenu('menuConta', i, 'Ações da despesa')}</td></tr>`; }).join('') || vazio(6, 'Nenhuma conta aqui.')}`);
  },

  async fornecedores() {
    const l = await api('/fornecedores'); views._forns = l;
    return cab('Fornecedores', 'Gráficas, freelas, ferramentas e órgãos de imposto.', `<button class="pri" onclick="editForn()">${ic('mais_')}Novo fornecedor</button>`) +
      tb(`<tr><th>Nome</th><th>Tipo</th><th>Pix</th><th class="n">Pago em 12 meses</th><th></th></tr>
      ${l.map((f, i) => `<tr><td data-m="a"><b>${esc(f.nome)}</b><div class="sub">${esc([f.contato, f.telefone].filter(Boolean).join(' · ') || '—')}</div></td>
        <td data-m="lin" data-l="Tipo">${esc(TIPO_FORN[f.tipo] || f.tipo)}${f.pendentes ? ` · <span class="muted">${f.pendentes} em aberto</span>` : ''}</td>
        <td data-m="lin" data-l="Pix" class="num">${esc(f.pix || '—')}</td>
        <td class="n" data-m="b"><b class="num">${brl(f.pago_12m)}</b></td>
        <td class="acoes"><button class="sm" onclick="editForn(views._forns[${i}])">${ic('lapis')}Editar</button></td></tr>`).join('') || vazio(5, 'Cadastre quem a agência paga: freelas, gráfica, Adobe, contador…')}`);
  },

  async fluxo() {
    const f = await api('/financeiro/fluxo?passados=6&futuros=3');
    const atual = f.meses.find((m) => m.tipo === 'atual');
    const ult = f.meses.at(-1);
    return cab('Fluxo de caixa', 'Entradas e saídas por mês: realizado até aqui, previsto daqui para frente.', `<button onclick="caixaInicial(${f.caixa_inicial})">${ic('lapis')}Saldo inicial</button>`) +
      `<section class="kpis fluxo-kpis palco">
        <div><small>Saldo hoje</small><b class="num ${f.saldo_hoje < 0 ? 'neg' : ''}">${brl(f.saldo_hoje)}</b><span class="sub">em caixa, pelo que foi pago e recebido</span></div>
        <div><small>Fim de ${MESES_LONGOS[Number(atual.mes.slice(5)) - 1]}</small><b class="num ${atual.saldo < 0 ? 'neg' : ''}">${brl(atual.saldo)}${delta(atual.saldo - f.saldo_hoje, 'em relação a hoje')}</b><span class="sub">se tudo em aberto for pago/recebido</span></div>
        <div><small>Projeção ${MESES[Number(ult.mes.slice(5)) - 1]}/${ult.mes.slice(2, 4)}</small><b class="num ${ult.saldo < 0 ? 'neg' : ''}">${brl(ult.saldo)}${delta(ult.saldo - f.saldo_hoje, 'em relação a hoje')}</b><span class="sub">com contratos e despesas recorrentes</span></div>
      </section>
      ${graficoFluxo(f.meses)}
      ${secao('Mês a mês')}
      ${tb(`<tr><th>Mês</th><th class="n">Entradas</th><th class="n">Saídas</th><th class="n">Resultado</th><th class="n">Saldo</th></tr>
      ${f.meses.map((m) => { const ent = m.entradas + m.a_receber; const sai = m.saidas + m.a_pagar;
        return `<tr class="${m.tipo}"><td data-m="a"><b>${nomeMes(m.mes)}</b><div class="sub">${{ realizado: 'Realizado', atual: 'Mês atual', projetado: 'Projeção' }[m.tipo]}</div></td>
        <td class="n num" data-m="lin" data-l="Entradas">${brl(ent)}${m.a_receber && m.entradas ? `<div class="sub">${brl(m.a_receber)} a receber</div>` : ''}</td>
        <td class="n num" data-m="lin" data-l="Saídas">${brl(sai)}${m.a_pagar && m.saidas ? `<div class="sub">${brl(m.a_pagar)} a pagar</div>` : ''}</td>
        <td class="n num ${m.resultado < 0 ? 'neg' : ''}" data-m="lin" data-l="Resultado">${m.resultado > 0 ? '+' : ''}${brl(m.resultado)}</td>
        <td class="n" data-m="b"><b class="num ${m.saldo < 0 ? 'neg' : ''}">${brl(m.saldo)}</b></td></tr>`; }).join('')}`)}`;
  },

  async resultado(mes) {
    const m = mes || mesAtual();
    const r = await api('/financeiro/resultado?mes=' + m);
    const maxCat = Math.max(1, ...r.categorias.map((c) => c.v));
    return cab('Resultado do mês', 'Regime de caixa: o que entrou e saiu de fato no mês.') +
      `<div class="bar mes-nav"><a class="btn ghost ico" href="#resultado/${somaMes(m, -1)}" aria-label="Mês anterior">${ic('voltar')}</a><b class="mes-nome">${nomeMes(m)}</b>
        ${m < mesAtual() ? `<a class="btn ghost ico" href="#resultado/${somaMes(m, 1)}" aria-label="Próximo mês">${ic('seta')}</a>` : '<span class="btn-esp"></span>'}</div>
      <section class="dre">
        <div class="dre-l"><span>Receita recebida</span><b class="num">${brl(r.receita)}</b></div>
        <div class="dre-l menos"><span>Despesas pagas</span><b class="num">− ${brl(r.despesas)}</b></div>
        <div class="dre-l total ${r.lucro < 0 ? 'neg' : ''}"><span>${r.lucro < 0 ? 'Prejuízo' : 'Lucro'}</span><b class="num">${brl(r.lucro)}</b><small class="num">margem ${Math.round(r.margem * 100)}%</small></div>
        ${r.a_receber || r.a_pagar ? `<p class="muted dre-nota">Ainda no mês: <span class="num">${brl(r.a_receber)}</span> a receber e <span class="num">${brl(r.a_pagar)}</span> a pagar.</p>` : ''}
      </section>
      <div class="duo">
        <section>${secao('Despesas por categoria')}<ol class="barras-h">${r.categorias.map((c) => `<li><span class="bh-n">${esc(c.nome)}</span><span class="bh-v num">${brl(c.v)}</span><span class="medida"><i style="transform:scaleX(${(c.v / maxCat).toFixed(3)})"></i></span></li>`).join('') || '<li class="muted">Nenhuma despesa paga neste mês.</li>'}</ol></section>
        <section>${secao('Receita por cliente')}<ol class="rank">${r.clientes.map((c) => `<li><span>${esc(c.nome)}</span><span class="fig num">${brl(c.v)}</span><span class="medida"><i style="transform:scaleX(${(c.v / Math.max(1, r.clientes[0].v)).toFixed(3)})"></i></span></li>`).join('') || '<li class="muted">Nada recebido neste mês.</li>'}</ol></section>
      </div>`;
  },
});
function filtroContas(v) { views._cpst = v; render(true); }

/** Barras agrupadas (entradas × saídas) + linha de saldo. Projeção com contorno tracejado. */
function graficoFluxo(meses) {
  const estreito = innerWidth < 761;
  const W = estreito ? 360 : 760, H = 300, topo = 24, base = H - 34, larg = estreito ? 16 : 30, gap = 2;
  const vals = meses.flatMap((m) => [m.entradas + m.a_receber, m.saidas + m.a_pagar]);
  const saldos = meses.map((m) => m.saldo);
  // barras na faixa de baixo (escala dos fluxos); saldo na faixa de cima (escala própria)
  const meio = topo + (base - topo) * 0.42;
  const max = Math.max(1, ...vals) * 1.05;
  const y = (v) => base - (Math.max(0, v) / max) * (base - meio - 12);
  const sMin = Math.min(...saldos), sMax = Math.max(...saldos), sAmp = sMax - sMin || 1;
  const ys = (v) => meio - 8 - ((v - sMin) / sAmp) * (meio - 8 - topo - 14);
  const passo = W / meses.length;
  const barras = meses.map((m, i) => {
    const cx = i * passo + passo / 2; const proj = m.tipo !== 'realizado';
    const ent = m.entradas + m.a_receber, sai = m.saidas + m.a_pagar;
    const b = (v, x, cls) => `<rect class="barra ${cls} ${proj ? 'proj' : ''}" style="--i:${i};fill:url(#${cls === 'ent' ? 'gEnt' : 'gSai'})" mask="url(#${cls === 'ent' ? 'mL1' : 'mL2'})" x="${x.toFixed(1)}" y="${y(v).toFixed(1)}" width="${larg}" height="${Math.max(0.5, base - y(v)).toFixed(1)}"/>${v > 0 ? `<rect class="barra til-cap ${cls}" style="--i:${i}" x="${x.toFixed(1)}" y="${y(v).toFixed(1)}" width="${larg}" height="4"/>` : ''}`;
    return b(ent, cx - larg - gap / 2, 'ent') + b(sai, cx + gap / 2, 'sai') +
      `<text x="${cx}" y="${H - 12}" text-anchor="middle" class="${m.tipo === 'atual' ? 'atual' : ''}">${MESES[Number(m.mes.slice(5)) - 1]}${m.mes.endsWith('-01') ? ' ' + m.mes.slice(2, 4) : ''}</text>`;
  }).join('');
  const pts = meses.map((m, i) => [i * passo + passo / 2, ys(m.saldo)]);
  const iAtual = meses.findIndex((m) => m.tipo === 'atual');
  const linha = (a, b, cls) => `<polyline class="saldo ${cls}" points="${pts.slice(a, b).map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')}"/>`;
  const rot = (i, anc) => `<text class="v" x="${pts[i][0].toFixed(1)}" y="${(pts[i][1] - 10).toFixed(1)}" text-anchor="${anc}">${brlCurto(meses[i].saldo)}</text>`;
  const zero = '';
  const desc = meses.map((m) => `${nomeMes(m.mes)}: entradas ${brl(m.entradas + m.a_receber)}, saídas ${brl(m.saidas + m.a_pagar)}, saldo ${brl(m.saldo)}`).join('; ');
  return `<figure class="fig-fluxo"><svg class="grafico fluxo" viewBox="0 0 ${W} ${H}" role="img" aria-label="Fluxo de caixa. ${esc(desc)}">
    ${tilDefs(meio, base, W, H)}${iAtual >= 0 ? `<rect class="faixa-hoje" style="fill:var(--flow, #C4D1FF)" x="${(iAtual * passo + 2).toFixed(1)}" y="${topo - 4}" width="${(passo - 4).toFixed(1)}" height="${(base - topo + 4).toFixed(1)}"/><text class="rot-hoje" x="${(iAtual * passo + passo / 2).toFixed(1)}" y="${topo - 8}" text-anchor="middle">hoje</text>` : ''}${iAtual >= 0 ? `<rect class="faixa-proj" x="${(iAtual * passo).toFixed(1)}" y="0" width="${(W - iAtual * passo).toFixed(1)}" height="${base}"/>` : ''}<text class="rot-faixa" x="4" y="${topo - 6}">Saldo acumulado</text><text class="rot-faixa" x="4" y="${(meio + 14).toFixed(1)}">Entradas × saídas</text>
    ${barras}<line class="base" x1="0" x2="${W}" y1="${base}" y2="${base}"/><line class="guia" x1="0" x2="${W}" y1="${meio.toFixed(1)}" y2="${meio.toFixed(1)}"/>${rot(0, 'start')}${rot(iAtual, 'middle')}${rot(meses.length - 1, 'end')}
    ${linha(0, iAtual + 1, '')}${linha(iAtual, meses.length, 'proj')}
    ${pts.map((p, i) => `<circle class="ponto ${meses[i].tipo !== 'realizado' ? 'proj' : ''}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.5"/>`).join('')}
  </svg><figcaption class="legenda"><span><i class="l-ent"></i>Entradas</span><span><i class="l-sai"></i>Saídas</span><span><i class="l-saldo"></i>Saldo acumulado</span><span><i class="l-proj"></i>Previsto</span></figcaption></figure>`;
}

async function caixaInicial(v) {
  const n = await pedir('Saldo inicial do caixa', 'Valor em conta antes dos lançamentos (R$)', { valor: v, tipo: 'number', ajuda: 'Base para calcular o saldo. Use o saldo bancário do início do período registrado.' });
  if (n === null) return; await api('/financeiro/caixa-inicial', { method: 'PUT', body: { valor: n } }); render(true);
}
async function editConta(c = {}) {
  const fs = await api('/fornecedores');
  form(c.id ? 'Editar despesa' : 'Nova despesa', [
    { n: 'descricao', l: 'Descrição', v: c.descricao, req: 1, lg: 1, ph: 'Ex.: Adobe Creative Cloud' },
    { n: 'valor', l: 'Valor (R$)', t: 'number', v: c.valor, req: 1 }, { n: 'vencimento', l: 'Vencimento', t: 'date', v: c.vencimento || hoje(), req: 1 },
    { n: 'categoria', l: 'Categoria', t: 'select', v: c.categoria || 'ferramentas', op: Object.entries(CATS) },
    { n: 'fornecedor_id', l: 'Fornecedor', t: 'select', v: c.fornecedor_id ?? '', op: [['', '—'], ...fs.map((f) => [f.id, f.nome])] },
    ...(c.id ? [] : [{ n: 'recorrente', l: 'Repetir', t: 'select', v: '0', op: [['0', 'Só esta vez'], ['1', 'Todo mês']] }, { n: 'paga', l: 'Situação', t: 'select', v: '0', op: [['0', 'Em aberto'], ['1', 'Já paga']] }]),
    { n: 'observacoes', l: 'Observações', t: 'textarea', v: c.observacoes, lg: 1 }],
    (d) => api(c.id ? '/contas-pagar/' + c.id : '/contas-pagar', { method: c.id ? 'PUT' : 'POST', body: { ...d, recorrente: d.recorrente === '1', paga: d.paga === '1' } }));
}
function menuConta(btn, i) {
  const c = views._contas[i];
  abrirMenu(btn, [
    { t: 'Editar', ic: 'lapis', fn: () => editConta(c) },
    c.status === 'pendente' ? { t: 'Pagar em outra data', ic: 'calendario', fn: async () => { const d = await pedir('Data do pagamento', 'Pago em', { valor: hoje(), tipo: 'date' }); if (d) contaAcao(c.id, 'pagar', { pago_em: d }); } }
      : { t: 'Reabrir', ic: 'voltar', fn: () => contaAcao(c.id, 'reabrir') },
    ...(c.recorrente ? [{ t: 'Parar de repetir', ic: 'pausa', fn: async () => { if (await confirmar('As próximas parcelas em aberto desta despesa serão removidas.', { titulo: 'Parar recorrência', ok: 'Parar' })) contaAcao(c.id, 'parar-recorrencia'); } }] : []),
    '-',
    { t: 'Cancelar', ic: 'x', perigo: true, fn: () => contaAcao(c.id, 'cancelar') },
    { t: 'Excluir', ic: 'lixo', perigo: true, fn: () => del('/contas-pagar/' + c.id, 'Excluir esta despesa?') },
  ]);
}
async function contaAcao(id, a, body = {}) {
  await api(`/contas-pagar/${id}/${a}`, { method: 'POST', body });
  toast({ pagar: 'Pagamento registrado', reabrir: 'Despesa reaberta', cancelar: 'Despesa cancelada', 'parar-recorrencia': 'Recorrência encerrada' }[a]); render(true);
}
function editForn(f = {}) {
  form(f.id ? 'Editar fornecedor' : 'Novo fornecedor', [
    { n: 'nome', l: 'Nome', v: f.nome, req: 1, lg: 1 }, { n: 'tipo', l: 'Tipo', t: 'select', v: f.tipo || 'fornecedor', op: Object.entries(TIPO_FORN) },
    { n: 'documento', l: 'CNPJ / CPF', v: f.documento }, { n: 'contato', l: 'Contato', v: f.contato }, { n: 'telefone', l: 'Telefone', t: 'tel', v: f.telefone },
    { n: 'email', l: 'E-mail', t: 'email', v: f.email }, { n: 'pix', l: 'Chave Pix', v: f.pix }, { n: 'observacoes', l: 'Observações', t: 'textarea', v: f.observacoes, lg: 1 }],
    (d) => api(f.id ? '/fornecedores/' + f.id : '/fornecedores', { method: f.id ? 'PUT' : 'POST', body: d }),
    { esquerda: f.id ? `<button type="button" class="ghost danger" onclick="fecharDlg($('#dlg'));del('/fornecedores/${f.id}', 'Excluir o fornecedor? As despesas ficam sem fornecedor.')">${ic('lixo')}Excluir</button>` : '' });
}
