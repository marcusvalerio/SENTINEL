const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dt = (s) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '');
const hoje = () => new Date().toLocaleDateString('sv-SE');
const tel = (t) => (t || '').replace(/^55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
const tag = (s, txt) => `<span class="tag ${esc(s)}">${esc(txt || s)}</span>`;

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 3500); }

async function api(path, opts = {}) {
  const r = await fetch('/api' + path, { ...opts, headers: { 'content-type': 'application/json', 'x-api-key': localStorage.chave || '' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (r.status === 401) { mostrarLogin(); throw new Error('Não autorizado'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { toast(j.erro || 'Erro'); throw new Error(j.erro); }
  return j;
}
function mostrarLogin() { $('#login').classList.remove('hidden'); $('#app').classList.add('hidden'); }
async function entrar(e) { e.preventDefault(); localStorage.chave = $('#chave').value; $('#login').classList.add('hidden'); iniciar(); }

/** Abre um formulário em diálogo. campos: [{n, l, t, v, op, req}] */
function form(titulo, campos, onSalvar, extra = '') {
  const f = $('#dlg-form');
  f.innerHTML = `<h3>${esc(titulo)}</h3>` + campos.map((c) => {
    const id = 'f_' + c.n; const req = c.req ? 'required' : '';
    let inp;
    if (c.t === 'select') inp = `<select id="${id}" ${req}>${c.op.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(c.v ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    else if (c.t === 'textarea') inp = `<textarea id="${id}" ${req}>${esc(c.v)}</textarea>`;
    else inp = `<input id="${id}" type="${c.t || 'text'}" value="${esc(c.v)}" ${req} ${c.t === 'number' ? 'step="0.01"' : ''}>`;
    return `<label>${esc(c.l)}${inp}</label>`;
  }).join('') + extra + `<div class="acts"><button value="cancel" formnovalidate>Cancelar</button><button class="pri" value="ok">Salvar</button></div>`;
  const dlg = $('#dlg');
  f.onsubmit = async (e) => {
    if (e.submitter?.value !== 'ok') return;
    e.preventDefault();
    const dados = Object.fromEntries(campos.map((c) => [c.n, $('#f_' + c.n).value]));
    try { await onSalvar(dados); dlg.close(); render(); } catch {}
  };
  dlg.showModal();
}

// ---------------- Views ----------------
const views = {
  async dashboard() {
    const d = await api('/dashboard');
    return `<h2>Painel</h2><div class="cards">
      <div class="card"><small>Clientes ativos</small><b>${d.clientes}</b></div>
      <div class="card"><small>Assinaturas ativas</small><b>${d.assinaturas}</b></div>
      <div class="card"><small>Receita recorrente (MRR)</small><b>${brl(d.mrr)}</b></div>
      <div class="card"><small>Recebido no mês</small><b>${brl(d.recebido_mes)}</b></div>
      <div class="card"><small>A receber (${d.a_receber.n})</small><b>${brl(d.a_receber.v)}</b></div>
      <div class="card"><small>Em atraso (${d.vencidas.n})</small><b style="color:#a52a1f">${brl(d.vencidas.v)}</b></div>
      <div class="card"><small>Mensagens hoje</small><b>${d.mensagens_hoje}</b></div>
      <div class="card"><small>WhatsApp</small><b>${tag(d.whatsapp.status)}</b></div></div>
      <div class="bar"><h3 style="margin:0">Próximos vencimentos</h3><span class="sp"></span>
      <button onclick="previa()">Prévia da cobrança de hoje</button><button class="pri" onclick="executar()">Enviar cobranças agora</button></div>
      ${tabelaFaturas(d.proximas)}`;
  },

  async clientes() {
    const q = views._q || '';
    const l = await api('/clientes?q=' + encodeURIComponent(q));
    return `<h2>Clientes</h2><div class="bar"><input style="max-width:280px" placeholder="Buscar nome, telefone, e-mail…" value="${esc(q)}" onchange="views._q=this.value;render()">
      <span class="sp"></span><button onclick="importar()">Importar CSV</button><button class="pri" onclick="editCliente()">+ Novo cliente</button></div>
      <table><tr><th>Nome</th><th>WhatsApp</th><th>E-mail</th><th>Origem</th><th>Assin.</th><th class="n">Em atraso</th><th></th></tr>
      ${l.map((c) => `<tr><td><a href="#" onclick="verCliente(${c.id});return false"><b>${esc(c.nome)}</b></a> ${c.ativo ? '' : tag('cancelada', 'inativo')}</td>
        <td>${tel(c.telefone)}</td><td>${esc(c.email)}</td><td class="muted">${esc(c.origem)}</td><td>${c.assinaturas_ativas}</td>
        <td class="n">${c.em_atraso ? `<b style="color:#a52a1f">${brl(c.em_atraso)}</b>` : '—'}</td>
        <td class="n"><button class="sm" onclick="editCliente(${c.id})">Editar</button></td></tr>`).join('') || '<tr><td colspan=7 class="muted">Nenhum cliente.</td></tr>'}</table>`;
  },

  async planos() {
    const l = await api('/planos');
    return `<h2>Planos</h2><div class="bar"><span class="sp"></span><button class="pri" onclick="editPlano()">+ Novo plano</button></div>
      <table><tr><th>Plano</th><th>Ciclo</th><th class="n">Valor</th><th>Assinantes</th><th></th></tr>
      ${l.map((p) => `<tr><td><b>${esc(p.nome)}</b> ${p.ativo ? '' : tag('cancelada', 'inativo')}<div class="muted">${esc(p.descricao)}</div></td><td>${p.ciclo}</td><td class="n">${brl(p.valor)}</td><td>${p.assinantes}</td>
      <td class="n"><button class="sm" onclick='editPlano(${JSON.stringify(p).replace(/'/g, '&#39;')})'>Editar</button> <button class="sm danger" onclick="del('/planos/${p.id}')">Excluir</button></td></tr>`).join('') || '<tr><td colspan=5 class="muted">Cadastre seu primeiro plano.</td></tr>'}</table>`;
  },

  async assinaturas() {
    const l = await api('/assinaturas');
    return `<h2>Assinaturas</h2><div class="bar"><span class="sp"></span><button class="pri" onclick="novaAssinatura()">+ Nova assinatura</button></div>
      <table><tr><th>Cliente</th><th>Plano</th><th class="n">Valor</th><th>Dia</th><th>Próx. venc.</th><th>Status</th><th>Auto</th><th></th></tr>
      ${l.map((a) => `<tr><td>${esc(a.cliente_nome)}</td><td>${esc(a.plano)} <span class="muted">${a.ciclo}</span></td><td class="n">${brl(a.valor_final)}</td><td>${a.dia_vencimento}</td><td>${dt(a.proximo_vencimento)}</td>
      <td>${tag(a.status)}</td><td>${a.cobranca_automatica ? '✅' : '—'}</td>
      <td class="n"><select class="sm" style="width:auto" onchange="acaoAssinatura(${a.id}, this.value)"><option value="">Ações…</option>
        ${a.status !== 'ativa' ? '<option value="ativa">Reativar</option>' : '<option value="pausada">Pausar</option>'}
        <option value="auto">${a.cobranca_automatica ? 'Desligar' : 'Ligar'} cobrança automática</option>
        <option value="valor">Alterar valor</option><option value="cancelada">Cancelar</option><option value="excluir">Excluir</option></select></td></tr>`).join('') || '<tr><td colspan=8 class="muted">Nenhuma assinatura.</td></tr>'}</table>`;
  },

  async faturas() {
    const st = views._st ?? 'pendente';
    const l = await api('/faturas?status=' + st);
    return `<h2>Faturas</h2><div class="bar">${[['pendente', 'Pendentes'], ['vencida', 'Vencidas'], ['paga', 'Pagas'], ['cancelada', 'Canceladas'], ['', 'Todas']].map(([v, t]) =>
      `<button class="${st === v ? 'pri' : ''}" onclick="views._st='${v}';render()">${t}</button>`).join('')}<span class="sp"></span><button onclick="novaFatura()">+ Cobrança avulsa</button></div>${tabelaFaturas(l)}`;
  },

  async mensagens() {
    const l = await api('/mensagens');
    return `<h2>Mensagens enviadas</h2><table><tr><th>Data</th><th>Cliente</th><th>Gatilho</th><th>Mensagem</th><th>Status</th></tr>
      ${l.map((m) => `<tr><td style="white-space:nowrap">${dt(m.enviado_em)} ${m.enviado_em.slice(11, 16)}</td><td>${esc(m.cliente_nome)}<div class="muted">${tel(m.telefone)}</div></td>
      <td>${esc(m.gatilho)}</td><td><pre>${esc(m.texto)}</pre>${m.erro ? `<div class="muted" style="color:#a52a1f">${esc(m.erro)}</div>` : ''}</td><td>${tag(m.status)}</td></tr>`).join('') || '<tr><td colspan=5 class="muted">Nada enviado ainda.</td></tr>'}</table>`;
  },

  async whatsapp() {
    const s = await api('/whatsapp');
    clearTimeout(views._wt);
    if (s.status === 'aguardando_qr' || views._conectando) views._wt = setTimeout(() => location.hash === '#whatsapp' && render(), 3000);
    if (s.status === 'conectado') views._conectando = false;
    return `<h2>WhatsApp</h2><div class="panel">
      <p>Status: ${tag(s.status)} ${s.numero ? `— número <b>${tel(s.numero)}</b>` : ''}</p>
      ${s.qr ? `<p>Abra o WhatsApp no celular → <b>Aparelhos conectados</b> → <b>Conectar aparelho</b> e leia o código:</p><img src="${s.qr}" width="280" height="280" alt="QR Code">` : ''}
      ${s.status === 'conectado' ? `<button class="danger" onclick="waAcao('desconectar')">Desconectar</button> <button onclick="testeMsg()">Enviar mensagem de teste</button>`
        : `<button class="pri" onclick="views._conectando=true;waAcao('conectar')">Conectar / gerar QR Code</button>`}
      <p class="muted">As mensagens saem do seu WhatsApp pessoal como "aparelho conectado". Os envios automáticos têm intervalo aleatório de 8–16 s entre si para reduzir o risco de bloqueio.</p></div>`;
  },

  async config() {
    const c = await api('/config');
    views._cfg = c;
    return `<h2>Régua de cobrança</h2>
      <div class="panel row"><label>Horário do envio diário<input id="c_hora" type="time" value="${esc(c.horario_envio)}"></label>
      <label>Gerar fatura quantos dias antes do vencimento<input id="c_dias" type="number" min="0" value="${esc(c.dias_gerar_fatura)}"></label>
      <label style="grid-column:1/-1">Dados de pagamento (entra em {pagamento})<textarea id="c_pag">${esc(c.pagamento)}</textarea></label></div>
      <div class="panel"><b>Etapas</b> <span class="muted">— dias: negativo = antes do vencimento, 0 = no dia, positivo = após. Variáveis: {nome} {nome_completo} {plano} {valor} {vencimento} {dias_atraso} {pagamento}</span>
      <div id="etapas">${c.regua.map(etapaHtml).join('')}</div>
      <div class="bar" style="margin-top:12px"><button onclick="$('#etapas').insertAdjacentHTML('beforeend', etapaHtml({gatilho:'etapa_'+Date.now()%1000, dias:1, ativo:true, texto:''}))">+ Etapa</button>
      <span class="sp"></span><button class="pri" onclick="salvarConfig()">Salvar</button></div></div>
      <div class="panel"><b>Integração com outros sistemas</b><p class="muted">Importe ou sincronize clientes via API (cabeçalho <code>x-api-key</code>):</p>
      <pre style="font-family:monospace;font-size:12px;background:#f5f6f8;padding:10px;border-radius:6px">POST ${location.origin}/api/clientes/importar
{ "origem": "meu-erp", "clientes": [
  { "id_externo": "123", "nome": "Maria Silva", "telefone": "11999998888",
    "email": "maria@ex.com", "plano": "Mensal Pro", "valor": 99.9, "dia_vencimento": 10 } ] }</pre></div>`;
  },
};

function etapaHtml(e) {
  return `<div class="etapa"><label>Identificador<input class="e_g" value="${esc(e.gatilho)}"></label><label>Dias<input class="e_d" type="number" value="${e.dias}"></label>
    <label>Mensagem<textarea class="e_t">${esc(e.texto)}</textarea></label>
    <label>Ativa<input class="e_a" type="checkbox" ${e.ativo ? 'checked' : ''} style="width:auto"><button class="sm danger" onclick="this.closest('.etapa').remove()">Remover</button></label></div>`;
}
async function salvarConfig() {
  const regua = [...document.querySelectorAll('.etapa')].map((el) => ({ gatilho: el.querySelector('.e_g').value.trim(), dias: Number(el.querySelector('.e_d').value), ativo: el.querySelector('.e_a').checked, texto: el.querySelector('.e_t').value }));
  await api('/config', { method: 'PUT', body: { regua, horario_envio: $('#c_hora').value, dias_gerar_fatura: $('#c_dias').value, pagamento: $('#c_pag').value } });
  toast('Configurações salvas');
}

function tabelaFaturas(l) {
  const h = hoje();
  return `<table><tr><th>Vencimento</th><th>Cliente</th><th>Descrição</th><th class="n">Valor</th><th>Status</th><th>Lembretes</th><th></th></tr>
  ${l.map((f) => { const st = f.status === 'pendente' && f.vencimento < h ? 'vencida' : f.status;
    return `<tr><td>${dt(f.vencimento)}</td><td>${esc(f.cliente_nome)}</td><td>${esc(f.descricao)}</td><td class="n">${brl(f.valor)}</td><td>${tag(st)}${f.pago_em ? `<div class="muted">${dt(f.pago_em)}</div>` : ''}</td><td>${f.lembretes ?? ''}</td>
    <td class="n">${f.status === 'pendente' ? `<button class="sm pri" onclick="faturaAcao(${f.id},'pagar')">Dar baixa</button> <button class="sm" onclick="faturaAcao(${f.id},'cobrar')">Cobrar agora</button> <button class="sm danger" onclick="faturaAcao(${f.id},'cancelar')">Cancelar</button>`
      : `<button class="sm" onclick="faturaAcao(${f.id},'reabrir')">Reabrir</button>`}</td></tr>`; }).join('') || '<tr><td colspan=7 class="muted">Nenhuma fatura.</td></tr>'}</table>`;
}

// ---------------- Ações ----------------
async function editCliente(id) {
  const c = id ? await api('/clientes/' + id) : {};
  form(id ? 'Editar cliente' : 'Novo cliente', [
    { n: 'nome', l: 'Nome', v: c.nome, req: 1 }, { n: 'telefone', l: 'WhatsApp (com DDD)', v: c.telefone, req: 1 },
    { n: 'email', l: 'E-mail', t: 'email', v: c.email }, { n: 'documento', l: 'CPF/CNPJ', v: c.documento },
    { n: 'ativo', l: 'Situação', t: 'select', v: c.ativo ?? 1, op: [[1, 'Ativo'], [0, 'Inativo']] },
    { n: 'observacoes', l: 'Observações', t: 'textarea', v: c.observacoes }],
    (d) => api(id ? '/clientes/' + id : '/clientes', { method: id ? 'PUT' : 'POST', body: { ...d, ativo: d.ativo === '1' } }),
    id ? `<button type="button" class="danger" onclick="if(confirm('Excluir cliente e todo o histórico?')){api('/clientes/${id}',{method:'DELETE'}).then(()=>{$('#dlg').close();render()})}">Excluir cliente</button>` : '');
}
async function verCliente(id) {
  const c = await api('/clientes/' + id);
  $('#main').innerHTML = `<div class="bar"><button onclick="render()">← Voltar</button><span class="sp"></span><button onclick="msgCliente(${id})">Enviar mensagem</button><button onclick="novaAssinatura(${id})">+ Assinatura</button><button onclick="editCliente(${id})">Editar</button></div>
    <h2>${esc(c.nome)}</h2><div class="panel">📱 ${tel(c.telefone)} · ${esc(c.email || 'sem e-mail')} · ${esc(c.documento || '')} <div class="muted">${esc(c.observacoes)}</div></div>
    <h3>Assinaturas</h3><table><tr><th>Plano</th><th class="n">Valor</th><th>Próx. venc.</th><th>Status</th></tr>${c.assinaturas.map((a) => `<tr><td>${esc(a.plano)}</td><td class="n">${brl(a.valor_final)}</td><td>${dt(a.proximo_vencimento)}</td><td>${tag(a.status)}</td></tr>`).join('') || '<tr><td colspan=4 class="muted">—</td></tr>'}</table>
    <h3>Faturas</h3>${tabelaFaturas(c.faturas.map((f) => ({ ...f, cliente_nome: c.nome })))}
    <h3>Mensagens</h3><table>${c.mensagens.map((m) => `<tr><td>${dt(m.enviado_em)}</td><td><pre>${esc(m.texto)}</pre></td><td>${tag(m.status)}</td></tr>`).join('') || '<tr><td class="muted">—</td></tr>'}</table>`;
}
function editPlano(p = {}) {
  form(p.id ? 'Editar plano' : 'Novo plano', [{ n: 'nome', l: 'Nome', v: p.nome, req: 1 }, { n: 'valor', l: 'Valor (R$)', t: 'number', v: p.valor, req: 1 },
    { n: 'ciclo', l: 'Ciclo', t: 'select', v: p.ciclo, op: [['mensal', 'Mensal'], ['trimestral', 'Trimestral'], ['semestral', 'Semestral'], ['anual', 'Anual']] },
    { n: 'descricao', l: 'Descrição', v: p.descricao }],
    (d) => api(p.id ? '/planos/' + p.id : '/planos', { method: p.id ? 'PUT' : 'POST', body: d }));
}
async function novaAssinatura(clienteId) {
  const [cs, ps] = await Promise.all([api('/clientes'), api('/planos')]);
  if (!ps.length) return toast('Cadastre um plano primeiro');
  form('Nova assinatura', [
    { n: 'cliente_id', l: 'Cliente', t: 'select', v: clienteId, op: cs.map((c) => [c.id, c.nome]) },
    { n: 'plano_id', l: 'Plano', t: 'select', op: ps.filter((p) => p.ativo).map((p) => [p.id, `${p.nome} — ${brl(p.valor)} (${p.ciclo})`]) },
    { n: 'valor', l: 'Valor personalizado (vazio = valor do plano)', t: 'number' },
    { n: 'dia_vencimento', l: 'Dia do vencimento', t: 'number', v: new Date().getDate(), req: 1 },
    { n: 'proximo_vencimento', l: 'Primeiro vencimento (opcional)', t: 'date' }],
    (d) => api('/assinaturas', { method: 'POST', body: d }));
}
async function acaoAssinatura(id, a) {
  if (!a) return;
  if (a === 'excluir') { if (confirm('Excluir assinatura e suas faturas?')) await api('/assinaturas/' + id, { method: 'DELETE' }); }
  else if (a === 'auto') { const l = await api('/assinaturas'); const s = l.find((x) => x.id === id); await api('/assinaturas/' + id, { method: 'PUT', body: { cobranca_automatica: !s.cobranca_automatica } }); }
  else if (a === 'valor') { const v = prompt('Novo valor (vazio = valor do plano):'); if (v !== null) await api('/assinaturas/' + id, { method: 'PUT', body: { valor: v } }); }
  else await api('/assinaturas/' + id, { method: 'PUT', body: { status: a } });
  render();
}
async function novaFatura() {
  const cs = await api('/clientes');
  form('Cobrança avulsa', [{ n: 'cliente_id', l: 'Cliente', t: 'select', op: cs.map((c) => [c.id, c.nome]) }, { n: 'descricao', l: 'Descrição', v: 'Cobrança avulsa' },
    { n: 'valor', l: 'Valor (R$)', t: 'number', req: 1 }, { n: 'vencimento', l: 'Vencimento', t: 'date', v: hoje(), req: 1 }], (d) => api('/faturas', { method: 'POST', body: d }));
}
async function faturaAcao(id, a) {
  if (a === 'cancelar' && !confirm('Cancelar esta fatura?')) return;
  const r = await api(`/faturas/${id}/${a}`, { method: 'POST', body: {} });
  toast(a === 'cobrar' ? 'Cobrança enviada no WhatsApp' : 'Fatura atualizada'); render();
}
function msgCliente(id) { form('Mensagem no WhatsApp', [{ n: 'texto', l: 'Mensagem', t: 'textarea', req: 1 }], (d) => api('/mensagens', { method: 'POST', body: { cliente_id: id, texto: d.texto } }).then(() => toast('Enviada'))); }
async function previa() {
  const l = await api('/cobranca/previa');
  $('#dlg-form').innerHTML = `<h3>Seriam enviadas hoje: ${l.length}</h3>${l.map((x) => `<div class="panel"><b>${esc(x.cliente)}</b> <span class="muted">${tel(x.telefone)} · ${esc(x.gatilho)}</span><pre>${esc(x.texto)}</pre></div>`).join('') || '<p class="muted">Nenhuma cobrança para hoje.</p>'}<div class="acts"><button>Fechar</button></div>`;
  $('#dlg').showModal();
}
async function executar() {
  if (!confirm('Enviar agora as cobranças do dia pelo WhatsApp?')) return;
  toast('Enviando… pode levar alguns minutos'); const r = await api('/cobranca/executar', { method: 'POST' });
  toast(`Enviadas: ${r.enviadas} · erros: ${r.erros} · faturas geradas: ${r.geradas}`); render();
}
async function waAcao(a) { if (a === 'desconectar' && !confirm('Desconectar o WhatsApp?')) return; await api('/whatsapp/' + a, { method: 'POST' }); setTimeout(render, 1500); }
function testeMsg() {
  form('Mensagem de teste', [{ n: 'telefone', l: 'Seu número', req: 1 }], async (d) => {
    const c = await api('/clientes', { method: 'POST', body: { nome: 'Teste', telefone: d.telefone, ativo: false } });
    await api('/mensagens', { method: 'POST', body: { cliente_id: c.id, texto: 'Teste do SENTINEL ✅' } }); await api('/clientes/' + c.id, { method: 'DELETE' }); toast('Mensagem enviada');
  });
}
function importar() {
  form('Importar clientes (CSV)', [{ n: 'origem', l: 'Origem (nome do sistema)', v: 'planilha' }],
    async (d) => {
      const file = $('#f_arq').files[0]; if (!file) { toast('Escolha um arquivo'); throw 0; }
      const r = await api('/clientes/importar', { method: 'POST', body: { origem: d.origem, csv: await file.text() } });
      toast(`Criados ${r.criados} · atualizados ${r.atualizados} · assinaturas ${r.assinaturas}${r.erros.length ? ' · erros ' + r.erros.length : ''}`);
    },
    `<label>Arquivo CSV<input id="f_arq" type="file" accept=".csv,text/csv"></label><p class="muted">Colunas aceitas: <b>nome, telefone</b>, email, documento, id_externo, observacoes — e para já criar a assinatura: <b>plano, valor, dia_vencimento</b>, ciclo. Separador , ou ; <a href="modelo.csv" download>Baixar modelo</a></p>`);
}
async function del(p) { if (confirm('Confirmar exclusão?')) { await api(p, { method: 'DELETE' }); render(); } }

// ---------------- Navegação ----------------
async function render() {
  const v = location.hash.slice(1) || 'dashboard';
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('on', a.dataset.v === v));
  try { $('#main').innerHTML = await (views[v] || views.dashboard)(); } catch (e) { console.error(e); }
  api('/whatsapp').then((s) => { $('#wa-badge').innerHTML = `WhatsApp: ${tag(s.status)}`; }).catch(() => {});
}
document.querySelectorAll('nav a').forEach((a) => (a.onclick = () => (location.hash = a.dataset.v)));
window.onhashchange = render;
function iniciar() { $('#app').classList.remove('hidden'); render(); }
iniciar();
