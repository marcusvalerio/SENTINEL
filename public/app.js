const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const brlCurto = (v) => (Math.abs(v) >= 1000 ? 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : brl(v).replace(',00', ''));
const dt = (s) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '');
const dtCurta = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '');
const hoje = () => new Date().toLocaleDateString('sv-SE');
/** Texto de WhatsApp com *negrito* renderizado. */
const fmtWa = (t) => esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>');
const tel = (t) => (t || '').replace(/^55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const CICLO = { mensal: 'Mensal', trimestral: 'Trimestral', semestral: 'Semestral', anual: 'Anual' };
const iniciais = (s) => (s || '?').trim().split(/\s+/).filter((p) => /\p{L}|\d/u.test(p[0])).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?';

// ---------------- Ícones (SVG próprios, traço 1.6, grade 24) ----------------
const IC = {
  painel: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  clientes: '<rect x="3.5" y="7" width="17" height="13" rx="1.5"/><path d="M8.5 7V5a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 15.5 5v2M3.5 12.5h17"/>',
  planos: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  assinaturas: '<path d="M6 3.5h9l3.5 3.5v13.5H6z"/><path d="M14.5 3.5V7.5h4M9 12h6M9 15.5h4"/>',
  faturas: '<rect x="3" y="5.5" width="18" height="13" rx="1.5"/><path d="M3 10h18M7 14.5h4"/>',
  mensagens: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v10a1.5 1.5 0 0 1-1.5 1.5H9l-5 4V5.5Z"/>',
  whatsapp: '<path d="M4 20.5 5.3 16A8.5 8.5 0 1 1 8.4 19l-4.4 1.5Z"/><path d="M9 9.2c0 3 2.8 5.8 5.8 5.8l1.2-1.6-2-1-1 .8a4.3 4.3 0 0 1-2.2-2.2l.8-1-1-2L9 9.2Z"/>',
  ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  hoje: '<path d="M21 3 10 14"/><path d="M21 3 14.5 21l-4.5-7-7-4.5L21 3Z"/>',
  mais: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  ok: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  alerta: '<path d="M12 3.5 2.5 20h19L12 3.5Z"/><path d="M12 10v4M12 17h.01"/>',
  mais_: '<path d="M12 5v14M5 12h14"/>',
  busca: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  envio: '<path d="M21 3 10 14"/><path d="M21 3 14.5 21l-4.5-7-7-4.5L21 3Z"/>',
  olho: '<path d="M2.5 12C4.6 7.8 8 5.5 12 5.5s7.4 2.3 9.5 6.5c-2.1 4.2-5.5 6.5-9.5 6.5S4.6 16.2 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  voltar: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  vazio: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 13h5l1.5 2.5h4l1.5-2.5h5"/>',
  importar: '<path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5"/><path d="M4 16v3.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V16"/>',
  lapis: '<path d="m14.5 5.5 4 4L8 20H4v-4L14.5 5.5Z"/>',
  lixo: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  desligar: '<path d="M12 3v8"/><path d="M6.6 6.6a7.5 7.5 0 1 0 10.8 0"/>',
  qr: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1"/><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM14 19h1.5M19 14h1.5"/>',
  copiar: '<rect x="8" y="8" width="12.5" height="12.5" rx="2"/><path d="M16 8V5.5A2 2 0 0 0 14 3.5H5.5a2 2 0 0 0-2 2V14a2 2 0 0 0 2 2H8"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  lua: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
  pausa: '<path d="M9 6v12M15 6v12"/>',
  play: '<path d="M7 5v14l11-7z"/>',
  sair: '<path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14M10 8l-4 4 4 4M6 12h10"/>',
  moeda: '<circle cx="12" cy="12" r="8.5"/><path d="M14.5 9.2c-.5-.9-1.4-1.4-2.5-1.4-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.9 2.5 2.1-1 2-2.5 2c-1.2 0-2.1-.5-2.6-1.4M12 6.5v1.3M12 16.2v1.3"/>',
};
const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;

/** Status: forma + texto (nunca só cor). */
const ROTULO = {
  pendente: 'Em aberto', vencida: 'Vencida', paga: 'Paga', cancelada: 'Cancelada', ativa: 'Ativo', pausada: 'Pausado', enviada: 'Enviada', erro: 'Erro', ok: 'OK',
  conectado: 'Conectado', desconectado: 'Desconectado', aguardando_qr: 'Aguardando QR', conectando: 'Conectando',
};
const tag = (s, txt) => `<span class="tag ${esc(s)}">${esc(txt || ROTULO[s] || s)}</span>`;
const GATILHO = (g) => ({ antes_3: 'Lembrete — 3 dias antes', no_dia: 'Vence hoje', depois_2: '2 dias de atraso', depois_7: '7 dias de atraso', manual: 'Manual' }[g] || g);
const cab = (titulo, sub = '', acoes = '') => `<div class="cab"><div><h1>${esc(titulo)}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div><span class="sp"></span>${acoes ? `<div class="acoes-cab">${acoes}</div>` : ''}</div>`;
const vazio = (cols, txt) => `<tr><td colspan=${cols} class="vazio">${ic('vazio')}${txt}</td></tr>`;
const tb = (html) => `<div class="tbl"><table>${html}</table></div>`;
const secao = (t, extra = '') => `<div class="secao"><h2>${esc(t)}</h2>${extra}</div>`;
const hojeExtenso = () => new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 3200); }

