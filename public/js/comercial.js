/* Comercial: funil de leads (kanban) e propostas. */
const ETAPAS = [['novo', 'Novo'], ['contato', 'Contato'], ['proposta', 'Proposta enviada'], ['negociacao', 'Negociação'], ['ganho', 'Ganho'], ['perdido', 'Perdido']];
const ST_PROP = { rascunho: 'Rascunho', enviada: 'Enviada', ganha: 'Ganha', perdida: 'Perdida' };
const tagProp = (s) => `<span class="tag pr-${s}">${ST_PROP[s] || s}</span>`;

Object.assign(views, {
  async funil() {
    const l = await api('/leads'); views._leads = l;
    const aberto = l.filter((x) => !['ganho', 'perdido'].includes(x.etapa));
    const pipeline = aberto.reduce((s, x) => s + Number(x.proposta_mensal || x.valor_estimado || 0), 0);
    return cab('Funil', `${aberto.length} oportunidade(s) abertas · <span class="num">${brl(pipeline)}</span>/mês em jogo`, `<button class="pri" onclick="editLead()">${ic('mais_')}Novo lead</button>`) +
      `<div class="quadro funil" data-kanban id="kb"><p class="dica">Arraste pela alça ou use “Mover para…”. Ganhos e perdidos ficam 90 dias.</p><div class="quadro-rolagem">${ETAPAS.map(([e, nome]) => {
        const cs = l.filter((x) => x.etapa === e);
        const soma = cs.reduce((s, x) => s + Number(x.proposta_mensal || x.valor_estimado || 0), 0);
        return `<section class="col et-${e} ${e === 'ganho' ? 'final' : ''}" aria-label="${nome}"><header class="col-cab"><h2>${nome}</h2><span class="col-n num">${cs.length}</span><span class="sp"></span><span class="col-v num">${soma ? brlCurto(soma) : ''}</span></header>
          <div class="lista" data-col="${e}">${cs.map(leadHtml).join('')}${e === 'novo' ? `<button type="button" class="add-cartao" onclick="editLead()">${ic('mais_')}Adicionar lead</button>` : ''}</div></section>`;
      }).join('')}</div></div>`;
  },
  funilApos() {
    ativarKanban($('#kb'), {
      aoSoltar: async (id, etapa, pos) => {
        let motivo = null;
        if (etapa === 'perdido') motivo = await pedir('Por que perdemos?', 'Motivo (opcional)', { ok: 'Registrar' });
        if (etapa === 'ganho') toast('Para virar cliente, abra uma proposta e use “Converter em cliente”.');
        await api(`/leads/${id}/mover`, { method: 'POST', body: { etapa, posicao: pos, motivo_perda: motivo } });
      },
    });
  },

  async propostas() {
    const st = views._prst || '';
    const l = await api('/propostas' + (st ? '?status=' + st : ''));
    return cab('Propostas', `${l.length} proposta(s)`, `<button class="pri" onclick="novaProposta()">${ic('mais_')}Nova proposta</button>`) +
      `<div class="bar">${seg([['', 'Todas'], ['rascunho', 'Rascunhos'], ['enviada', 'Enviadas'], ['ganha', 'Ganhas'], ['perdida', 'Perdidas']], st, 'filtroProp', 'Situação')}</div>` +
      tb(`<tr><th>Proposta</th><th>Validade</th><th>Status</th><th class="n">Mensal</th><th class="n">Único</th><th></th></tr>
      ${l.map((p) => `<tr><td data-m="a"><a class="lk" href="#" onclick="abrirProposta(${p.id});return false">${esc(p.titulo)}</a><div class="sub">${esc(p.lead_nome)}${p.contato ? ' · ' + esc(p.contato) : ''}</div></td>
        <td class="num" data-m="lin" data-l="Validade">${p.validade ? dt(p.validade) : '—'}${p.validade && p.validade < hoje() && ['rascunho', 'enviada'].includes(p.status) ? ' <span class="tag vencida">expirada</span>' : ''}</td>
        <td data-m="b2">${tagProp(p.status)}</td>
        <td class="n" data-m="b"><b class="num">${p.mensal ? brl(p.mensal) : '—'}</b></td>
        <td class="n num" data-m="lin" data-l="Único">${p.unico ? brl(p.unico) : '—'}</td>
        <td class="acoes"><button class="sm" onclick="abrirProposta(${p.id})">Abrir</button></td></tr>`).join('') || vazio(6, 'Nenhuma proposta. Crie a partir de um lead do funil.')}`);
  },
});
function filtroProp(v) { views._prst = v; render(true); }

