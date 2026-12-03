const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dt = (s) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '');
const hoje = () => new Date().toLocaleDateString('sv-SE');
const tel = (t) => (t || '').replace(/^55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');

// ---------------- Ícones (SVG próprios, traço 1.75, grade 24) ----------------
const IC = {
  painel: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  clientes: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.9.8 3.1 2.6 3.5 5.2"/>',
  planos: '<path d="M12 3 3 7.5l9 4.5 9-4.5L12 3Z"/><path d="m3 12 9 4.5 9-4.5M3 16.5 12 21l9-4.5"/>',
  assinaturas: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 3.5V8h4.5"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20.5V16h-4.5"/>',
  faturas: '<path d="M6 2.5h9l4 4V21l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21V3.5a1 1 0 0 1 1-1Z"/><path d="M9 9h6M9 13h6"/>',
  mensagens: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v10a1.5 1.5 0 0 1-1.5 1.5H9l-5 4V5.5Z"/><path d="M8 9h8M8 12.5h5"/>',
  whatsapp: '<path d="M4 20.5 5.3 16A8.5 8.5 0 1 1 8.4 19l-4.4 1.5Z"/><path d="M9 9.2c0 3 2.8 5.8 5.8 5.8l1.2-1.6-2-1-1 .8a4.3 4.3 0 0 1-2.2-2.2l.8-1-1-2L9 9.2Z"/>',
  regua: '<path d="M3 12h18"/><circle cx="6" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18" cy="12" r="2"/><path d="M6 5v3M12 5v3M18 16v3"/>',
  mais: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  ok: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  relogio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  alerta: '<path d="M12 3.5 2.5 20h19L12 3.5Z"/><path d="M12 10v4M12 17h.01"/>',
  pausa: '<path d="M9 6v12M15 6v12"/>',
  mais_: '<path d="M12 5v14M5 12h14"/>',
  busca: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  envio: '<path d="M21 3 10 14"/><path d="M21 3 14.5 21l-4.5-7-7-4.5L21 3Z"/>',
  olho: '<path d="M2.5 12C4.6 7.8 8 5.5 12 5.5s7.4 2.3 9.5 6.5c-2.1 4.2-5.5 6.5-9.5 6.5S4.6 16.2 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  voltar: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  telefone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 7 8.5-7"/>',
  doc: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.6-1.5 1.7-2.2 3-2.2s2.4.7 3 2.2M14.5 10h4M14.5 13.5h3"/>',
  carteira: '<path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h12v3"/><rect x="3.5" y="8" width="17" height="11.5" rx="2"/><path d="M16 13.8h1.5"/>',
  seta: '<path d="M4 17 10 11l4 4 6-6.5"/><path d="M15 8.5h5v5"/>',
  vazio: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 13h5l1.5 2.5h4l1.5-2.5h5"/>',
  importar: '<path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5"/><path d="M4 16v3.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V16"/>',
  lapis: '<path d="m14.5 5.5 4 4L8 20H4v-4L14.5 5.5Z"/>',
  lixo: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  desligar: '<path d="M12 3v8"/><path d="M6.6 6.6a7.5 7.5 0 1 0 10.8 0"/>',
  qr: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1"/><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM14 19h1.5M19 14h1.5"/>',
};
IC.copiar = '<rect x="8" y="8" width="12.5" height="12.5" rx="2"/><path d="M16 8V5.5A2 2 0 0 0 14 3.5H5.5a2 2 0 0 0-2 2V14a2 2 0 0 0 2 2H8"/>';
IC.hoje = '<rect x="3.5" y="4.5" width="17" height="16" rx="2"/><path d="M3.5 9.5h17M8 2.5v4M16 2.5v4"/><path d="m9 14.5 2 2 4-4"/>';
const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;

/** Status: cor + ícone + texto (nunca só cor). */
const ROTULO = {
  pendente: ['Pendente', 'relogio'], vencida: ['Vencida', 'alerta'], paga: ['Paga', 'ok'], cancelada: ['Cancelada', 'x'],
  ativa: ['Ativa', 'ok'], pausada: ['Pausada', 'pausa'], enviada: ['Enviada', 'ok'], erro: ['Erro', 'alerta'], ok: ['OK', 'ok'],
  conectado: ['Conectado', 'ok'], desconectado: ['Desconectado', 'x'], aguardando_qr: ['Aguardando QR', 'relogio'], conectando: ['Conectando', 'relogio'],
};
const tag = (s, txt) => { const [r, i] = ROTULO[s] || [s, 'relogio']; return `<span class="tag ${esc(s)}">${ic(i)}${esc(txt || r)}</span>`; };
const cab = (eyebrow, titulo, acoes = '') => `<div class="cab"><div><p class="eyebrow">${esc(eyebrow)}</p><h2>${esc(titulo)}</h2></div><span class="sp"></span>${acoes ? `<div class="acoes-cab">${acoes}</div>` : ''}</div>`;
const vazio = (cols, txt) => `<tr><td colspan=${cols} class="vazio">${ic('vazio')}${txt}</td></tr>`;
const tb = (html) => `<div class="tbl"><table>${html}</table></div>`;

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 3500); }