async function api(path, opts = {}) {
  const r = await fetch('/api' + path, { ...opts, headers: { 'content-type': 'application/json', 'x-api-key': localStorage.chave || '' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (r.status === 401) { mostrarLogin(); throw new Error('Não autorizado'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { toast(j.erro || 'Erro'); throw new Error(j.erro); }
  return j;
}

// ---------------- Marca da agência e tema ----------------
let MARCA = { nome: '', cor: '#2340F5', logo: '' };
function tintaSobre(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#111214' : '#ffffff';
}
const marcaHtml = (m) => (m.logo ? `<img src="${esc(m.logo)}" alt="${esc(m.nome || 'Agência')}">` : `<span class="selo" aria-hidden="true">${esc(iniciais(m.nome))}</span><b>${esc(m.nome || 'Sua agência')}</b>`);
function aplicarMarca(m) {
  MARCA = { ...MARCA, ...m };
  const cor = /^#[0-9a-f]{6}$/i.test(MARCA.cor) ? MARCA.cor : '#2340F5';
  document.documentElement.style.setProperty('--acento', cor);
  document.documentElement.style.setProperty('--acento-tinta', tintaSobre(cor));
  document.querySelectorAll('.marca').forEach((el) => { el.innerHTML = marcaHtml(MARCA); });
  document.title = `${MARCA.nome || 'Carteira'} · SENTINEL`;
}
const temaAtual = () => document.documentElement.dataset.tema || (matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro');
function pintarBotaoTema() { document.querySelectorAll('.tema').forEach((b) => { b.innerHTML = ic(temaAtual() === 'escuro' ? 'sol' : 'lua'); b.title = temaAtual() === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'; }); }
function alternarTema() {
  const novo = temaAtual() === 'escuro' ? 'claro' : 'escuro';
  document.documentElement.dataset.tema = novo; localStorage.tema = novo; pintarBotaoTema();
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', pintarBotaoTema);

function mostrarLogin() {
  $('#login').classList.remove('hidden'); $('#app').classList.add('hidden');
  fetch('/api/marca').then((r) => r.json()).then(aplicarMarca).catch(() => {});
  setTimeout(() => $('#chave').focus(), 0);
}
async function entrar(e) { e.preventDefault(); localStorage.chave = $('#chave').value; $('#login').classList.add('hidden'); iniciar(); }

// ---------------- Diálogos próprios (sem alert/confirm/prompt nativos) ----------------
function fecharDlg(d) {
  if (!d.open) return;
  if (semMovimento()) return d.close();
  d.classList.add('fechando');
  const fim = () => { d.classList.remove('fechando'); d.close(); };
  d.addEventListener('animationend', fim, { once: true });
  setTimeout(() => d.open && d.classList.contains('fechando') && fim(), 400);
}
document.addEventListener('click', (e) => { const b = e.target.closest('dialog button[value="cancel"]'); if (b) { e.preventDefault(); fecharDlg(b.closest('dialog')); } });
document.querySelectorAll('dialog').forEach((d) => {
  d.addEventListener('cancel', (e) => { e.preventDefault(); fecharDlg(d); });
  d.addEventListener('click', (e) => { if (e.target === d) fecharDlg(d); }); // toque fora fecha
});

/** Confirmação: resolve true/false. */
function confirmar(texto, { titulo = 'Tem certeza?', ok = 'Confirmar', perigo = false } = {}) {
  return new Promise((resolve) => {
    const d = $('#conf'); const f = $('#conf-form');
    f.innerHTML = `<h3>${esc(titulo)}</h3><p>${esc(texto)}</p><div class="acts"><span class="sp"></span><button value="cancel" type="button">Voltar</button><button value="ok" class="${perigo ? 'danger cheio' : 'pri'}">${esc(ok)}</button></div>`;
    let r = false;
    f.onsubmit = (e) => { e.preventDefault(); r = true; fecharDlg(d); };
    d.addEventListener('close', () => resolve(r), { once: true });
    d.showModal(); $('button[value="ok"]', f).focus();
  });
}
/** Pergunta um valor: resolve string ou null. */
function pedir(titulo, rotulo, { valor = '', tipo = 'text', ajuda = '' } = {}) {
  return new Promise((resolve) => {
    const d = $('#conf'); const f = $('#conf-form');
    f.innerHTML = `<h3>${esc(titulo)}</h3><label>${esc(rotulo)}<input id="pd_v" type="${tipo}" value="${esc(valor)}" ${tipo === 'number' ? 'step="0.01" inputmode="decimal"' : ''}></label>${ajuda ? `<p class="muted" style="margin:0;font-size:13px">${esc(ajuda)}</p>` : ''}
      <div class="acts"><span class="sp"></span><button value="cancel" type="button">Cancelar</button><button value="ok" class="pri">Salvar</button></div>`;
    let r = null;
    f.onsubmit = (e) => { e.preventDefault(); r = $('#pd_v').value; fecharDlg(d); };
    d.addEventListener('close', () => resolve(r), { once: true });
    d.showModal(); $('#pd_v').select();
  });
}

/** Formulário em diálogo. campos: [{n, l, t, v, op, req, lg}] */
function form(titulo, campos, onSalvar, { extra = '', esquerda = '', sub = '' } = {}) {
  const f = $('#dlg-form');
  f.innerHTML = `<h3>${esc(titulo)}</h3>${sub ? `<p class="muted" style="margin:-8px 0 0">${sub}</p>` : ''}<div class="grade-form">` + campos.map((c) => {
    const id = 'f_' + c.n; const req = c.req ? 'required' : '';
    let inp;
    if (c.t === 'select') inp = `<select id="${id}" ${req}>${c.op.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(c.v ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    else if (c.t === 'textarea') inp = `<textarea id="${id}" ${req} rows="3" style="min-height:84px">${esc(c.v)}</textarea>`;
    else inp = `<input id="${id}" type="${c.t || 'text'}" value="${esc(c.v)}" ${req} ${c.t === 'number' ? 'step="0.01" inputmode="decimal"' : ''} ${c.ph ? `placeholder="${esc(c.ph)}"` : ''} ${c.t === 'tel' ? 'inputmode="tel"' : ''}>`;
    return `<label class="${c.lg ? 'lg' : ''}">${esc(c.l)}${c.req ? '' : ' <span class="opc">(opcional)</span>'}${inp}</label>`;
  }).join('') + `</div>` + extra + `<div class="acts">${esquerda}<span class="sp"></span><button value="cancel" type="button" formnovalidate>Cancelar</button><button class="pri" value="ok">Salvar</button></div>`;
  const dlg = $('#dlg');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const dados = Object.fromEntries(campos.map((c) => [c.n, $('#f_' + c.n).value]));
    const b = e.submitter || $('button.pri', f); b.disabled = true; b.textContent = 'Salvando…';
    try { await onSalvar(dados); fecharDlg(dlg); render(); } catch {} finally { b.disabled = false; b.textContent = 'Salvar'; }
  };
  dlg.showModal();
}

// ---------------- Menu de ações (substitui o <select> nativo) ----------------
let MENU_ITENS = [];
function abrirMenu(btn, itens) {
  const m = $('#menu');
  if (!m.hidden && m._dono === btn) return fecharMenu();
  MENU_ITENS = itens;
  m.innerHTML = itens.map((it, i) => (it === '-' ? '<hr>' : `<button type="button" role="menuitem" data-i="${i}" class="${it.perigo ? 'danger' : ''}">${ic(it.ic)}${esc(it.t)}</button>`)).join('');
  m.hidden = false; m._dono = btn; btn.setAttribute('aria-expanded', 'true');
  const r = btn.getBoundingClientRect(); const w = m.offsetWidth; const h = m.offsetHeight;
  let left = Math.min(Math.max(8, r.right - w), innerWidth - w - 8);
  let top = r.bottom + 6; if (top + h > innerHeight - 8) { top = r.top - h - 6; m.style.transformOrigin = 'bottom right'; } else m.style.transformOrigin = 'top right';
  m.style.left = left + 'px'; m.style.top = Math.max(8, top) + 'px';
  $('button', m)?.focus();
}
function fecharMenu() { const m = $('#menu'); if (m.hidden) return; m.hidden = true; m._dono?.setAttribute('aria-expanded', 'false'); m._dono?.focus({ preventScroll: true }); m._dono = null; }
$('#menu').addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (!b) return; const it = MENU_ITENS[b.dataset.i]; fecharMenu(); it.fn(); });
$('#menu').addEventListener('keydown', (e) => {
  const bs = [...$('#menu').querySelectorAll('button')]; const i = bs.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
  if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
  if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); fecharMenu(); }
});
document.addEventListener('pointerdown', (e) => { const m = $('#menu'); if (!m.hidden && !m.contains(e.target) && !m._dono?.contains(e.target)) fecharMenu(); });
addEventListener('resize', fecharMenu); addEventListener('scroll', () => { if (!$('#menu').hidden) fecharMenu(); }, { passive: true });
const btnMenu = (fnNome, id, rotulo = 'Mais ações') => `<button class="sm ico" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="${rotulo}" title="${rotulo}" onclick="${fnNome}(this, ${id})">${ic('mais')}</button>`;

// ---------------- Telas ----------------
const views = {
  async hoje() {
    const l = await api('/cobranca/previa');
    views._fila = l;
    $('#cont-hoje').textContent = l.length || '';
    const total = l.reduce((s, x) => s + Number(x.valor || 0), 0);
    const atrasadas = l.filter((x) => x.vencimento < hoje()).length;
    if (!l.length) return cab('Cobrar hoje', esc(hojeExtenso())) + `<div class="feito"><h2>Nada para cobrar hoje.</h2><p>A régua não tem mensagens pendentes para ${esc(hojeExtenso())}.</p><a class="btn" href="#faturas" style="margin-top:12px">Ver faturas em aberto</a></div>`;
    return cab('Cobrar hoje', esc(hojeExtenso())) +
      `<div class="resumo-fila"><div><small>Mensagens</small><b id="rf-n">${l.length}</b></div><div><small>Valor em cobrança</small><b id="rf-v">${brl(total)}</b></div>${atrasadas ? `<div><small>Em atraso</small><b style="color:var(--perigo)">${atrasadas}</b></div>` : ''}</div>
      <div class="fila">${l.map((x, i) => {
        const st = x.vencimento < hoje() ? 'vencida' : 'pendente';
        return `<article class="cobr" id="cobr-${i}" data-v="${Number(x.valor || 0)}">
          <div class="topo-c"><div class="quem"><b>${esc(x.cliente)}</b><div class="sub">${esc(x.contato ? x.contato + ' · ' : '')}<span class="num">${tel(x.telefone)}</span></div><div class="etapa-n">${esc(GATILHO(x.gatilho))} · ${esc(x.descricao || '')}</div></div>
            <div class="valor"><span class="num">${brl(x.valor)}</span>${tag(st, st === 'vencida' ? 'Venceu ' + dtCurta(x.vencimento) : 'Vence ' + dtCurta(x.vencimento))}</div></div>
          <div class="msg" id="msg-${i}"><pre>${fmtWa(x.texto)}</pre><button type="button" class="ver" aria-expanded="false" onclick="verMsg(${i}, this)">Ver mensagem inteira</button></div>
          <div class="acts"><button class="pri" onclick="marcarEnviada(${i})">${ic('ok')}Marcar como enviada</button><button onclick="abrirWhats(views._fila[${i}].link, ${i})">${ic('whatsapp')}Abrir WhatsApp</button><button onclick="copiarTexto(views._fila[${i}].texto)">${ic('copiar')}Copiar texto</button></div>
        </article>`; }).join('')}</div>`;
  },

  async dashboard() {
    const d = await api('/dashboard');
    const mesNome = new Date().toLocaleDateString('pt-BR', { month: 'long' });
    const pct = d.previsto_mes ? Math.min(1, d.recebido_mes / d.previsto_mes) : 0;
    const [int, cent] = brl(d.recebido_mes).split(',');
    const rankMax = Math.max(1, ...d.ranking.map((r) => r.mrr));
    const fig = (rot, val, sub, cls = '') => `<div class="fig-l ${cls}"><small>${rot}</small><b>${val}</b><span class="sub">${sub}</span></div>`;
    return cab('Painel', esc(hojeExtenso()), `<button onclick="previa()">${ic('olho')}Prévia de hoje</button><button class="pri" onclick="executar()">${ic('envio')}Enviar cobranças agora</button>`) +
      `<section class="lead">
        <div class="lead-fig"><small>Recebido em ${mesNome}</small><div class="grande">${int}<span class="cent">,${cent}</span></div>
          <div class="de">de <b class="num">${brl(d.previsto_mes)}</b> previstos no mês · ${Math.round(pct * 100)}%</div>
          <div class="trilho" role="img" aria-label="${Math.round(pct * 100)}% do previsto recebido"><i style="transform:scaleX(${pct})"></i></div></div>
        <div class="figs">
          ${fig('Receita recorrente (MRR)', brl(d.mrr), `${d.assinaturas} contrato(s) ativo(s)`)}
          ${fig('A receber', brl(d.a_receber.v), `${d.a_receber.n} fatura(s) em aberto`)}
          ${fig('Inadimplência', brl(d.vencidas.v), d.inadimplentes ? `${d.inadimplentes} cliente(s) · ${d.vencidas.n} fatura(s)` : 'Ninguém em atraso', d.vencidas.n ? 'alerta' : '')}
          ${fig('Clientes ativos', d.clientes, `${d.mensagens_hoje} mensagem(ns) hoje`)}
        </div>
      </section>
      <div class="duo">
        <section>${secao('Receita dos últimos 6 meses', '<span class="muted">pagamentos recebidos</span>')}${grafico(d.receita_meses, d.previsto_mes)}</section>
        <section>${secao('Clientes por receita', '<a href="#clientes">Todos</a>')}
          <ol class="rank">${d.ranking.map((r) => `<li><a href="#" onclick="verCliente(${r.id});return false">${esc(r.nome)}</a><span class="fig">${brl(r.mrr)}</span><span class="medida"><i style="transform:scaleX(${(r.mrr / rankMax).toFixed(3)})"></i></span></li>`).join('') || '<li class="muted">Sem contratos ativos.</li>'}</ol></section>
      </div>
      ${secao('Próximos vencimentos', '<a href="#faturas">Todas as faturas</a>')}
      ${tabelaFaturas(d.proximas, { compacta: true })}`;
  },

  async clientes() {
    const q = views._q || '';
    const l = await api('/clientes?q=' + encodeURIComponent(q));
    const mrr = l.reduce((s, c) => s + Number(c.mrr || 0), 0);
    return cab('Clientes', `${l.length} conta(s) · ${brl(mrr)} por mês`, `<button onclick="importar()">${ic('importar')}Importar CSV</button><button class="pri" onclick="editCliente()">${ic('mais_')}Novo cliente</button>`) +
      `<div class="bar"><label class="busca"><span class="hidden">Buscar</span>${ic('busca')}<input type="search" aria-label="Buscar clientes" placeholder="Empresa, contato, segmento, tag…" value="${esc(q)}" oninput="clearTimeout(views._qt);views._qt=setTimeout(()=>{views._q=this.value;render(true)},250)"></label></div>
      ${tb(`<tr><th>Empresa</th><th>Segmento</th><th>WhatsApp</th><th class="n">Por mês</th><th class="n">Em atraso</th><th></th></tr>
      ${l.map((c) => `<tr><td data-m="a"><a class="lk" href="#" onclick="verCliente(${c.id});return false">${esc(c.nome)}</a> ${c.ativo ? '' : tag('cancelada', 'Inativo')}<div class="sub">${esc(c.contato || 'Sem contato definido')}</div></td>
        <td data-m="lin" data-l="Segmento" class="${c.segmento || c.tags ? '' : 'sem-rot'}">${esc(c.segmento || '')}${c.tags ? ' ' + c.tags.split(',').filter((t) => t.trim()).map((t) => `<span class="chip">${esc(t.trim())}</span>`).join(' ') : ''}${c.segmento || c.tags ? '' : '<span class="muted">—</span>'}</td>
        <td class="num" data-m="esconde">${tel(c.telefone)}</td><td class="n" data-m="b"><b class="num">${c.mrr ? brl(c.mrr) : '—'}</b></td>
        <td class="n" data-m="${c.em_atraso ? 'lin' : 'esconde'}" data-l="Em atraso">${c.em_atraso ? `<span class="atraso-v">${brl(c.em_atraso)}</span>` : '<span class="muted">—</span>'}</td>
        <td class="acoes" data-m="esconde"><button class="sm" onclick="editCliente(${c.id})">${ic('lapis')}Editar</button></td></tr>`).join('') || vazio(6, q ? 'Nenhum cliente encontrado para essa busca.' : 'Nenhum cliente ainda. Cadastre ou importe um CSV.')}`)}`;
  },

  async planos() {
    const l = await api('/planos');
    return cab('Serviços', 'O catálogo da agência. Cada contrato parte de um serviço e pode ter valor e descrição próprios.', `<button class="pri" onclick="editPlano()">${ic('mais_')}Novo serviço</button>`) +
      tb(`<tr><th>Serviço</th><th>Ciclo</th><th class="n">Contratos</th><th class="n">Valor base</th><th></th></tr>
      ${l.map((p, i) => `<tr><td data-m="a"><b>${esc(p.nome)}</b> ${p.ativo ? '' : tag('cancelada', 'Inativo')}${p.descricao ? `<div class="sub">${esc(p.descricao)}</div>` : ''}</td><td data-m="lin" data-l="Ciclo">${CICLO[p.ciclo] || p.ciclo}</td><td class="n" data-m="lin" data-l="Contratos ativos">${p.assinantes}</td><td class="n" data-m="b"><b class="num">${brl(p.valor)}</b></td>
      <td class="acoes"><button class="sm" onclick="editPlano(views._planos[${i}])">${ic('lapis')}Editar</button><button class="sm ico danger" aria-label="Excluir serviço" title="Excluir" onclick="del('/planos/${p.id}', 'Excluir o serviço ${esc(p.nome).replace(/'/g, '')}?')">${ic('lixo')}</button></td></tr>`).join('') || vazio(5, 'Cadastre o primeiro serviço: fee mensal, gestão de redes, tráfego pago…')}`) + ((views._planos = l), '');
  },

  async assinaturas() {
    const st = views._ast ?? 'ativa';
    const l = await api('/assinaturas?status=' + st);
    views._subs = l;
    const total = l.reduce((s, a) => s + Number(a.valor_final || 0), 0);
    return cab('Contratos', 'Serviços recorrentes de cada cliente.', `<button class="pri" onclick="novaAssinatura()">${ic('mais_')}Novo contrato</button>`) +
      `<div class="bar"><div class="seg" role="tablist">${[['ativa', 'Ativos'], ['pausada', 'Pausados'], ['cancelada', 'Encerrados'], ['', 'Todos']].map(([v, t]) =>
        `<button role="tab" aria-selected="${st === v}" class="${st === v ? 'on' : ''}" onclick="views._ast='${v}';render(true)">${t}</button>`).join('')}</div><span class="sp"></span><span class="muted num">${l.length} · ${brl(total)}</span></div>` +
      tb(`<tr><th>Cliente</th><th>Vigência</th><th>Próx. venc.</th><th>Status</th><th class="n">Valor</th><th></th></tr>
      ${l.map((a, i) => `<tr><td data-m="a"><b>${esc(a.cliente_nome)}</b><div class="sub">${esc(a.plano)}${a.plano !== a.servico ? ` <span class="muted">· ${esc(a.servico)}</span>` : ''} · ${CICLO[a.ciclo] || a.ciclo}</div></td>
      <td data-m="lin" data-l="Vigência" class="num">${a.inicio ? dt(a.inicio) : '—'} → ${a.fim ? dt(a.fim) : 'sem fim'}</td>
      <td class="num" data-m="lin" data-l="Próximo vencimento">${dt(a.proximo_vencimento)} <span class="muted">· dia ${a.dia_vencimento}</span></td>
      <td data-m="lin" class="sem-rot">${tag(a.status)}${a.cobranca_automatica ? '' : ' <span class="chip">régua desligada</span>'}</td>
      <td class="n" data-m="b"><b class="num">${brl(a.valor_final)}</b></td>
      <td class="acoes">${btnMenu('menuContrato', i, 'Ações do contrato')}</td></tr>`).join('') || vazio(6, 'Nenhum contrato aqui.')}`);
  },

  async faturas() {
    const st = views._st ?? 'pendente';
    const l = await api('/faturas?status=' + st);
    return cab('Faturas', `${l.length} fatura(s) · ${brl(l.reduce((s, f) => s + Number(f.valor || 0), 0))}`, `<button onclick="novaFatura()">${ic('mais_')}Cobrança avulsa</button>`) +
      `<div class="bar"><div class="seg" role="tablist">${[['pendente', 'Em aberto'], ['vencida', 'Vencidas'], ['paga', 'Pagas'], ['cancelada', 'Canceladas'], ['', 'Todas']].map(([v, t]) =>
      `<button role="tab" aria-selected="${st === v}" class="${st === v ? 'on' : ''}" onclick="views._st='${v}';render(true)">${t}</button>`).join('')}</div></div>${tabelaFaturas(l)}`;
  },

  async mensagens() {
    const l = await api('/mensagens');
    return cab('Mensagens', 'Histórico do que saiu pela régua, à mão ou pelo número conectado.') + tb(`<tr><th>Data</th><th>Cliente</th><th>Etapa</th><th>Mensagem</th><th>Status</th></tr>
      ${l.map((m) => `<tr><td class="num" data-m="lin" data-l="Em" style="white-space:nowrap">${dt(m.enviado_em)} ${m.enviado_em.slice(11, 16)}</td><td data-m="a"><b>${esc(m.cliente_nome || '—')}</b><div class="sub num">${tel(m.telefone)}</div></td>
      <td data-m="lin" data-l="Etapa">${esc(GATILHO(m.gatilho))}</td><td data-m="lin" class="sem-rot" style="max-width:460px"><pre style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(m.texto)}</pre>${m.erro ? `<div style="color:var(--perigo)">${esc(m.erro)}</div>` : ''}</td><td data-m="b">${tag(m.status)}</td></tr>`).join('') || vazio(5, 'Nada enviado ainda. As mensagens da régua aparecem aqui.')}`);
  },

  async whatsapp() {
    const s = await api('/whatsapp');
    clearTimeout(views._wt);
    if (s.status === 'aguardando_qr' || views._conectando) views._wt = setTimeout(() => location.hash === '#whatsapp' && render(true), 3000);
    if (s.status === 'conectado') views._conectando = false;
    const conectado = s.status === 'conectado';
    return cab('WhatsApp', 'O número que envia as cobranças automáticas.') + `<div class="wa"><div>
      <div class="estado">${tag(s.status)} ${s.numero ? `<span>Número <b class="num">${tel(s.numero)}</b></span>` : ''}</div>
      ${conectado ? `<p>Tudo pronto. As cobranças da régua saem deste número no horário configurado.</p>
        <div class="acoes-cab"><button onclick="testeMsg()">${ic('envio')}Enviar mensagem de teste</button><button class="danger" onclick="waAcao('desconectar')">${ic('desligar')}Desconectar</button></div>`
      : `<p>Conecte o WhatsApp da agência como aparelho para que as cobranças saiam sozinhas. Sem conectar, você ainda pode cobrar à mão em <a href="#hoje">Cobrar hoje</a>.</p>
        <ol><li>Toque em <b>Gerar QR Code</b>.</li><li>No WhatsApp do número da agência: <b>Aparelhos conectados</b> → <b>Conectar aparelho</b>.</li><li>Escaneie o QR Code desta tela. No celular, abra o SENTINEL em outro aparelho para escanear.</li></ol>
        <button class="pri" onclick="views._conectando=true;waAcao('conectar')">${ic('qr')}Gerar QR Code</button>`}
      <div class="aviso">${ic('alerta')}<p style="margin:0">As mensagens saem como "aparelho conectado". Os envios automáticos esperam de 8 a 16 s entre si para reduzir o risco de bloqueio.</p></div></div>
      <div class="qr">${s.qr ? `<img src="${s.qr}" width="280" height="280" alt="QR Code para conectar o WhatsApp"><span>O código se renova sozinho.</span>`
        : conectado ? `${ic('ok')}<span>Aparelho conectado</span>` : `${ic('qr')}<span>${views._conectando ? 'Gerando código…' : 'O QR Code aparece aqui'}</span>`}</div></div>`;
  },

  async config() {
    const c = await api('/config');
    views._cfg = c; views._logo = c.agencia_logo || '';
    const cores = ['#2340F5', '#111214', '#E5484D', '#F76B15', '#0F8A5F', '#7A5AF8', '#D6409F', '#0090FF'];
    const VARS = ['{contato}', '{empresa}', '{agencia}', '{plano}', '{valor}', '{vencimento}', '{dias_atraso}', '{pagamento}'];
    return cab('Agência e régua', 'Identidade da agência, rotina de envio e as mensagens de cobrança.', `<button class="pri" onclick="salvarConfig()">${ic('ok')}Salvar</button>`) + `
      <section class="bloco"><header><h2>Agência</h2><p>Aparece no menu, no login e nas mensagens em <code>{agencia}</code>.</p></header><div class="corpo">
        <label>Nome da agência<input id="c_nome" value="${esc(c.agencia_nome)}" maxlength="60"></label>
        <div><label for="c_cor">Cor de acento</label><div class="cores" style="margin-top:6px">${cores.map((h) => `<button type="button" class="amostra" style="background:${h}" aria-label="Usar ${h}" aria-pressed="${h.toLowerCase() === String(c.agencia_cor).toLowerCase()}" onclick="escolherCor('${h}')"></button>`).join('')}
          <input id="c_cor" type="color" value="${esc(c.agencia_cor)}" oninput="escolherCor(this.value)" aria-label="Outra cor"></div></div>
        <div><label for="c_logo">Logo <span class="opc">(opcional — PNG, JPG, SVG ou WebP)</span></label><div class="logo-campo" style="margin-top:6px"><div class="logo-prev" id="logo-prev">${c.agencia_logo ? `<img src="${esc(c.agencia_logo)}" alt="Logo atual">` : '<span class="muted" style="font-size:13px">Sem logo</span>'}</div>
          <input id="c_logo" type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" onchange="lerLogo(this)" style="max-width:280px">${c.agencia_logo ? `<button type="button" class="ghost danger" onclick="views._logo='';$('#logo-prev').innerHTML='<span class=muted>Sem logo</span>'">Remover</button>` : ''}</div></div>
      </div></section>
      <section class="bloco"><header><h2>Rotina diária</h2><p>Quando o sistema gera as faturas e dispara a régua pelo número conectado.</p></header><div class="corpo grade-form">
        <label>Horário do envio<input id="c_hora" type="time" value="${esc(c.horario_envio)}"></label>
        <label>Gerar fatura com antecedência de (dias)<input id="c_dias" type="number" min="0" value="${esc(c.dias_gerar_fatura)}"></label>
        <label class="lg">Dados de pagamento <span class="opc">— entram em {pagamento}</span><textarea id="c_pag" rows="3" style="min-height:84px">${esc(c.pagamento)}</textarea></label></div></section>
      <section class="bloco"><header><h2>Régua de cobrança</h2><p>Dias: negativo = antes do vencimento, 0 = no dia, positivo = depois. Toque numa variável para inserir no texto.</p></header><div class="corpo">
        <div class="vars">${VARS.map((v) => `<button type="button" onmousedown="event.preventDefault()" onclick="inserirVar('${v}')">${v}</button>`).join('')}</div>
        <div id="etapas">${c.regua.map(etapaHtml).join('')}</div>
        <div><button onclick="$('#etapas').insertAdjacentHTML('beforeend', etapaHtml({gatilho:'etapa_'+Date.now()%1000, dias:1, ativo:true, texto:''}))">${ic('mais_')}Adicionar etapa</button></div></div></section>
      <section class="bloco"><header><h2>Integração</h2><p>Sincronize clientes de outro sistema pela API (cabeçalho <code>x-api-key</code>).</p></header><div class="corpo">
      <pre class="codigo">POST ${location.origin}/api/clientes/importar
{ "origem": "crm", "clientes": [
  { "id_externo": "123", "empresa": "Café Aurora", "contato": "Marina Lopes",
    "telefone": "11999998888", "email": "financeiro@cafeaurora.com.br",
    "segmento": "Alimentação", "servico": "Gestão de redes", "valor": 2400,
    "dia_vencimento": 10 } ] }</pre></div></section>`;
  },
};

// ---------------- Painel: gráfico SVG próprio ----------------
function grafico(meses, previstoAtual) {
  const estreito = innerWidth < 761; // no celular o viewBox é menor para o texto não encolher
  const W = estreito ? 360 : 640, H = 230, topo = 28, base = H - 30, larg = estreito ? 38 : 56;
  const max = Math.max(1, ...meses.map((m) => m.v), previstoAtual || 0) * 1.08;
  const passo = W / meses.length;
  const y = (v) => base - (v / max) * (base - topo);
  const guias = [0.5, 1].map((f) => `<line class="guia" x1="0" x2="${W}" y1="${y(max / 1.08 * f).toFixed(1)}" y2="${y(max / 1.08 * f).toFixed(1)}"/>`).join('');
  const barras = meses.map((m, i) => {
    const x = i * passo + (passo - larg) / 2; const atual = i === meses.length - 1; const h = base - y(m.v);
    const [ano, mes] = m.mes.split('-');
    const prev = atual && previstoAtual > m.v ? `<rect x="${x}" y="${y(previstoAtual).toFixed(1)}" width="${larg}" height="${(base - y(previstoAtual)).toFixed(1)}" style="fill:none;stroke:var(--acento-ui);stroke-dasharray:3 3;stroke-width:1"/>` : '';
    return `${prev}<rect class="barra ${atual ? 'atual' : ''}" style="--i:${i}" x="${x}" y="${(base - h).toFixed(1)}" width="${larg}" height="${Math.max(h, 0.5).toFixed(1)}" rx="2"/>
      <text class="v" x="${x + larg / 2}" y="${(y(Math.max(m.v, atual ? previstoAtual || 0 : 0)) - 8).toFixed(1)}" text-anchor="middle">${m.v ? brlCurto(m.v) : '—'}</text>
      <text x="${x + larg / 2}" y="${H - 8}" text-anchor="middle">${MESES[Number(mes) - 1]}${mes === '01' ? ' ' + ano.slice(2) : ''}</text>`;
  }).join('');
  return `<svg class="grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="Receita recebida por mês: ${meses.map((m) => `${MESES[Number(m.mes.slice(5)) - 1]} ${brl(m.v)}`).join(', ')}">${guias}${barras}<line class="base" x1="0" x2="${W}" y1="${base}" y2="${base}"/></svg>
    <p class="muted" style="font-size:13px;margin:8px 0 0">Mês atual em destaque; o contorno tracejado é o previsto.</p>`;
}

function etapaHtml(e) {
  return `<div class="etapa"><label>Nome da etapa<input class="e_g" value="${esc(e.gatilho)}"></label><label>Dias<input class="e_d" type="number" value="${e.dias}"></label>
    <label>Mensagem<textarea class="e_t" rows="8" style="min-height:180px">${esc(e.texto)}</textarea></label>
    <div class="fim"><label class="chk"><input class="e_a" type="checkbox" ${e.ativo ? 'checked' : ''}>Etapa ativa</label><button class="sm ghost danger" type="button" onclick="this.closest('.etapa').remove()">${ic('lixo')}Remover</button></div></div>`;
}
let ultimoTexto = null;
document.addEventListener('focusin', (e) => { if (e.target.matches('.e_t, #c_pag')) ultimoTexto = e.target; });
function inserirVar(v) {
  const t = ultimoTexto && document.contains(ultimoTexto) ? ultimoTexto : $('.e_t');
  if (!t) return;
  const [a, b] = [t.selectionStart ?? t.value.length, t.selectionEnd ?? t.value.length];
  t.value = t.value.slice(0, a) + v + t.value.slice(b); t.focus(); t.setSelectionRange(a + v.length, a + v.length);
}
function escolherCor(h) {
  $('#c_cor').value = h; aplicarMarca({ cor: h });
  document.querySelectorAll('.amostra').forEach((b) => b.setAttribute('aria-pressed', b.style.background && b.getAttribute('aria-label').endsWith(h)));
}
function lerLogo(inp) {
  const f = inp.files[0]; if (!f) return;
  if (f.size > 2e6) { inp.value = ''; return toast('Imagem muito grande (máx. 2 MB)'); }
  const rd = new FileReader();
  rd.onload = () => {
    const pronto = (url) => { views._logo = url; $('#logo-prev').innerHTML = `<img src="${url}" alt="Prévia do logo">`; };
    if (f.type === 'image/svg+xml') return pronto(rd.result);
    const img = new Image();
    img.onload = () => { // reduz para no máx. 360px de largura e salva em PNG (base64 leve na config)
      const k = Math.min(1, 360 / img.width, 120 / img.height); const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      pronto(c.toDataURL('image/png'));
    };
    img.src = rd.result;
  };
  rd.readAsDataURL(f);
}
async function salvarConfig() {
  const regua = [...document.querySelectorAll('.etapa')].map((el) => ({ gatilho: el.querySelector('.e_g').value.trim(), dias: Number(el.querySelector('.e_d').value), ativo: el.querySelector('.e_a').checked, texto: el.querySelector('.e_t').value }));
  const corpo = { regua, horario_envio: $('#c_hora').value, dias_gerar_fatura: $('#c_dias').value, pagamento: $('#c_pag').value, agencia_nome: $('#c_nome').value.trim(), agencia_cor: $('#c_cor').value, agencia_logo: views._logo || '' };
  await api('/config', { method: 'PUT', body: corpo });
  aplicarMarca({ nome: corpo.agencia_nome, cor: corpo.agencia_cor, logo: corpo.agencia_logo });
  toast('Configurações salvas');
}

function tabelaFaturas(l, { compacta = false } = {}) {
  const h = hoje(); views._fats = l;
  return tb(`<tr><th>Vencimento</th><th>Cliente</th><th>Status</th><th class="n">Valor</th><th></th></tr>
  ${l.map((f, i) => { const st = f.status === 'pendente' && f.vencimento < h ? 'vencida' : f.status;
    const stTxt = st === 'paga' && f.pago_em ? 'Paga em ' + dtCurta(f.pago_em) : null;
    return `<tr><td class="num" data-m="esconde">${dt(f.vencimento)}</td>
    <td data-m="a" class="nome"><b>${esc(f.cliente_nome)}</b><div class="sub">${esc(f.descricao)}<span class="so-m"> · vence ${dtCurta(f.vencimento)}</span></div></td>
    <td data-m="b2">${tag(st, stTxt)}${f.lembretes ? ` <span class="muted" style="font-size:12px">· ${f.lembretes} lembrete(s)</span>` : ''}</td>
    <td class="n" data-m="b"><b class="num">${brl(f.valor)}</b></td>
    <td class="acoes">${f.status === 'pendente' ? `<button class="sm" onclick="cobrarManual(${f.id})">${ic('whatsapp')}Cobrar</button><button class="sm" onclick="faturaAcao(${f.id},'pagar')">${ic('ok')}Dar baixa</button>${compacta ? '' : btnMenu('menuFatura', i, 'Mais ações da fatura')}`
      : `<button class="sm" onclick="faturaAcao(${f.id},'reabrir')">Reabrir</button>`}</td></tr>`; }).join('') || vazio(5, 'Nenhuma fatura por aqui.')}`);
}
function menuFatura(btn, i) {
  const f = views._fats[i];
  abrirMenu(btn, [
    { t: 'Enviar agora pelo número conectado', ic: 'envio', fn: () => faturaAcao(f.id, 'cobrar') },
    { t: 'Ver cliente', ic: 'clientes', fn: () => verCliente(f.cliente_id) },
    '-',
    { t: 'Cancelar fatura', ic: 'x', perigo: true, fn: () => faturaAcao(f.id, 'cancelar') },
  ]);
}
function menuContrato(btn, i) {
  const a = views._subs[i];
  const put = (body, msg) => api('/assinaturas/' + a.id, { method: 'PUT', body }).then(() => { toast(msg); render(true); });
  abrirMenu(btn, [
    a.status === 'ativa' ? { t: 'Pausar contrato', ic: 'pausa', fn: () => put({ status: 'pausada' }, 'Contrato pausado') } : { t: 'Reativar contrato', ic: 'play', fn: () => put({ status: 'ativa' }, 'Contrato reativado') },
    { t: 'Editar contrato', ic: 'lapis', fn: () => editContrato(a) },
    { t: a.cobranca_automatica ? 'Desligar régua automática' : 'Ligar régua automática', ic: 'envio', fn: () => put({ cobranca_automatica: !a.cobranca_automatica }, 'Régua ' + (a.cobranca_automatica ? 'desligada' : 'ligada')) },
    { t: 'Alterar valor', ic: 'moeda', fn: async () => { const v = await pedir('Alterar valor', 'Novo valor (R$)', { valor: a.valor ?? '', tipo: 'number', ajuda: 'Deixe vazio para usar o valor base do serviço.' }); if (v !== null) put({ valor: v }, 'Valor atualizado'); } },
    '-',
    { t: 'Encerrar contrato', ic: 'x', perigo: true, fn: async () => { if (await confirmar(`Encerrar o contrato de ${a.cliente_nome}? Faturas futuras em aberto serão canceladas.`, { titulo: 'Encerrar contrato', ok: 'Encerrar', perigo: true })) put({ status: 'cancelada' }, 'Contrato encerrado'); } },
    { t: 'Excluir com faturas', ic: 'lixo', perigo: true, fn: async () => { if (await confirmar('Excluir o contrato e todas as faturas dele? Não dá para desfazer.', { titulo: 'Excluir contrato', ok: 'Excluir', perigo: true })) { await api('/assinaturas/' + a.id, { method: 'DELETE' }); toast('Contrato excluído'); render(true); } } },
  ]);
}

// ---------------- Cobrança manual (fluxo nº 1 no celular) ----------------
async function copiarTexto(t) {
  try { await navigator.clipboard.writeText(t); }
  catch { const a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
  toast('Mensagem copiada');
}
function verMsg(i, b) { const m = $('#msg-' + i); const on = m.classList.toggle('aberta'); b.textContent = on ? 'Recolher' : 'Ver mensagem inteira'; b.setAttribute('aria-expanded', on); }
function abrirWhats(link, i) {
  window.open(link, '_blank', 'noopener');
  if (i != null) $('#cobr-' + i)?.classList.add('aberta');
  const volta = () => { if (document.visibilityState !== 'visible') return; document.removeEventListener('visibilitychange', volta);
    const c = i != null ? $('#cobr-' + i) : $('#dlg[open] .pri'); if (c) { c.scrollIntoView({ block: 'center', behavior: semMovimento() ? 'auto' : 'smooth' }); toast('Enviou? Toque em "Marcar como enviada".'); } };
  setTimeout(() => document.addEventListener('visibilitychange', volta), 300);
}
/** Saída coreografada: o card desliza e some; os de baixo sobem (FLIP, só transform). */
async function sairCard(card) {
  const irmaos = []; for (let s = card.nextElementSibling; s; s = s.nextElementSibling) irmaos.push(s);
  if (semMovimento()) { card.remove(); return; }
  card.classList.add('saindo');
  await espera(240);
  const antes = irmaos.map((s) => s.getBoundingClientRect().top);
  card.remove();
  irmaos.forEach((s, k) => { s.style.transition = 'none'; s.style.transform = `translateY(${antes[k] - s.getBoundingClientRect().top}px)`; });
  requestAnimationFrame(() => requestAnimationFrame(() => irmaos.forEach((s, k) => {
    s.style.transition = `transform 380ms var(--ease-saida) ${k * 30}ms`; s.style.transform = '';
    s.addEventListener('transitionend', () => { s.style.transition = ''; }, { once: true });
  })));
}
async function marcarEnviada(i) {
  const x = views._fila[i]; const card = $('#cobr-' + i);
  const b = card && $('button.pri', card); if (b) b.disabled = true;
  try { await api(`/faturas/${x.fatura_id}/marcar-enviada`, { method: 'POST', body: { gatilho: x.gatilho, texto: x.texto } }); }
  catch { if (b) b.disabled = false; return; }
  toast(`Cobrança de ${x.cliente} registrada`);
  await sairCard(card);
  const resto = document.querySelectorAll('.cobr');
  $('#cont-hoje').textContent = resto.length || '';
  if (!resto.length) return render(true);
  $('#rf-n').textContent = resto.length;
  $('#rf-v').textContent = brl([...resto].reduce((s, c) => s + Number(c.dataset.v), 0));
}
async function cobrarManual(id) {
  const m = await api(`/faturas/${id}/mensagem`);
  const f = $('#dlg-form');
  f.innerHTML = `<h3>Cobrar pelo WhatsApp</h3><p class="muted" style="margin:-8px 0 0"><span class="num">${tel(m.telefone)}</span> · ${esc(GATILHO(m.gatilho))}</p>
    <label>Mensagem <span class="opc">(pode editar antes de enviar)</span><textarea id="cm_txt" rows="9">${esc(m.texto)}</textarea></label>
    <div class="acts"><button type="button" onclick="copiarTexto($('#cm_txt').value)">${ic('copiar')}Copiar</button>
    <button type="button" onclick="abrirWhats('https://wa.me/${esc(m.telefone)}?text='+encodeURIComponent($('#cm_txt').value))">${ic('whatsapp')}Abrir WhatsApp</button>
    <span class="sp"></span><button type="button" class="pri" onclick="enviadaDlg(${m.fatura_id}, '${esc(m.gatilho)}')">${ic('ok')}Marcar como enviada</button></div>`;
  f.onsubmit = (e) => e.preventDefault();
  $('#dlg').showModal();
}
async function enviadaDlg(id, gatilho) {
  await api(`/faturas/${id}/marcar-enviada`, { method: 'POST', body: { gatilho, texto: $('#cm_txt').value } });
  toast('Cobrança registrada'); fecharDlg($('#dlg')); render(true);
}

async function editCliente(id) {
  const c = id ? await api('/clientes/' + id) : {};
  form(id ? 'Editar cliente' : 'Novo cliente', [
    { n: 'nome', l: 'Empresa / nome fantasia', v: c.nome, req: 1, lg: 1 },
    { n: 'documento', l: 'CNPJ ou CPF', v: c.documento }, { n: 'segmento', l: 'Segmento', v: c.segmento, ph: 'Ex.: Alimentação' },
    { n: 'contato', l: 'Contato responsável', v: c.contato, ph: 'Quem recebe a cobrança' }, { n: 'telefone', l: 'WhatsApp do contato', t: 'tel', v: c.telefone ? tel(c.telefone) : '', req: 1, ph: '(11) 99999-0000' },
    { n: 'email', l: 'E-mail financeiro', t: 'email', v: c.email }, { n: 'tags', l: 'Tags', v: c.tags, ph: 'redes, tráfego, site' },
    { n: 'ativo', l: 'Situação', t: 'select', v: c.ativo ?? 1, op: [[1, 'Ativo'], [0, 'Inativo']], req: 1 },
    { n: 'observacoes', l: 'Observações', t: 'textarea', v: c.observacoes, lg: 1 }],
    (d) => api(id ? '/clientes/' + id : '/clientes', { method: id ? 'PUT' : 'POST', body: { ...d, ativo: d.ativo === '1' } }),
    { esquerda: id ? `<button type="button" class="ghost danger" onclick="excluirCliente(${id})">${ic('lixo')}Excluir</button>` : '' });
}
async function excluirCliente(id) {
  if (!(await confirmar('Excluir o cliente com todos os contratos, faturas e histórico? Não dá para desfazer.', { titulo: 'Excluir cliente', ok: 'Excluir', perigo: true }))) return;
  await api('/clientes/' + id, { method: 'DELETE' }); fecharDlg($('#dlg')); toast('Cliente excluído'); location.hash = 'clientes'; render(true);
}
async function verCliente(id) {
  const c = await api('/clientes/' + id);
  views._subs = c.assinaturas.map((a) => ({ ...a, cliente_nome: c.nome }));
  const mrr = c.assinaturas.filter((a) => a.status === 'ativa').reduce((s, a) => s + a.valor_final / ({ trimestral: 3, semestral: 6, anual: 12 }[a.ciclo] || 1), 0);
  const item = (rot, val) => (val ? `<div><dt>${rot}</dt><dd>${val}</dd></div>` : '');
  const m = $('#main');
  m.innerHTML = topoMobile() + `<div class="bar"><button class="ghost" onclick="location.hash='clientes';render()">${ic('voltar')}Clientes</button></div>
    <div class="cab"><div style="display:flex;gap:var(--e-4);align-items:center"><div class="monograma" aria-hidden="true">${esc(iniciais(c.nome))}</div><div><h1>${esc(c.nome)}</h1><p class="sub">${esc(c.segmento || 'Cliente')} · ${mrr ? brl(mrr) + ' por mês' : 'sem contrato ativo'}</p></div></div><span class="sp"></span>
    <div class="acoes-cab"><button onclick="msgCliente(${id})">${ic('whatsapp')}Mensagem</button><button onclick="novaAssinatura(${id})">${ic('mais_')}Contrato</button><button onclick="editCliente(${id})">${ic('lapis')}Editar</button></div></div>
    <dl class="ficha" style="margin:0">${item('Contato', esc(c.contato || '—'))}${item('WhatsApp', `<span class="num">${tel(c.telefone)}</span>`)}${item('E-mail financeiro', esc(c.email || '—'))}${item('CNPJ / CPF', `<span class="num">${esc(c.documento || '—')}</span>`)}${c.tags ? item('Tags', c.tags.split(',').map((t) => `<span class="chip">${esc(t.trim())}</span>`).join(' ')) : ''}</dl>
    ${c.observacoes ? `<p class="obs">${esc(c.observacoes)}</p>` : ''}
    ${secao('Contratos')}${tb(`<tr><th>Contrato</th><th>Vigência</th><th>Status</th><th class="n">Valor</th><th></th></tr>${c.assinaturas.map((a, i) => `<tr><td data-m="a"><b>${esc(a.plano)}</b><div class="sub">${esc(a.servico)} · ${CICLO[a.ciclo] || a.ciclo} · próx. ${dt(a.proximo_vencimento)}</div></td><td class="num" data-m="lin" data-l="Vigência">${a.inicio ? dt(a.inicio) : '—'} → ${a.fim ? dt(a.fim) : 'sem fim'}</td><td data-m="lin" class="sem-rot">${tag(a.status)}</td><td class="n" data-m="b"><b class="num">${brl(a.valor_final)}</b></td><td class="acoes">${btnMenu('menuContrato', i, 'Ações do contrato')}</td></tr>`).join('') || vazio(5, 'Sem contratos.')}`)}
    ${secao('Faturas')}${tabelaFaturas(c.faturas.map((f) => ({ ...f, cliente_nome: c.nome })))}
    ${secao('Mensagens')}${tb(`<tr><th>Data</th><th>Mensagem</th><th>Status</th></tr>${c.mensagens.map((x) => `<tr><td class="num" data-m="a">${dt(x.enviado_em)}</td><td data-m="lin" class="sem-rot"><pre style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(x.texto)}</pre></td><td data-m="b">${tag(x.status)}</td></tr>`).join('') || vazio(3, 'Nenhuma mensagem enviada.')}`)}`;
  m.classList.remove('entra'); void m.offsetWidth; marcarEntrada(m);
  rotularTabelas(); pintarBotaoTema(); aplicarMarca({}); window.scrollTo(0, 0);
}
function editPlano(p = {}) {
  form(p.id ? 'Editar serviço' : 'Novo serviço', [{ n: 'nome', l: 'Nome do serviço', v: p.nome, req: 1, lg: 1, ph: 'Ex.: Gestão de redes sociais' }, { n: 'valor', l: 'Valor base (R$)', t: 'number', v: p.valor, req: 1 },
    { n: 'ciclo', l: 'Ciclo de cobrança', t: 'select', v: p.ciclo, req: 1, op: [['mensal', 'Mensal'], ['trimestral', 'Trimestral'], ['semestral', 'Semestral'], ['anual', 'Anual']] },
    { n: 'descricao', l: 'O que inclui', v: p.descricao, lg: 1, ph: 'Ex.: 12 posts, 4 reels, relatório mensal' }],
    (d) => api(p.id ? '/planos/' + p.id : '/planos', { method: p.id ? 'PUT' : 'POST', body: { ...d, ativo: p.ativo === 0 ? false : true } }));
}
async function novaAssinatura(clienteId) {
  const [cs, ps] = await Promise.all([api('/clientes'), api('/planos')]);
  if (!ps.length) return toast('Cadastre um serviço primeiro');
  form('Novo contrato', [
    { n: 'cliente_id', l: 'Cliente', t: 'select', v: clienteId, req: 1, lg: 1, op: cs.map((c) => [c.id, c.nome]) },
    { n: 'plano_id', l: 'Serviço', t: 'select', req: 1, lg: 1, op: ps.filter((p) => p.ativo).map((p) => [p.id, `${p.nome} — ${brl(p.valor)} (${CICLO[p.ciclo]})`]) },
    { n: 'descricao', l: 'Descrição no contrato', lg: 1, ph: 'Ex.: Fee mensal — Instagram + TikTok' },
    { n: 'valor', l: 'Valor negociado (R$)', t: 'number', ph: 'Vazio = valor do serviço' },
    { n: 'dia_vencimento', l: 'Dia do vencimento', t: 'number', v: 10, req: 1 },
    { n: 'inicio', l: 'Início', t: 'date', v: hoje() }, { n: 'fim', l: 'Fim / fidelidade até', t: 'date' },
    { n: 'proximo_vencimento', l: 'Primeiro vencimento', t: 'date', lg: 1 }],
    (d) => api('/assinaturas', { method: 'POST', body: d }));
}
function editContrato(a) {
  form('Editar contrato', [
    { n: 'descricao', l: 'Descrição no contrato', v: a.descricao, lg: 1 },
    { n: 'valor', l: 'Valor negociado (R$)', t: 'number', v: a.valor, ph: 'Vazio = valor do serviço' },
    { n: 'dia_vencimento', l: 'Dia do vencimento', t: 'number', v: a.dia_vencimento, req: 1 },
    { n: 'inicio', l: 'Início', t: 'date', v: a.inicio }, { n: 'fim', l: 'Fim / fidelidade até', t: 'date', v: a.fim }],
    (d) => api('/assinaturas/' + a.id, { method: 'PUT', body: { ...d, dia_vencimento: Number(d.dia_vencimento) } }), { sub: esc(a.cliente_nome) });
}
async function novaFatura() {
  const cs = await api('/clientes');
  form('Cobrança avulsa', [{ n: 'cliente_id', l: 'Cliente', t: 'select', req: 1, lg: 1, op: cs.map((c) => [c.id, c.nome]) }, { n: 'descricao', l: 'Descrição', v: '', lg: 1, ph: 'Ex.: Ensaio fotográfico de produto' },
    { n: 'valor', l: 'Valor (R$)', t: 'number', req: 1 }, { n: 'vencimento', l: 'Vencimento', t: 'date', v: hoje(), req: 1 }], (d) => api('/faturas', { method: 'POST', body: { ...d, descricao: d.descricao || 'Cobrança avulsa' } }));
}
async function faturaAcao(id, a) {
  if (a === 'cancelar' && !(await confirmar('A fatura deixa de ser cobrada pela régua.', { titulo: 'Cancelar fatura?', ok: 'Cancelar fatura', perigo: true }))) return;
  await api(`/faturas/${id}/${a}`, { method: 'POST', body: {} });
  toast({ cobrar: 'Cobrança enviada no WhatsApp', pagar: 'Pagamento registrado', reabrir: 'Fatura reaberta', cancelar: 'Fatura cancelada' }[a]); render(true);
}
function msgCliente(id) { form('Mensagem no WhatsApp', [{ n: 'texto', l: 'Mensagem', t: 'textarea', req: 1, lg: 1 }], (d) => api('/mensagens', { method: 'POST', body: { cliente_id: id, texto: d.texto } }).then(() => toast('Enviada'))); }
async function previa() {
  const l = await api('/cobranca/previa');
  $('#dlg-form').innerHTML = `<h3>${l.length ? `${l.length} mensagem(ns) para hoje` : 'Nada para hoje'}</h3>${l.map((x) => `<div class="dlg-msg"><b>${esc(x.cliente)}</b> <span class="muted">${esc(GATILHO(x.gatilho))}</span><pre style="margin-top:8px;font-size:13px;color:var(--tinta-2)">${fmtWa(x.texto)}</pre></div>`).join('') || '<p class="muted" style="margin:0">A régua não tem mensagens pendentes hoje.</p>'}<div class="acts"><span class="sp"></span><button value="cancel" type="button">Fechar</button></div>`;
  $('#dlg-form').onsubmit = (e) => e.preventDefault();
  $('#dlg').showModal();
}
async function executar() {
  if (!(await confirmar('As mensagens do dia saem agora pelo número conectado, com intervalo entre cada uma.', { titulo: 'Enviar cobranças agora?', ok: 'Enviar agora' }))) return;
  toast('Enviando… pode levar alguns minutos'); const r = await api('/cobranca/executar', { method: 'POST' });
  toast(`Enviadas: ${r.enviadas} · erros: ${r.erros} · faturas geradas: ${r.geradas}`); render(true);
}
async function waAcao(a) {
  if (a === 'desconectar' && !(await confirmar('As cobranças automáticas param até você conectar de novo.', { titulo: 'Desconectar o WhatsApp?', ok: 'Desconectar', perigo: true }))) return;
  await api('/whatsapp/' + a, { method: 'POST' }); setTimeout(() => render(true), 1500);
}
function testeMsg() {
  form('Mensagem de teste', [{ n: 'telefone', l: 'Seu número', t: 'tel', req: 1, lg: 1 }], async (d) => {
    const c = await api('/clientes', { method: 'POST', body: { nome: 'Teste', telefone: d.telefone, ativo: false } });
    await api('/mensagens', { method: 'POST', body: { cliente_id: c.id, texto: `Teste de envio — ${MARCA.nome || 'SENTINEL'}` } }); await api('/clientes/' + c.id, { method: 'DELETE' }); toast('Mensagem enviada');
  });
}
function importar() {
  form('Importar clientes (CSV)', [{ n: 'origem', l: 'Origem (nome do sistema)', v: 'planilha', req: 1, lg: 1 }],
    async (d) => {
      const file = $('#f_arq').files[0]; if (!file) { toast('Escolha um arquivo'); throw 0; }
      const r = await api('/clientes/importar', { method: 'POST', body: { origem: d.origem, csv: await file.text() } });
      toast(`Criados ${r.criados} · atualizados ${r.atualizados} · contratos ${r.assinaturas}${r.erros.length ? ' · erros ' + r.erros.length : ''}`);
    },
    { extra: `<label>Arquivo CSV<input id="f_arq" type="file" accept=".csv,text/csv"></label><p class="muted" style="margin:0;font-size:13px">Colunas: <b>empresa, telefone</b>, contato, email, documento, segmento, tags, id_externo — e para já criar o contrato: <b>servico, valor, dia_vencimento</b>, ciclo. Separador , ou ; — <a href="modelo.csv" download>baixar modelo</a>.</p>` });
}
async function del(p, msg = 'Confirmar exclusão?') { if (await confirmar(msg, { titulo: 'Excluir', ok: 'Excluir', perigo: true })) { await api(p, { method: 'DELETE' }); toast('Excluído'); render(true); } }

// ---------------- Navegação ----------------
/** Rótulo da coluna em cada célula (usado no celular, onde a tabela vira lista). */
function rotularTabelas() {
  document.querySelectorAll('#main table').forEach((t) => {
    const ths = [...(t.querySelector('tr')?.querySelectorAll('th') || [])].map((th) => th.textContent.trim());
    t.querySelectorAll('tr').forEach((tr) => [...tr.children].forEach((td, i) => { if (td.tagName === 'TD' && !td.dataset.l) td.dataset.l = ths[i] ?? ''; }));
  });
}
function alternarMais(forcar) {
  const f = $('#folha-mais'); const aberto = !f.hidden;
  const on = forcar ?? !aberto;
  $('#mais').setAttribute('aria-expanded', on);
  if (on === aberto) return;
  if (on) {
    const v = location.hash.slice(1);
    f.innerHTML = `<div class="marca-f"><div class="marca">${marcaHtml(MARCA)}</div><button type="button" class="tema" onclick="alternarTema()" aria-label="Alternar tema claro/escuro"></button></div>` +
      [...document.querySelectorAll('nav a.extra')].map((a) => `<a href="#${a.dataset.v}" class="${a.dataset.v === v ? 'on' : ''}">${ic(a.dataset.i)}${esc(a.textContent)}</a>`).join('') +
      `<button type="button" class="linha" onclick="sair()">${ic('sair')}Sair</button>`;
    f.hidden = false; f.classList.add('fora'); pintarBotaoTema();
    const veu = document.createElement('div'); veu.className = 'folha-veu'; veu.onclick = () => alternarMais(false); f.before(veu);
    requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('fora')));
    f.querySelectorAll('a').forEach((a) => { a.onclick = () => alternarMais(false); });
    $('a, button', f)?.focus({ preventScroll: true });
  } else {
    $('.folha-veu')?.remove();
    f.classList.add('fora');
    const fim = () => { f.hidden = true; f.classList.remove('fora'); };
    if (semMovimento()) fim(); else setTimeout(fim, 320);
  }
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#folha-mais').hidden) alternarMais(false); });
function sair() { localStorage.removeItem('chave'); alternarMais(false); mostrarLogin(); }
const topoMobile = () => `<div class="topo"><a class="marca" href="#dashboard"></a><button type="button" class="tema" onclick="alternarTema()" aria-label="Alternar tema claro/escuro"></button></div>`;
function marcarEntrada(m) {
  if (semMovimento()) return;
  [...m.children].forEach((el, i) => el.style.setProperty('--i', i));
  m.classList.add('entra');
  clearTimeout(m._e); m._e = setTimeout(() => m.classList.remove('entra'), 900);
}
const ESQ = '<div class="esqueleto" aria-busy="true" aria-label="Carregando"><i class="t"></i><i></i><i></i><i class="b"></i></div>';
/** render(true) = atualização na mesma tela (sem animação de entrada). */
async function render(mesma = false) {
  if ($('#app').classList.contains('hidden')) return;
  const v = location.hash.slice(1) || (matchMedia('(max-width:760px)').matches ? 'hoje' : 'dashboard');
  alternarMais(false); fecharMenu();
  document.querySelectorAll('nav a[data-v]').forEach((a) => { a.classList.toggle('on', a.dataset.v === v); a.toggleAttribute('aria-current', a.dataset.v === v); });
  const m = $('#main'); const t = setTimeout(() => { m.innerHTML = ESQ; }, 150);
  const y = mesma === true ? scrollY : 0;
  try {
    const html = await (views[v] || views.dashboard)(); clearTimeout(t);
    m.innerHTML = topoMobile() + html; rotularTabelas(); aplicarMarca({}); pintarBotaoTema();
    if (mesma !== true) { marcarEntrada(m); window.scrollTo(0, 0); } else window.scrollTo(0, y);
  } catch (e) { clearTimeout(t); if (!$('#app').classList.contains('hidden')) m.innerHTML = topoMobile() + `<div class="erro-view"><h2>Não foi possível carregar</h2><p class="muted">${esc(e.message || 'Verifique a conexão com o servidor.')}</p><button onclick="render()">Tentar de novo</button></div>`; }
  api('/whatsapp').then((s) => { $('#wa-badge').innerHTML = `${ic('whatsapp')}${tag(s.status)}`; }).catch(() => {});
  if (v !== 'hoje') api('/cobranca/previa').then((l) => { $('#cont-hoje').textContent = l.length || ''; }).catch(() => {});
}
document.querySelectorAll('nav a[data-v]').forEach((a) => { a.insertAdjacentHTML('afterbegin', ic(a.dataset.i)); a.onclick = (e) => { e.preventDefault(); if (location.hash === '#' + a.dataset.v) render(true); else location.hash = a.dataset.v; }; });
$('#mais').insertAdjacentHTML('afterbegin', ic('mais'));
window.onhashchange = () => render();
async function iniciar() {
  $('#app').classList.remove('hidden');
  try { aplicarMarca(await api('/marca')); } catch {}
  render();
}
pintarBotaoTema();
if (localStorage.chave) iniciar(); else mostrarLogin();