function leadHtml(x) {
  const v = Number(x.proposta_mensal || x.valor_estimado || 0);
  return `<article class="cartao lead" data-id="${x.id}">
    <button type="button" class="alca" aria-label="Arrastar ${esc(x.nome)}" title="Arrastar">${ic('alca')}</button>
    <button type="button" class="c-abrir" onclick="abrirLead(${x.id})">
      <span class="c-tit">${esc(x.nome)}</span>
      <span class="sub">${esc([x.contato, x.segmento].filter(Boolean).join(' · ') || x.origem || '')}</span>
      <span class="c-meta">${v ? `<span class="valor num">${brl(v)}${x.proposta_mensal ? '/mês' : ''}</span>` : ''}${x.propostas ? `<span class="mini">${ic('documento')}${x.propostas}</span>` : ''}<span class="avs">${x.responsavel_id ? avatar({ id: x.responsavel_id, nome: x.responsavel_nome }, 'p') : ''}</span></span>
      ${x.etapa === 'perdido' && x.motivo_perda ? `<span class="sub motivo">${esc(x.motivo_perda)}</span>` : ''}
    </button>
    <button type="button" class="mover" aria-haspopup="menu" aria-expanded="false" aria-label="Mover ${esc(x.nome)} para…" title="Mover para…" onclick="menuMoverLead(this, ${x.id})">${ic('seta')}</button>
  </article>`;
}
function menuMoverLead(btn, id) {
  const atual = views._leads.find((x) => x.id === id)?.etapa;
  abrirMenu(btn, [{ titulo: 'Mover para' }, ...ETAPAS.map(([e, nome]) => ({ t: nome, ic: e === atual ? 'ok' : 'seta', atual: e === atual,
    fn: async () => { if (e === atual) return; let motivo = null; if (e === 'perdido') motivo = await pedir('Por que perdemos?', 'Motivo (opcional)', { ok: 'Registrar' });
      await api(`/leads/${id}/mover`, { method: 'POST', body: { etapa: e, motivo_perda: motivo } }); views._leads.find((x) => x.id === id).etapa = e; moverNoDom($('#kb'), id, e); toast(`Movido para ${nome}`); } }))]);
}