async function api(path, opts = {}) {
  const r = await fetch('/api' + path, { ...opts, headers: { 'content-type': 'application/json', 'x-api-key': localStorage.chave || '' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (r.status === 401) { mostrarLogin(); throw new Error('Não autorizado'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { toast(j.erro || 'Erro'); throw new Error(j.erro); }
  return j;
}
function mostrarLogin() { $('#login').classList.remove('hidden'); $('#app').classList.add('hidden'); setTimeout(() => $('#chave').focus(), 0); }
async function entrar(e) { e.preventDefault(); localStorage.chave = $('#chave').value; $('#login').classList.add('hidden'); iniciar(); }

/** Abre um formulário em diálogo. campos: [{n, l, t, v, op, req}] */
function form(titulo, campos, onSalvar, extra = '') {
  const f = $('#dlg-form');
  let esq = '';
  if (extra.startsWith('<button')) { esq = extra; extra = ''; }
  f.innerHTML = `<h3>${esc(titulo)}</h3>` + campos.map((c) => {
    const id = 'f_' + c.n; const req = c.req ? 'required' : '';
    let inp;
    if (c.t === 'select') inp = `<select id="${id}" ${req}>${c.op.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(c.v ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    else if (c.t === 'textarea') inp = `<textarea id="${id}" ${req}>${esc(c.v)}</textarea>`;
    else inp = `<input id="${id}" type="${c.t || 'text'}" value="${esc(c.v)}" ${req} ${c.t === 'number' ? 'step="0.01" inputmode="decimal"' : ''}>`;
    return `<label>${esc(c.l)}${c.req ? '' : ' <span class="muted">(opcional)</span>'}${inp}</label>`;
  }).join('') + extra + `<div class="acts">${esq}<span class="sp"></span><button value="cancel" formnovalidate>Cancelar</button><button class="pri" value="ok">Salvar</button></div>`;
  const dlg = $('#dlg');
  f.onsubmit = async (e) => {
    if (e.submitter?.value !== 'ok') return;
    e.preventDefault();
    const dados = Object.fromEntries(campos.map((c) => [c.n, $('#f_' + c.n).value]));
    const b = e.submitter; b.disabled = true; b.textContent = 'Salvando…';
    try { await onSalvar(dados); dlg.close(); render(); } catch {} finally { b.disabled = false; b.textContent = 'Salvar'; }
  };
  dlg.showModal();
}

// ---------------- Views ----------------
const views = {
  async hoje() {
    const [l, fs] = await Promise.all([api('/cobranca/previa'), api('/faturas?status=')]);
    const val = Object.fromEntries(fs.map((f) => [f.id, f]));
    views._fila = l;
    return cab(new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }), 'Cobrar hoje') +
      `<p class="muted" style="margin:-8px 0 var(--e-4)">${l.length ? `${l.length} mensagem(ns) na fila. Copie ou abra no WhatsApp e depois marque como enviada.` : ''}</p>
      <div class="fila">${l.map((x, i) => { const f = val[x.fatura_id] || {}; const st = f.status === 'pendente' && f.vencimento < hoje() ? 'vencida' : 'pendente';
        return `<article class="cobr" id="cobr-${i}"><header><div><b>${esc(x.cliente)}</b><div class="muted num">${tel(x.telefone)} · <code>${esc(x.gatilho)}</code></div></div>
        <div class="cobr-v"><b class="num">${brl(f.valor)}</b>${f.vencimento ? `<div class="muted">vence ${dt(f.vencimento)}</div>` : ''}${tag(st)}</div></header>
        <pre class="previa">${esc(x.texto)}</pre>
        <div class="cobr-acts"><button onclick="copiarTexto(views._fila[${i}].texto)">${ic('copiar')}Copiar</button><button onclick="abrirWhats(views._fila[${i}].link, ${i})">${ic('whatsapp')}WhatsApp</button><button class="pri" onclick="marcarEnviada(views._fila[${i}].fatura_id, views._fila[${i}].gatilho, views._fila[${i}].texto, ${i})">${ic('ok')}Enviada</button></div></article>`; }).join('')
      || `<div class="panel erro-view"><svg class="ic" viewBox="0 0 24 24" style="color:var(--guarda)">${IC.ok}</svg><h3 style="margin-top:var(--e-2)">Fila vazia</h3><p class="muted">Nenhuma cobrança para hoje. Tudo em dia.</p></div>`}</div>`;
  },
  async dashboard() {
    const d = await api('/dashboard');
    const k = (i, rot, val, sub = '', cls = '') => `<div class="kpi ${cls}"><small>${ic(i)}${rot}</small><b>${val}</b>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
    return cab(new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }), 'Painel',
      `<button onclick="previa()">${ic('olho')}Prévia de hoje</button><button class="pri" onclick="executar()">${ic('envio')}Enviar cobranças agora</button>`) +
      `<div class="cards">
      ${k('seta', 'Receita recorrente (MRR)', brl(d.mrr), `${d.assinaturas} assinaturas ativas`, 'destaque')}
      ${k('ok', 'Recebido no mês', brl(d.recebido_mes))}
      ${k('relogio', 'A receber', brl(d.a_receber.v), `${d.a_receber.n} fatura(s) em aberto`)}
      ${k('alerta', 'Em atraso', brl(d.vencidas.v), `${d.vencidas.n} fatura(s) vencida(s)`, d.vencidas.n ? 'atraso' : '')}
      ${k('clientes', 'Clientes ativos', d.clientes)}
      ${k('assinaturas', 'Assinaturas ativas', d.assinaturas)}
      ${k('mensagens', 'Mensagens hoje', d.mensagens_hoje)}
      <div class="kpi"><small>${ic('whatsapp')}WhatsApp</small><b style="font-size:var(--t-md);margin-top:12px">${tag(d.whatsapp.status)}</b></div></div>
      <div class="bar"><h3>Próximos vencimentos</h3><span class="sp"></span><a href="#faturas" class="muted">Ver todas as faturas →</a></div>
      ${tabelaFaturas(d.proximas)}`;
  },

  async clientes() {
    const q = views._q || '';
    const l = await api('/clientes?q=' + encodeURIComponent(q));
    return cab('Carteira', 'Clientes', `<button onclick="importar()">${ic('importar')}Importar CSV</button><button class="pri" onclick="editCliente()">${ic('mais_')}Novo cliente</button>`) +
      `<div class="bar"><label class="busca"><span class="hidden">Buscar</span>${ic('busca')}<input type="search" aria-label="Buscar clientes" placeholder="Buscar nome, telefone, e-mail…" value="${esc(q)}" onchange="views._q=this.value;render()"></label><span class="sp"></span><span class="muted">${l.length} cliente(s)</span></div>
      ${tb(`<tr><th>Nome</th><th>WhatsApp</th><th>E-mail</th><th>Origem</th><th class="n">Assin.</th><th class="n">Em atraso</th><th></th></tr>
      ${l.map((c) => `<tr><td><a href="#" onclick="verCliente(${c.id});return false"><b>${esc(c.nome)}</b></a> ${c.ativo ? '' : tag('cancelada', 'Inativo')}</td>
        <td class="num">${tel(c.telefone)}</td><td>${esc(c.email) || '<span class="muted">—</span>'}</td><td class="muted">${esc(c.origem)}</td><td class="n">${c.assinaturas_ativas}</td>
        <td class="n">${c.em_atraso ? `<span class="atraso-v">${brl(c.em_atraso)}</span>` : '<span class="muted">—</span>'}</td>
        <td class="acoes"><button class="sm" onclick="editCliente(${c.id})">${ic('lapis')}Editar</button></td></tr>`).join('') || vazio(7, q ? 'Nenhum cliente encontrado para essa busca.' : 'Nenhum cliente ainda. Cadastre ou importe um CSV.')}`)}`;
  },

  async planos() {
    const l = await api('/planos');
    return cab('Carteira', 'Planos', `<button class="pri" onclick="editPlano()">${ic('mais_')}Novo plano</button>`) +
      tb(`<tr><th>Plano</th><th>Ciclo</th><th class="n">Valor</th><th class="n">Assinantes</th><th></th></tr>
      ${l.map((p) => `<tr><td><b>${esc(p.nome)}</b> ${p.ativo ? '' : tag('cancelada', 'Inativo')}${p.descricao ? `<div class="muted">${esc(p.descricao)}</div>` : ''}</td><td style="text-transform:capitalize">${p.ciclo}</td><td class="n">${brl(p.valor)}</td><td class="n">${p.assinantes}</td>
      <td class="acoes"><button class="sm" onclick='editPlano(${JSON.stringify(p).replace(/'/g, '&#39;')})'>${ic('lapis')}Editar</button><button class="sm danger" onclick="del('/planos/${p.id}')">${ic('lixo')}Excluir</button></td></tr>`).join('') || vazio(5, 'Cadastre seu primeiro plano.')}`);
  },

  async assinaturas() {
    const l = await api('/assinaturas');
    return cab('Carteira', 'Assinaturas', `<button class="pri" onclick="novaAssinatura()">${ic('mais_')}Nova assinatura</button>`) +
      tb(`<tr><th>Cliente</th><th>Plano</th><th class="n">Valor</th><th class="n">Dia</th><th>Próx. venc.</th><th>Status</th><th>Cobrança auto</th><th></th></tr>
      ${l.map((a) => `<tr><td><b>${esc(a.cliente_nome)}</b></td><td>${esc(a.plano)} <span class="muted">· ${a.ciclo}</span></td><td class="n">${brl(a.valor_final)}</td><td class="n">${a.dia_vencimento}</td><td class="num">${dt(a.proximo_vencimento)}</td>
      <td>${tag(a.status)}</td><td>${a.cobranca_automatica ? tag('ok', 'Ligada') : tag('cancelada', 'Desligada')}</td>
      <td class="acoes"><select class="sm" aria-label="Ações da assinatura" onchange="acaoAssinatura(${a.id}, this.value)"><option value="">Ações…</option>
        ${a.status !== 'ativa' ? '<option value="ativa">Reativar</option>' : '<option value="pausada">Pausar</option>'}
        <option value="auto">${a.cobranca_automatica ? 'Desligar' : 'Ligar'} cobrança automática</option>
        <option value="valor">Alterar valor</option><option value="cancelada">Cancelar</option><option value="excluir">Excluir</option></select></td></tr>`).join('') || vazio(8, 'Nenhuma assinatura.')}`);
  },

  async faturas() {
    const st = views._st ?? 'pendente';
    const l = await api('/faturas?status=' + st);
    return cab('Carteira', 'Faturas', `<button onclick="novaFatura()">${ic('mais_')}Cobrança avulsa</button>`) +
      `<div class="bar"><div class="seg" role="tablist">${[['pendente', 'Pendentes'], ['vencida', 'Vencidas'], ['paga', 'Pagas'], ['cancelada', 'Canceladas'], ['', 'Todas']].map(([v, t]) =>
      `<button role="tab" aria-selected="${st === v}" class="${st === v ? 'on' : ''}" onclick="views._st='${v}';render()">${t}</button>`).join('')}</div><span class="sp"></span><span class="muted">${l.length} fatura(s) · ${brl(l.reduce((s, f) => s + Number(f.valor || 0), 0))}</span></div>${tabelaFaturas(l)}`;
  },

  async mensagens() {
    const l = await api('/mensagens');
    return cab('Cobrança', 'Mensagens enviadas') + tb(`<tr><th>Data</th><th>Cliente</th><th>Gatilho</th><th>Mensagem</th><th>Status</th></tr>
      ${l.map((m) => `<tr><td class="num" style="white-space:nowrap">${dt(m.enviado_em)} ${m.enviado_em.slice(11, 16)}</td><td><b>${esc(m.cliente_nome)}</b><div class="muted">${tel(m.telefone)}</div></td>
      <td><code>${esc(m.gatilho)}</code></td><td style="max-width:460px"><pre>${esc(m.texto)}</pre>${m.erro ? `<div class="muted" style="color:var(--alerta)">${esc(m.erro)}</div>` : ''}</td><td>${tag(m.status)}</td></tr>`).join('') || vazio(5, 'Nada enviado ainda. As mensagens da régua aparecem aqui.')}`);
  },

  async whatsapp() {
    const s = await api('/whatsapp');
    clearTimeout(views._wt);
    if (s.status === 'aguardando_qr' || views._conectando) views._wt = setTimeout(() => location.hash === '#whatsapp' && render(), 3000);
    if (s.status === 'conectado') views._conectando = false;
    const conectado = s.status === 'conectado';
    return cab('Cobrança', 'WhatsApp') + `<div class="wa"><div class="panel">
      <div class="estado">${tag(s.status)} ${s.numero ? `<span>Número <b class="num">${tel(s.numero)}</b></span>` : ''}</div>
      ${conectado ? `<p>Tudo pronto. As cobranças da régua saem deste número no horário configurado.</p>
        <div class="bar"><button onclick="testeMsg()">${ic('envio')}Enviar mensagem de teste</button><button class="danger" onclick="waAcao('desconectar')">${ic('desligar')}Desconectar</button></div>`
      : `<p>Conecte seu WhatsApp como aparelho para o SENTINEL enviar as cobranças por você.</p>
        <ol><li>Clique em <b>Conectar / gerar QR Code</b>.</li><li>No celular, abra o WhatsApp → <b>Aparelhos conectados</b> → <b>Conectar aparelho</b>.</li><li>Aponte a câmera para o código ao lado.</li></ol>
        <button class="pri" onclick="views._conectando=true;waAcao('conectar')">${ic('qr')}Conectar / gerar QR Code</button>`}
      <div class="aviso">${ic('alerta')}<p class="muted" style="margin:0">As mensagens saem do seu WhatsApp pessoal como "aparelho conectado". Os envios automáticos têm intervalo aleatório de 8–16 s entre si para reduzir o risco de bloqueio.</p></div></div>
      <div class="qr">${s.qr ? `<img src="${s.qr}" width="280" height="280" alt="QR Code para conectar o WhatsApp"><span class="muted">O código se renova sozinho.</span>`
        : conectado ? `${ic('ok')}<span class="muted">Aparelho conectado</span>` : `${ic('qr')}<span class="muted">${views._conectando ? 'Gerando código…' : 'O QR Code aparece aqui'}</span>`}</div></div>`;
  },

  async config() {
    const c = await api('/config');
    views._cfg = c;
    return cab('Cobrança', 'Régua de cobrança', `<button class="pri" onclick="salvarConfig()">${ic('ok')}Salvar</button>`) + `
      <div class="panel"><b>Rotina diária</b><p class="muted" style="margin:0 0 var(--e-4)">Quando o SENTINEL verifica as faturas e dispara as mensagens.</p><div class="row"><label>Horário do envio diário<input id="c_hora" type="time" value="${esc(c.horario_envio)}"></label>
      <label>Gerar fatura quantos dias antes do vencimento<input id="c_dias" type="number" min="0" value="${esc(c.dias_gerar_fatura)}"></label>
      <label style="grid-column:1/-1"><span>Dados de pagamento (entra em <code>{pagamento}</code>)</span><textarea id="c_pag">${esc(c.pagamento)}</textarea></label></div></div>
      <div class="panel"><b>Etapas</b> <p class="muted" style="margin:0">Dias: negativo = antes do vencimento, 0 = no dia, positivo = após.</p>
      <div class="regua-legenda">${['{nome}', '{nome_completo}', '{plano}', '{valor}', '{vencimento}', '{dias_atraso}', '{pagamento}'].map((v) => `<code>${v}</code>`).join('')}</div>
      <div id="etapas">${c.regua.map(etapaHtml).join('')}</div>
      <div class="bar" style="margin-top:var(--e-4)"><button onclick="$('#etapas').insertAdjacentHTML('beforeend', etapaHtml({gatilho:'etapa_'+Date.now()%1000, dias:1, ativo:true, texto:''}))">${ic('mais_')}Etapa</button>
      <span class="sp"></span><button class="pri" onclick="salvarConfig()">${ic('ok')}Salvar</button></div></div>
      <div class="panel"><b>Integração com outros sistemas</b><p class="muted">Importe ou sincronize clientes via API (cabeçalho <code>x-api-key</code>):</p>
      <pre class="codigo">POST ${location.origin}/api/clientes/importar
{ "origem": "meu-erp", "clientes": [
  { "id_externo": "123", "nome": "Maria Silva", "telefone": "11999998888",
    "email": "maria@ex.com", "plano": "Mensal Pro", "valor": 99.9, "dia_vencimento": 10 } ] }</pre></div>`;
  },
};

function etapaHtml(e) {
  return `<div class="etapa"><label>Identificador<input class="e_g" value="${esc(e.gatilho)}"></label><label>Dias<input class="e_d" type="number" value="${e.dias}"></label>
    <label>Mensagem<textarea class="e_t">${esc(e.texto)}</textarea></label>
    <div class="fim"><label class="chk"><input class="e_a" type="checkbox" ${e.ativo ? 'checked' : ''}>Ativa</label><button class="sm danger" onclick="this.closest('.etapa').remove()">${ic('lixo')}Remover</button></div></div>`;
}
async function salvarConfig() {
  const regua = [...document.querySelectorAll('.etapa')].map((el) => ({ gatilho: el.querySelector('.e_g').value.trim(), dias: Number(el.querySelector('.e_d').value), ativo: el.querySelector('.e_a').checked, texto: el.querySelector('.e_t').value }));
  await api('/config', { method: 'PUT', body: { regua, horario_envio: $('#c_hora').value, dias_gerar_fatura: $('#c_dias').value, pagamento: $('#c_pag').value } });
  toast('Configurações salvas');
}

function tabelaFaturas(l) {
  const h = hoje();
  return tb(`<tr><th>Vencimento</th><th>Cliente</th><th>Descrição</th><th class="n">Valor</th><th>Status</th><th class="n">Lembretes</th><th></th></tr>
  ${l.map((f) => { const st = f.status === 'pendente' && f.vencimento < h ? 'vencida' : f.status;
    return `<tr><td class="num">${dt(f.vencimento)}</td><td class="nome"><b>${esc(f.cliente_nome)}</b></td><td>${esc(f.descricao)}</td><td class="n">${brl(f.valor)}</td><td>${tag(st)}${f.pago_em ? `<div class="muted">em ${dt(f.pago_em)}</div>` : ''}</td><td class="n">${f.lembretes ?? ''}</td>
    <td class="acoes">${f.status === 'pendente' ? `<button class="sm pri" onclick="faturaAcao(${f.id},'pagar')">${ic('ok')}Dar baixa</button><button class="sm" onclick="cobrarManual(${f.id})">${ic('whatsapp')}Copiar / WhatsApp</button><button class="sm ico" title="Cobrar agora (envio automático)" onclick="faturaAcao(${f.id},'cobrar')">${ic('envio')}<span class="rot">Cobrar agora</span></button><button class="sm danger ico" title="Cancelar fatura" onclick="faturaAcao(${f.id},'cancelar')">${ic('x')}<span class="rot">Cancelar</span></button>`
      : `<button class="sm" onclick="faturaAcao(${f.id},'reabrir')">Reabrir</button>`}</td></tr>`; }).join('') || vazio(7, 'Nenhuma fatura por aqui.')}`);
}

// ---------------- Ações ----------------
// ---------------- Cobrança manual (celular) ----------------
async function copiarTexto(t) {
  try { await navigator.clipboard.writeText(t); }
  catch { const a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
  toast('Mensagem copiada');
}
function abrirWhats(link, i) {
  window.open(link, '_blank', 'noopener');
  if (i != null) $('#cobr-' + i)?.classList.add('aberta');
  // ao voltar para o app, oferece marcar como enviada
  const volta = () => { if (document.visibilityState !== 'visible') return; document.removeEventListener('visibilitychange', volta);
    const c = i != null ? $('#cobr-' + i) : $('#dlg[open] .pri'); if (c) { c.scrollIntoView({ block: 'center' }); toast('Enviou? Toque em "Marcar como enviada".'); } };
  setTimeout(() => document.addEventListener('visibilitychange', volta), 300);
}
async function marcarEnviada(id, gatilho, texto, i) {
  await api(`/faturas/${id}/marcar-enviada`, { method: 'POST', body: { gatilho, texto } });
  toast('Marcada como enviada');
  const c = i != null && $('#cobr-' + i);
  if (c) { c.classList.add('saindo'); setTimeout(render, 220); } else { $('#dlg').close(); render(); }
}
async function cobrarManual(id) {
  const m = await api(`/faturas/${id}/mensagem`);
  const f = $('#dlg-form');
  f.innerHTML = `<h3>Cobrança pelo WhatsApp</h3><p class="muted" style="margin:0">${tel(m.telefone)} · <code>${esc(m.gatilho)}</code></p>
    <label>Mensagem (pode editar)<textarea id="cm_txt" rows="8">${esc(m.texto)}</textarea></label>
    <div class="cobr-acts"><button type="button" onclick="copiarTexto($('#cm_txt').value)">${ic('copiar')}Copiar</button>
    <button type="button" onclick="abrirWhats('https://wa.me/${esc(m.telefone)}?text='+encodeURIComponent($('#cm_txt').value))">${ic('whatsapp')}WhatsApp</button>
    <button type="button" class="pri" onclick="marcarEnviada(${m.fatura_id}, '${esc(m.gatilho)}', $('#cm_txt').value)">${ic('ok')}Enviada</button></div>
    <div class="acts"><button value="cancel">Fechar</button></div>`;
  f.onsubmit = null;
  $('#dlg').showModal();
}

async function editCliente(id) {
  const c = id ? await api('/clientes/' + id) : {};
  form(id ? 'Editar cliente' : 'Novo cliente', [
    { n: 'nome', l: 'Nome', v: c.nome, req: 1 }, { n: 'telefone', l: 'WhatsApp (com DDD)', v: c.telefone, req: 1 },
    { n: 'email', l: 'E-mail', t: 'email', v: c.email }, { n: 'documento', l: 'CPF/CNPJ', v: c.documento },
    { n: 'ativo', l: 'Situação', t: 'select', v: c.ativo ?? 1, op: [[1, 'Ativo'], [0, 'Inativo']], req: 1 },
    { n: 'observacoes', l: 'Observações', t: 'textarea', v: c.observacoes }],
    (d) => api(id ? '/clientes/' + id : '/clientes', { method: id ? 'PUT' : 'POST', body: { ...d, ativo: d.ativo === '1' } }),
    id ? `<button type="button" class="danger" onclick="if(confirm('Excluir cliente e todo o histórico?')){api('/clientes/${id}',{method:'DELETE'}).then(()=>{$('#dlg').close();render()})}">${ic('lixo')}Excluir</button>` : '');
}
async function verCliente(id) {
  const c = await api('/clientes/' + id);
  const ini = (c.nome || '?').split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  $('#main').innerHTML = `<div class="bar"><button class="ghost" onclick="render()">${ic('voltar')}Clientes</button></div>
    <div class="cab"><div style="display:flex;gap:var(--e-4);align-items:center"><div class="avatar" aria-hidden="true">${esc(ini)}</div><div><p class="eyebrow">Cliente</p><h2>${esc(c.nome)}</h2></div></div><span class="sp"></span>
    <div class="acoes-cab"><button onclick="msgCliente(${id})">${ic('whatsapp')}Mensagem</button><button onclick="novaAssinatura(${id})">${ic('mais_')}Assinatura</button><button onclick="editCliente(${id})">${ic('lapis')}Editar</button></div></div>
    <div class="panel"><div class="ficha"><span>${ic('telefone')}<b class="num">${tel(c.telefone)}</b></span><span>${ic('email')}${esc(c.email || 'sem e-mail')}</span>${c.documento ? `<span>${ic('doc')}${esc(c.documento)}</span>` : ''}</div>${c.observacoes ? `<p class="muted" style="margin:var(--e-3) 0 0">${esc(c.observacoes)}</p>` : ''}</div>
    <h3>Assinaturas</h3>${tb(`<tr><th>Plano</th><th class="n">Valor</th><th>Próx. venc.</th><th>Status</th></tr>${c.assinaturas.map((a) => `<tr><td><b>${esc(a.plano)}</b></td><td class="n">${brl(a.valor_final)}</td><td class="num">${dt(a.proximo_vencimento)}</td><td>${tag(a.status)}</td></tr>`).join('') || vazio(4, 'Sem assinaturas.')}`)}
    <h3>Faturas</h3>${tabelaFaturas(c.faturas.map((f) => ({ ...f, cliente_nome: c.nome })))}
    <h3>Mensagens</h3>${tb(`<tr><th>Data</th><th>Mensagem</th><th>Status</th></tr>${c.mensagens.map((m) => `<tr><td class="num">${dt(m.enviado_em)}</td><td><pre>${esc(m.texto)}</pre></td><td>${tag(m.status)}</td></tr>`).join('') || vazio(3, 'Nenhuma mensagem enviada.')}`)}`;
  rotularTabelas(); window.scrollTo(0, 0);
}
function editPlano(p = {}) {
  form(p.id ? 'Editar plano' : 'Novo plano', [{ n: 'nome', l: 'Nome', v: p.nome, req: 1 }, { n: 'valor', l: 'Valor (R$)', t: 'number', v: p.valor, req: 1 },
    { n: 'ciclo', l: 'Ciclo', t: 'select', v: p.ciclo, req: 1, op: [['mensal', 'Mensal'], ['trimestral', 'Trimestral'], ['semestral', 'Semestral'], ['anual', 'Anual']] },
    { n: 'descricao', l: 'Descrição', v: p.descricao }],
    (d) => api(p.id ? '/planos/' + p.id : '/planos', { method: p.id ? 'PUT' : 'POST', body: d }));
}
async function novaAssinatura(clienteId) {
  const [cs, ps] = await Promise.all([api('/clientes'), api('/planos')]);
  if (!ps.length) return toast('Cadastre um plano primeiro');
  form('Nova assinatura', [
    { n: 'cliente_id', l: 'Cliente', t: 'select', v: clienteId, req: 1, op: cs.map((c) => [c.id, c.nome]) },
    { n: 'plano_id', l: 'Plano', t: 'select', req: 1, op: ps.filter((p) => p.ativo).map((p) => [p.id, `${p.nome} — ${brl(p.valor)} (${p.ciclo})`]) },
    { n: 'valor', l: 'Valor personalizado (vazio = valor do plano)', t: 'number' },
    { n: 'dia_vencimento', l: 'Dia do vencimento', t: 'number', v: new Date().getDate(), req: 1 },
    { n: 'proximo_vencimento', l: 'Primeiro vencimento', t: 'date' }],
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
  form('Cobrança avulsa', [{ n: 'cliente_id', l: 'Cliente', t: 'select', req: 1, op: cs.map((c) => [c.id, c.nome]) }, { n: 'descricao', l: 'Descrição', v: 'Cobrança avulsa' },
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
  $('#dlg-form').innerHTML = `<h3>Seriam enviadas hoje: ${l.length}</h3>${l.map((x) => `<div class="panel" style="margin:0;padding:var(--e-4)"><b>${esc(x.cliente)}</b> <span class="muted">${tel(x.telefone)} · <code>${esc(x.gatilho)}</code></span><pre style="margin-top:var(--e-2)">${esc(x.texto)}</pre></div>`).join('') || `<p class="muted">${ic('ok')} Nenhuma cobrança para hoje.</p>`}<div class="acts"><button>Fechar</button></div>`;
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
  form('Importar clientes (CSV)', [{ n: 'origem', l: 'Origem (nome do sistema)', v: 'planilha', req: 1 }],
    async (d) => {
      const file = $('#f_arq').files[0]; if (!file) { toast('Escolha um arquivo'); throw 0; }
      const r = await api('/clientes/importar', { method: 'POST', body: { origem: d.origem, csv: await file.text() } });
      toast(`Criados ${r.criados} · atualizados ${r.atualizados} · assinaturas ${r.assinaturas}${r.erros.length ? ' · erros ' + r.erros.length : ''}`);
    },
    `<label>Arquivo CSV<input id="f_arq" type="file" accept=".csv,text/csv" style="padding:8px"></label><p class="muted" style="margin:0">Colunas aceitas: <b>nome, telefone</b>, email, documento, id_externo, observacoes — e para já criar a assinatura: <b>plano, valor, dia_vencimento</b>, ciclo. Separador , ou ; <a href="modelo.csv" download>Baixar modelo</a></p>`);
}
async function del(p) { if (confirm('Confirmar exclusão?')) { await api(p, { method: 'DELETE' }); render(); } }

// ---------------- Navegação ----------------
/** No celular as tabelas viram fichas: cada célula recebe o rótulo da coluna. */
function rotularTabelas() {
  document.querySelectorAll('#main table').forEach((t) => {
    const ths = [...(t.querySelector('tr')?.querySelectorAll('th') || [])].map((th) => th.textContent.trim());
    if (!ths.length) return;
    t.querySelectorAll('tr').forEach((tr) => [...tr.children].forEach((td, i) => { if (td.tagName === 'TD') td.dataset.l = ths[i] ?? ''; }));
  });
}
function alternarMais(forcar) {
  const a = $('aside'); const on = forcar ?? !a.classList.contains('aberto');
  a.classList.toggle('aberto', on); $('#mais').setAttribute('aria-expanded', on);
}
const ESQ = '<div class="esqueleto" aria-busy="true" aria-label="Carregando"><i class="t"></i><i></i><i></i><i class="b"></i></div>';
async function render() {
  const v = location.hash.slice(1) || (matchMedia('(max-width:760px)').matches ? 'hoje' : 'dashboard');
  alternarMais(false);
  document.querySelectorAll('nav a[data-v]').forEach((a) => { a.classList.toggle('on', a.dataset.v === v); a.toggleAttribute('aria-current', a.dataset.v === v); });
  const m = $('#main'); const t = setTimeout(() => { m.innerHTML = ESQ; }, 150);
  try { const html = await (views[v] || views.dashboard)(); clearTimeout(t); m.innerHTML = html; rotularTabelas(); }
  catch (e) { clearTimeout(t); if (!$('#app').classList.contains('hidden')) m.innerHTML = `<div class="panel erro-view">${ic('alerta')}<h3 style="margin-top:var(--e-2)">Não foi possível carregar</h3><p class="muted">${esc(e.message || 'Verifique a conexão com o servidor.')}</p><button onclick="render()">Tentar de novo</button></div>`; }
  api('/whatsapp').then((s) => { $('#wa-badge').innerHTML = `<span>WhatsApp</span>${tag(s.status)}`; }).catch(() => {});
}
document.querySelectorAll('nav a[data-v]').forEach((a) => { a.insertAdjacentHTML('afterbegin', ic(a.dataset.i)); a.onclick = (e) => { e.preventDefault(); if (location.hash === '#' + a.dataset.v) render(); else location.hash = a.dataset.v; }; });
$('#mais').insertAdjacentHTML('afterbegin', ic('mais'));
window.onhashchange = render;
function iniciar() { $('#app').classList.remove('hidden'); render(); }
if (localStorage.chave) iniciar(); else mostrarLogin();