async function editLead(l = {}) {
  form(l.id ? 'Editar lead' : 'Novo lead', [
    { n: 'nome', l: 'Empresa', v: l.nome, req: 1, lg: 1 }, { n: 'contato', l: 'Contato', v: l.contato }, { n: 'telefone', l: 'WhatsApp', t: 'tel', v: l.telefone },
    { n: 'email', l: 'E-mail', t: 'email', v: l.email }, { n: 'segmento', l: 'Segmento', v: l.segmento }, { n: 'origem', l: 'Origem', v: l.origem, ph: 'Indicação, Instagram, site…' },
    { n: 'valor_estimado', l: 'Valor estimado (R$/mês)', t: 'number', v: l.valor_estimado },
    { n: 'responsavel_id', l: 'Responsável', t: 'select', v: l.responsavel_id ?? EU.id, op: opcoesEquipe() },
    { n: 'observacoes', l: 'Observações', t: 'textarea', v: l.observacoes, lg: 1 }],
    (d) => api(l.id ? '/leads/' + l.id : '/leads', { method: l.id ? 'PUT' : 'POST', body: d }),
    { esquerda: l.id ? `<button type="button" class="ghost danger" onclick="excluirLead(${l.id})">${ic('lixo')}Excluir</button>` : '' });
}
async function excluirLead(id) {
  if (!(await confirmar('Excluir o lead e as propostas dele?', { titulo: 'Excluir lead', ok: 'Excluir', perigo: true }))) return;
  await api('/leads/' + id, { method: 'DELETE' }); fecharDlg($('#dlg')); render(true);
}
async function abrirLead(id) {
  const l = await api('/leads/' + id); views._lead = l;
  const f = $('#dlg-form');
  const et = Object.fromEntries(ETAPAS)[l.etapa];
  f.innerHTML = `<div class="c-cab"><p class="muted">Lead · <b>${esc(et)}</b></p><button type="button" class="ghost ico" value="cancel" aria-label="Fechar">${ic('x')}</button></div>
    <h3>${esc(l.nome)}</h3>
    <dl class="ficha">${[['Contato', l.contato], ['WhatsApp', l.telefone], ['E-mail', l.email], ['Segmento', l.segmento], ['Origem', l.origem], ['Responsável', l.responsavel_nome], ['Estimado', l.valor_estimado ? brl(l.valor_estimado) + '/mês' : '']].filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${l.observacoes ? `<p class="obs">${esc(l.observacoes)}</p>` : ''}${l.motivo_perda ? `<p class="obs">Perdido: ${esc(l.motivo_perda)}</p>` : ''}
    <section class="c-sec"><h4>${ic('documento')}Propostas</h4>
      <ul class="lista-simples">${l.propostas.map((p) => `<li><button type="button" class="linha-bt" onclick="abrirProposta(${p.id})"><span><b>${esc(p.titulo)}</b><span class="sub">${p.mensal ? brl(p.mensal) + '/mês' : ''}${p.mensal && p.unico ? ' + ' : ''}${p.unico ? brl(p.unico) + ' único' : ''}</span></span>${tagProp(p.status)}</button></li>`).join('') || '<li class="muted">Nenhuma proposta ainda.</li>'}</ul></section>
    <div class="acts"><button type="button" onclick="editLead(views._lead)">${ic('lapis')}Editar</button>${l.cliente_id ? '' : `<span class="sp"></span><button type="button" class="pri" onclick="novaProposta(${l.id})">${ic('mais_')}Nova proposta</button>`}</div>`;
  f.onsubmit = (e) => e.preventDefault();
  if (!$('#dlg').open) $('#dlg').showModal();
}

/** Editor de proposta: itens do catálogo ou livres, quantidade, valor, recorrente/pontual. */
async function novaProposta(leadId, p = null) {
  const [servicos, leads] = await Promise.all([api('/comercial/servicos'), api('/leads')]);
  views._servicos = servicos;
  const abertos = leads.filter((x) => !['ganho', 'perdido'].includes(x.etapa) || x.id === leadId);
  if (!abertos.length) { toast('Cadastre um lead no funil primeiro'); return; }
  const itens = p?.itens?.length ? p.itens : [{ plano_id: servicos[0]?.id || '', descricao: servicos[0]?.nome || '', quantidade: 1, valor_unit: servicos[0]?.valor || 0, recorrente: 1 }];
  const f = $('#dlg-form'); const d = $('#dlg'); d.classList.add('largo');
  f.innerHTML = `<h3>${p ? 'Editar proposta' : 'Nova proposta'}</h3>
    <div class="grade-form">
      <label class="lg">Para<select id="pp_lead" ${p ? 'disabled' : ''}>${abertos.map((x) => `<option value="${x.id}" ${x.id === (p?.lead_id || leadId) ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>
      <label class="lg">Título<input id="pp_tit" required maxlength="160" value="${esc(p?.titulo || 'Gestão de marca e redes')}"></label>
      <label>Validade<input id="pp_val" type="date" value="${esc(p?.validade || somarDias(hoje(), 15))}"></label>
    </div>
    <fieldset class="itens"><legend>Itens</legend><div id="pp_itens">${itens.map(itemPropHtml).join('')}</div>
      <button type="button" onclick="$('#pp_itens').insertAdjacentHTML('beforeend', itemPropHtml({quantidade:1, valor_unit:0, recorrente:1}));totalProp()">${ic('mais_')}Adicionar item</button></fieldset>
    <div class="totais" id="pp_tot" aria-live="polite"></div>
    <label>Observações <span class="opc">(entram no texto da proposta)</span><textarea id="pp_obs" rows="3">${esc(p?.observacoes || '')}</textarea></label>
    <div class="acts"><span class="sp"></span><button type="button" value="cancel">Cancelar</button><button class="pri">Salvar proposta</button></div>`;
  f.oninput = (e) => { if (e.target.matches('.it-serv')) aplicarServico(e.target); totalProp(); };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const body = { lead_id: Number($('#pp_lead').value), titulo: $('#pp_tit').value, validade: $('#pp_val').value, observacoes: $('#pp_obs').value,
      itens: $$('.item-prop').map((el) => ({ plano_id: el.querySelector('.it-serv').value || null, descricao: el.querySelector('.it-desc').value, quantidade: el.querySelector('.it-qtd').value, valor_unit: el.querySelector('.it-val').value, recorrente: el.querySelector('.it-rec').value === '1' })) };
    const r = await api(p ? '/propostas/' + p.id : '/propostas', { method: p ? 'PUT' : 'POST', body });
    toast('Proposta salva'); d.classList.remove('largo'); fecharDlg(d);
    await espera(semMovimento() ? 0 : 220); abrirProposta(p ? p.id : r.id);
  };
  d.addEventListener('close', () => d.classList.remove('largo'), { once: true });
  if (!d.open) d.showModal();
  totalProp();
}
function itemPropHtml(i) {
  const s = views._servicos || [];
  return `<div class="item-prop">
    <label>Serviço<select class="it-serv"><option value="">Item livre</option>${s.map((x) => `<option value="${x.id}" ${String(x.id) === String(i.plano_id) ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>
    <label class="it-d">Descrição<input class="it-desc" required value="${esc(i.descricao || '')}"></label>
    <label>Qtd.<input class="it-qtd" type="number" min="0.01" step="0.01" inputmode="decimal" value="${esc(i.quantidade ?? 1)}"></label>
    <label>Valor (R$)<input class="it-val" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(i.valor_unit ?? 0)}"></label>
    <label>Cobrança<select class="it-rec"><option value="1" ${i.recorrente ? 'selected' : ''}>Mensal</option><option value="0" ${i.recorrente ? '' : 'selected'}>Único</option></select></label>
    <button type="button" class="ghost ico" aria-label="Remover item" onclick="this.closest('.item-prop').remove();totalProp()">${ic('lixo')}</button></div>`;
}
function aplicarServico(sel) {
  const s = (views._servicos || []).find((x) => String(x.id) === sel.value); if (!s) return;
  const el = sel.closest('.item-prop'); el.querySelector('.it-desc').value = s.nome; el.querySelector('.it-val').value = s.valor;
}
function totalProp() {
  let m = 0, u = 0;
  $$('.item-prop').forEach((el) => { const v = Number(el.querySelector('.it-qtd').value || 0) * Number(el.querySelector('.it-val').value || 0); if (el.querySelector('.it-rec').value === '1') m += v; else u += v; });
  $('#pp_tot').innerHTML = `<div><small>Mensal</small><b class="num">${brl(m)}</b></div><div><small>Único</small><b class="num">${brl(u)}</b></div>`;
}

async function abrirProposta(id) {
  const [p, t] = await Promise.all([api('/propostas/' + id), api(`/propostas/${id}/texto`)]);
  views._prop = p; views._propTxt = t;
  const f = $('#dlg-form'); const d = $('#dlg'); d.classList.add('largo');
  const fechada = !!p.convertida_em || p.status === 'perdida';
  f.innerHTML = `<div class="c-cab"><p class="muted">${esc(p.lead_nome)} · ${tagProp(p.status)}</p><button type="button" class="ghost ico" value="cancel" aria-label="Fechar">${ic('x')}</button></div>
    <h3>${esc(p.titulo)}</h3>
    ${tb(`<tr><th>Item</th><th class="n">Qtd.</th><th class="n">Total</th></tr>${p.itens.map((i) => `<tr><td data-m="a">${esc(i.descricao)}<div class="sub">${i.recorrente ? 'Mensal' : 'Pagamento único'}</div></td><td class="n num" data-m="lin" data-l="Qtd.">${String(i.quantidade).replace('.', ',')} × ${brl(i.valor_unit)}</td><td class="n" data-m="b"><b class="num">${brl(i.total)}${i.recorrente ? '/mês' : ''}</b></td></tr>`).join('')}`)}
    <div class="totais"><div><small>Mensal</small><b class="num">${brl(p.mensal)}</b></div><div><small>Único</small><b class="num">${brl(p.unico)}</b></div>${p.validade ? `<div><small>Validade</small><b class="num">${dt(p.validade)}</b></div>` : ''}</div>
    <section class="c-sec"><h4>${ic('whatsapp')}Texto para o WhatsApp</h4><div class="msg-prev"><pre>${fmtWa(t.texto)}</pre></div>
      <div class="acts-inline"><button type="button" onclick="copiarTexto(views._propTxt.texto, 'Proposta copiada')">${ic('copiar')}Copiar texto</button>${t.link ? `<button type="button" onclick="window.open(views._propTxt.link, '_blank', 'noopener')">${ic('whatsapp')}Abrir WhatsApp</button>` : ''}</div></section>
    ${p.convertida_em ? `<p class="aviso-ok">${ic('ok')}Convertida em cliente em ${dt(p.convertida_em)}. Veja em Financeiro → Contratos.</p>` : ''}
    <div class="acts">${fechada ? '' : `<button type="button" onclick="novaProposta(null, views._prop)">${ic('lapis')}Editar</button>
      ${p.status === 'rascunho' ? `<button type="button" onclick="statusProp(${p.id}, 'enviada')">${ic('envio')}Marcar enviada</button>` : ''}
      <button type="button" class="ghost danger" onclick="statusProp(${p.id}, 'perdida')">Perdida</button><span class="sp"></span>
      <button type="button" class="pri" onclick="converterProp(${p.id})">${ic('ok')}Ganhamos — converter em cliente</button>`}</div>`;
  f.onsubmit = (e) => e.preventDefault();
  d.addEventListener('close', () => d.classList.remove('largo'), { once: true });
  if (!d.open) d.showModal();
}
async function statusProp(id, status) {
  await api(`/propostas/${id}/status`, { method: 'POST', body: { status } });
  toast(status === 'enviada' ? 'Proposta marcada como enviada' : 'Proposta marcada como perdida'); abrirProposta(id); if (location.hash.match(/propostas|funil/)) render(true);
}
async function converterProp(id) {
  const p = views._prop; const setores = await api('/setores');
  form('Converter em cliente', [
    { n: 'telefone', l: 'WhatsApp de cobrança', t: 'tel', v: p.telefone || '', req: !p.cliente_id, lg: 1 },
    { n: 'documento', l: 'CNPJ ou CPF' },
    { n: 'dia_vencimento', l: 'Dia do vencimento', t: 'number', v: 10, req: 1 },
    { n: 'criar_projeto', l: 'Abrir projeto?', t: 'select', v: '1', op: [['1', 'Sim, com o quadro padrão'], ['0', 'Não agora']] },
    { n: 'setor_id', l: 'Setor do projeto', t: 'select', v: setores.find((s) => s.slug === 'design')?.id || '', op: [['', '—'], ...setores.map((s) => [s.id, s.nome])] }],
    async (d) => {
      const r = await api(`/propostas/${id}/converter`, { method: 'POST', body: { ...d, criar_projeto: d.criar_projeto === '1' } });
      toast(`Cliente criado com ${r.contratos.length} contrato(s)${r.faturas.length ? ` e ${r.faturas.length} fatura(s)` : ''}${r.projeto_id ? ' e projeto aberto' : ''}`);
      if (r.projeto_id) setTimeout(() => { location.hash = 'quadro/' + r.projeto_id; }, 400);
    }, { ok: 'Converter', sub: `${esc(p.lead_nome)}: itens mensais viram contratos; itens únicos viram fatura.` });
}
