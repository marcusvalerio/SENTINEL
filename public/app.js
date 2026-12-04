/* Piatã — núcleo do front: utilitários, API, diálogos, menu, acesso, navegação e tempo real.
   Os módulos (js/*.js) registram telas em `views`. Scripts clássicos com defer, sem dependências. */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const brlCurto = (v) => (Math.abs(v) >= 1000 ? 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : brl(v).replace(',00', ''));
const dt = (s) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '');
const dtCurta = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '');
const hoje = () => new Date().toLocaleDateString('sv-SE');
const somarDias = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
/** Texto de WhatsApp com *negrito* renderizado. */
const fmtWa = (t) => esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>');
const tel = (t) => (t || '').replace(/^55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Campo de fundo atrás do vidro: pausa com a aba oculta e fica estático com redução de movimento. */
(function campoFundo() {
  const c = document.getElementById('campo'); if (!c) return;
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  const ajusta = () => c.classList.toggle('pausa', document.hidden || mq.matches);
  document.addEventListener('visibilitychange', ajusta); mq.addEventListener?.('change', ajusta); ajusta();
})();
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** Variação em sobrescrito ao lado de um número grande: sinal + seta + texto (nunca só cor). */
const delta = (v, rot = '') => { if (!v) return ''; const up = v > 0;
  return `<sup class="delta ${up ? 'sobe' : 'desce'}" title="${esc(rot)}"><span aria-hidden="true">${up ? '↑' : '↓'}</span>${up ? '+' : '−'}${brlCurto(Math.abs(v))}<span class="sr"> ${esc(rot)}</span></sup>`; };
/** Defs SVG do sistema "til": gradientes verticais + máscara de listras horizontais (Stria). */
const tilDefs = (topo, base, W, H) => `<defs>
  ${[['gEnt', 'var(--flow, #C4D1FF)', 'var(--acento-ui)'], ['gSai', 'var(--afterglow, #F1C9F7)', 'var(--human-touch-medio)'], ['gNeu', 'var(--linha)', 'var(--linha-forte)'], ['gAtu', 'var(--flow, #C4D1FF)', 'var(--acento-ui)']]
    .map(([id, a, b]) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${topo}" x2="0" y2="${base}"><stop offset="0" style="stop-color:${a}"/><stop offset="1" style="stop-color:${b}"/></linearGradient>`).join('')}
  <pattern id="pL1" patternUnits="userSpaceOnUse" width="8" height="4"><rect width="8" height="3" style="fill:#fff"/></pattern>
  <pattern id="pL2" patternUnits="userSpaceOnUse" width="8" height="4"><rect width="8" height="2" style="fill:#fff"/></pattern>
  <mask id="mL1" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" style="fill:url(#pL1)"/></mask>
  <mask id="mL2" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" style="fill:url(#pL2)"/></mask></defs>`;
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const nomeMes = (m) => `${MESES_LONGOS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const CICLO = { mensal: 'Mensal', trimestral: 'Trimestral', semestral: 'Semestral', anual: 'Anual' };
const iniciais = (s) => (s || '?').trim().split(/\s+/).filter((p) => /\p{L}|\d/u.test(p[0])).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?';
const primeiroNome = (s) => String(s || '').trim().split(/\s+/)[0];
/** Prazo relativo curto: "hoje", "amanhã", "atrasado 3d", "12/12". */
function prazoRel(p) {
  if (!p) return '';
  const d = Math.round((new Date(p + 'T12:00') - new Date(hoje() + 'T12:00')) / 864e5);
  if (d === 0) return 'hoje'; if (d === 1) return 'amanhã'; if (d < 0) return `atrasado ${-d}d`;
  return d < 7 ? `em ${d} dias` : dtCurta(p);
}
const classePrazo = (p, feito) => (!p || feito ? '' : p < hoje() ? 'atrasado' : p <= somarDias(hoje(), 2) ? 'perto' : '');

// ---------------- Ícones (SVG próprios, traço 1.6, grade 24) ----------------
const IC = {
  inicio: '<path d="M4 10.5 12 4l8 6.5V20H14.5v-5.5h-5V20H4z"/>',
  comercial: '<path d="M3.5 5h17l-6.5 8v6l-4 1.5V13z"/>',
  projetos: '<rect x="3.5" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="10" rx="1"/><rect x="16.5" y="4" width="4" height="13" rx="1"/>',
  financeiro: '<path d="M4 19.5h16M6 16V11M10.5 16V7M15 16v-6M19.5 16V5"/>',
  chat: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v10a1.5 1.5 0 0 1-1.5 1.5H9l-5 4V5.5Z"/><path d="M8 9h8M8 12.5h5"/>',
  config: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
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
  seta: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  vazio: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 13h5l1.5 2.5h4l1.5-2.5h5"/>',
  importar: '<path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5"/><path d="M4 16v3.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V16"/>',
  pasta: '<path d="M3.5 6.5A1.5 1.5 0 0 1 5 5h4.5l2 2.5H19a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 19.5H5A1.5 1.5 0 0 1 3.5 18z"/>',
  baixar: '<path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14"/>',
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
  alca: '<circle cx="9" cy="6" r="1.3"/><circle cx="15" cy="6" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="9" cy="18" r="1.3"/><circle cx="15" cy="18" r="1.3"/>',
  calendario: '<rect x="3.5" y="5" width="17" height="15.5" rx="1.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  lista: '<path d="m4 6.5 1.5 1.5L8.5 5M4 12.5 5.5 14l3-3M4 18.5 5.5 20l3-3M11.5 7h8.5M11.5 13h8.5M11.5 19h8.5"/>',
  balao: '<path d="M5 18.5 3.5 21l.5-4.3A7.5 7.5 0 1 1 7.6 19.6"/>',
  pessoa: '<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/>',
  pessoas: '<circle cx="9" cy="8.5" r="3.3"/><path d="M2.8 19.5c.7-3.5 3.2-5.2 6.2-5.2s5.5 1.7 6.2 5.2M15.5 5.6a3.2 3.2 0 0 1 0 6M17.5 14.6c2 .6 3.3 2.2 3.8 4.9"/>',
  cerquilha: '<path d="M9.5 4 8 20M16 4l-1.5 16M4.5 9h16M3.5 15h16"/>',
  cadeado: '<rect x="4.5" y="10.5" width="15" height="10" rx="1.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  documento: '<path d="M6 3.5h9l3.5 3.5v13.5H6z"/><path d="M14.5 3.5V7.5h4"/>',
  setor: '<rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><rect x="13.5" y="13.5" width="7" height="7" rx="1"/>',
  fluxo: '<path d="M3.5 17.5 9 12l4 4 7.5-8.5"/><path d="M15.5 7.5h5v5"/>',
  saida: '<path d="M12 4v16M6 14l6 6 6-6"/>',
  escudo: '<path d="M12 3.5 19.5 6v5.5c0 4.6-3.1 8-7.5 9.5-4.4-1.5-7.5-4.9-7.5-9.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  aparelho: '<rect x="6.5" y="2.5" width="11" height="19" rx="2"/><path d="M10.5 18.5h3"/>',
  atividade: '<path d="M3 12h4l2.5-6 5 12 2.5-6h4"/>',
  fornecedor: '<path d="M3.5 9.5 5 4.5h14l1.5 5M3.5 9.5h17v1a3 3 0 0 1-5.7 1.3 3 3 0 0 1-5.6 0A3 3 0 0 1 3.5 10.5zM5 13v7.5h14V13"/>',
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
/** Avatar de iniciais; cor derivada do id (tons neutros + acento, sem arco-íris). */
const avatar = (u, cls = '') => (u ? `<span class="av ${cls}" data-t="${(Number(u.id) || 0) % 5}" title="${esc(u.nome)}" aria-hidden="true">${esc(iniciais(u.nome))}</span>` : '');
const seg = (opcoes, atual, aoEscolher, rotulo = 'Filtro') => `<div class="seg" role="group" aria-label="${esc(rotulo)}">${opcoes.map(([v, t]) =>
  `<button type="button" aria-pressed="${atual === v}" class="${atual === v ? 'on' : ''}" onclick="${aoEscolher}('${v}')">${t}</button>`).join('')}</div>`;

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 3200); }

/** Chamada à API com a sessão (cookie httpOnly). 401 → tela de acesso. */
async function api(path, opts = {}) {
  const r = await fetch('/api' + path, { ...opts, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (r.status === 401 && !opts.silencioso) { if (EU) { EU = null; mostrarAcesso(); } throw new Error('Sessão expirada'); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 403 && j.trocar_senha) { mostrarCriarSenha(); throw new Error(j.erro); }
  if (!r.ok) { if (!opts.silencioso) toast(j.erro || 'Erro'); const e = new Error(j.erro || 'Erro'); e.status = r.status; throw e; }
  return j;
}

// ---------------- Marca (agência + identidade Piatã) e tema ----------------
let MARCA = { nome: '', logo: '' };
/** Logo: o da marca Piatã (brand/), com versão negativa no escuro; um logo enviado em "Agência" tem prioridade. */
const marcaHtml = (m) => (m.logo ? `<img src="${esc(m.logo)}" alt="${esc(m.nome || 'Piatã')}">`
  : `<img class="logo-pos" src="/brand/piata-horizontal.svg" alt="${esc(m.nome || 'Estúdio Piatã')}"><img class="logo-neg" src="/brand/piata-horizontal-negativo.svg" alt="${esc(m.nome || 'Estúdio Piatã')}">`);
function aplicarMarca(m) {
  MARCA = { ...MARCA, ...m };
  $$('.marca').forEach((el) => { el.innerHTML = marcaHtml(MARCA); });
}
const temaAtual = () => document.documentElement.dataset.tema || (matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro');
function pintarBotaoTema() { $$('.tema').forEach((b) => { b.innerHTML = ic(temaAtual() === 'escuro' ? 'sol' : 'lua'); b.title = temaAtual() === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'; }); }
function alternarTema() {
  const novo = temaAtual() === 'escuro' ? 'claro' : 'escuro';
  document.documentElement.dataset.tema = novo; document.documentElement.dataset.theme = novo === 'escuro' ? 'dark' : 'light'; localStorage.tema = novo; pintarBotaoTema();
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', pintarBotaoTema);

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
$$('dialog').forEach((d) => {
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
function pedir(titulo, rotulo, { valor = '', tipo = 'text', ajuda = '', ok = 'Salvar' } = {}) {
  return new Promise((resolve) => {
    const d = $('#conf'); const f = $('#conf-form');
    f.innerHTML = `<h3>${esc(titulo)}</h3><label>${esc(rotulo)}<input id="pd_v" type="${tipo}" value="${esc(valor)}" ${tipo === 'number' ? 'step="0.01" inputmode="decimal"' : ''}></label>${ajuda ? `<p class="muted" style="margin:0;font-size:13px">${esc(ajuda)}</p>` : ''}
      <div class="acts"><span class="sp"></span><button value="cancel" type="button">Cancelar</button><button value="ok" class="pri">${esc(ok)}</button></div>`;
    let r = null;
    f.onsubmit = (e) => { e.preventDefault(); r = $('#pd_v').value; fecharDlg(d); };
    d.addEventListener('close', () => resolve(r), { once: true });
    d.showModal(); $('#pd_v').select();
  });
}

/** Formulário em diálogo. campos: [{n, l, t, v, op, req, lg, ph}] — t: text|number|date|select|textarea|checks|email|tel|password */
function form(titulo, campos, onSalvar, { extra = '', esquerda = '', sub = '', ok = 'Salvar', recarregar = true } = {}) {
  const f = $('#dlg-form');
  f.innerHTML = `<h3>${esc(titulo)}</h3>${sub ? `<p class="muted" style="margin:-8px 0 0">${sub}</p>` : ''}<div class="grade-form">` + campos.map((c) => {
    const id = 'f_' + c.n; const req = c.req ? 'required' : '';
    let inp;
    if (c.t === 'select') inp = `<select id="${id}" ${req}>${c.op.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(c.v ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    else if (c.t === 'textarea') inp = `<textarea id="${id}" ${req} rows="3" style="min-height:84px" ${c.ph ? `placeholder="${esc(c.ph)}"` : ''}>${esc(c.v)}</textarea>`;
    else if (c.t === 'checks') return `<fieldset class="checks ${c.lg ? 'lg' : ''}" id="${id}"><legend>${esc(c.l)}</legend>${c.op.map(([v, l]) => `<label class="chk"><input type="checkbox" value="${esc(v)}" ${(c.v || []).map(String).includes(String(v)) ? 'checked' : ''}>${esc(l)}</label>`).join('') || '<span class="muted">Nada para escolher.</span>'}</fieldset>`;
    else inp = `<input id="${id}" type="${c.t || 'text'}" value="${esc(c.v)}" ${req} ${c.t === 'number' ? 'step="0.01" inputmode="decimal"' : ''} ${c.ph ? `placeholder="${esc(c.ph)}"` : ''} ${c.t === 'tel' ? 'inputmode="tel"' : ''} ${c.auto ? `autocomplete="${c.auto}"` : ''} ${c.min ? `minlength="${c.min}"` : ''}>`;
    return `<label class="${c.lg ? 'lg' : ''}">${esc(c.l)}${c.req || c.t === 'select' ? '' : ' <span class="opc">(opcional)</span>'}${inp}</label>`;
  }).join('') + `</div>` + extra + `<div class="acts">${esquerda}<span class="sp"></span><button value="cancel" type="button" formnovalidate>Cancelar</button><button class="pri" value="ok">${esc(ok)}</button></div>`;
  const dlg = $('#dlg');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const dados = Object.fromEntries(campos.map((c) => [c.n, c.t === 'checks' ? $$(`#f_${c.n} input:checked`).map((i) => i.value) : $('#f_' + c.n).value]));
    const b = e.submitter || $('button.pri', f); b.disabled = true; const t0 = b.textContent; b.textContent = 'Salvando…';
    try { await onSalvar(dados); fecharDlg(dlg); if (recarregar) render(true); } catch {} finally { b.disabled = false; b.textContent = t0; }
  };
  dlg.classList.remove('largo');
  if (!dlg.open) dlg.showModal();
  $('input:not([type=checkbox]), textarea, select', f)?.focus();
}

// ---------------- Menu de ações (substitui o <select> nativo) ----------------
let MENU_ITENS = [];
function abrirMenu(btn, itens) {
  const m = $('#menu');
  if (!m.hidden && m._dono === btn) return fecharMenu();
  MENU_ITENS = itens;
  m.innerHTML = itens.map((it, i) => (it === '-' ? '<hr>' : it.titulo ? `<div class="menu-tit">${esc(it.titulo)}</div>` : `<button type="button" role="menuitem" data-i="${i}" class="${it.perigo ? 'danger' : ''}" ${it.atual ? 'aria-current="true"' : ''}>${ic(it.ic)}${esc(it.t)}</button>`)).join('');
  m.hidden = false; m._dono = btn; btn.setAttribute('aria-expanded', 'true');
  const r = btn.getBoundingClientRect(); const w = m.offsetWidth; const h = m.offsetHeight;
  const left = Math.min(Math.max(8, r.right - w), innerWidth - w - 8);
  let top = r.bottom + 6; if (top + h > innerHeight - 8) { top = r.top - h - 6; m.style.transformOrigin = 'bottom right'; } else m.style.transformOrigin = 'top right';
  m.style.left = left + 'px'; m.style.top = Math.max(8, top) + 'px';
  $('button', m)?.focus();
}
function fecharMenu() { const m = $('#menu'); if (m.hidden) return; m.hidden = true; m._dono?.setAttribute('aria-expanded', 'false'); if (document.contains(m._dono)) m._dono.focus({ preventScroll: true }); m._dono = null; }
$('#menu').addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (!b) return; const it = MENU_ITENS[b.dataset.i]; fecharMenu(); it.fn(); });
$('#menu').addEventListener('keydown', (e) => {
  const bs = $$('#menu button'); const i = bs.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
  if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
  if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); fecharMenu(); }
});
document.addEventListener('pointerdown', (e) => { const m = $('#menu'); if (!m.hidden && !m.contains(e.target) && !m._dono?.contains(e.target)) fecharMenu(); });
addEventListener('resize', fecharMenu); addEventListener('scroll', () => { if (!$('#menu').hidden) fecharMenu(); }, { passive: true });
const btnMenu = (fnNome, id, rotulo = 'Mais ações') => `<button class="sm ico" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="${rotulo}" title="${rotulo}" onclick="${fnNome}(this, ${id})">${ic('mais')}</button>`;

async function copiarTexto(t, msg = 'Mensagem copiada') {
  try { await navigator.clipboard.writeText(t); }
  catch { const a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
  toast(msg);
}

// ---------------- Acesso: configuração inicial e login ----------------
let EU = null; // usuário logado
let EQUIPE = []; // lista leve (id, nome, cargo, setores)
const pode = (area) => !!EU && (area === 'todos' || !area || EU.papel === 'admin' || !!EU.permissoes?.[area]);

async function mostrarAcesso(estado) {
  fecharTempoReal();
  $('#app').classList.add('hidden'); $('#acesso').classList.remove('hidden');
  fetch('/api/marca').then((r) => r.json()).then(aplicarMarca).catch(() => {});
  const est = estado?.configurado !== undefined ? estado : await fetch('/api/auth/estado').then((r) => r.json()).catch(() => ({ configurado: true }));
  const f = $('#acesso-form');
  if (!est.configurado) {
    f.innerHTML = `<div class="marca marca-login"></div><h1>Vamos montar o estúdio</h1><p>Primeiro acesso: crie a conta de quem administra o Piatã. Depois você convida a equipe.</p>
      <label>Nome do estúdio<input id="a_ag" value="Estúdio Piatã" maxlength="60" required></label>
      <label>Seu nome<input id="a_nome" autocomplete="name" required maxlength="80"></label>
      <label>E-mail<input id="a_email" type="email" autocomplete="email" required></label>
      <label>Senha <span class="opc">(mín. 8 caracteres)</span><input id="a_senha" type="password" autocomplete="new-password" minlength="8" required></label>
      <button class="pri">Criar conta de admin</button><small class="plataforma">Os setores Marketing, Design, Social, Comercial e Financeiro já vêm criados.</small>`;
    f.onsubmit = async (e) => {
      e.preventDefault(); const b = $('button.pri', f); b.disabled = true;
      try { EU = await api('/auth/setup', { method: 'POST', body: { agencia_nome: $('#a_ag').value, nome: $('#a_nome').value, email: $('#a_email').value, senha: $('#a_senha').value } }); iniciar(); }
      catch {} finally { b.disabled = false; }
    };
  } else {
    f.innerHTML = `<div class="marca marca-login"></div><h1>Entrar no Piatã</h1><p>Use o e-mail e a senha que o admin do estúdio criou para você.</p>
      <label>E-mail<input id="a_email" type="email" autocomplete="username" required></label>
      <label>Senha<input id="a_senha" type="password" autocomplete="current-password" required></label>
      <p class="erro-form" id="a_erro" role="alert"></p>
      <button class="pri">Entrar</button><small class="plataforma">Esqueceu a senha? Peça ao admin um novo acesso em Configurações → Equipe.</small>`;
    f.onsubmit = async (e) => {
      e.preventDefault(); const b = $('button.pri', f); b.disabled = true; $('#a_erro').textContent = '';
      try {
        const r = await api('/auth/login', { method: 'POST', body: { email: $('#a_email').value, senha: $('#a_senha').value }, silencioso: true });
        if (r.precisa_2fa) return mostrarSegundaEtapa(r.desafio);
        EU = r; entrou();
      }
      catch (err) { $('#a_erro').textContent = err.message; } finally { b.disabled = false; }
    };
  }
  aplicarMarca({});
  setTimeout(() => $('input', f)?.focus(), 0);
}
async function sair() {
  alternarMais(false);
  await api('/auth/logout', { method: 'POST', body: {} }).catch(() => {});
  EU = null; location.hash = ''; mostrarAcesso();
}

// ---------------- Navegação por áreas ----------------
/** Áreas → telas. perm: área de permissão exigida (servidor checa de novo). */
const AREAS = [
  { id: 'inicio', nome: 'Início', ic: 'inicio', telas: [['inicio', 'Início']] },
  { id: 'comercial', nome: 'Comercial', ic: 'comercial', perm: 'comercial', telas: [['funil', 'Funil'], ['propostas', 'Propostas'], ['clientes', 'Clientes', 'financeiro']] },
  { id: 'projetos', nome: 'Projetos', ic: 'projetos', telas: [['tarefas', 'Minhas tarefas'], ['projetos', 'Projetos'], ['quadro', null], ['marca', null]] },
  { id: 'financeiro', nome: 'Financeiro', ic: 'financeiro', perm: 'financeiro', telas: [['dashboard', 'Visão geral'], ['hoje', 'Cobrar hoje'], ['faturas', 'A receber'], ['pagar', 'A pagar'],
    ['fluxo', 'Fluxo de caixa'], ['resultado', 'Resultado do mês'], ['assinaturas', 'Contratos'], ['planos', 'Serviços'], ['fornecedores', 'Fornecedores'], ['mensagens', 'Mensagens enviadas']] },
  { id: 'chat', nome: 'Chat', ic: 'chat', telas: [['chat', 'Chat']] },
  { id: 'config', nome: 'Configurações', ic: 'config', telas: [['conta', 'Minha conta'], ['equipe', 'Equipe', 'admin'], ['setores', 'Setores', 'admin'], ['atividade', 'Atividade', 'admin'], ['config', 'Agência e régua', 'financeiro'], ['whatsapp', 'WhatsApp', 'financeiro']] },
];
const areaDe = (v) => AREAS.find((a) => a.telas.some(([t]) => t === v));
const telasVisiveis = (a) => a.telas.filter(([t, nome, perm]) => nome && pode(perm || a.perm));
const podeTela = (v) => { const a = areaDe(v); if (!a || !pode(a.perm)) return false; const t = a.telas.find(([x]) => x === v); return pode(t[2] || a.perm); };
const areasVisiveis = () => AREAS.filter((a) => pode(a.perm) && telasVisiveis(a).length);
/** No celular: 4 áreas na barra + "Mais". */
const areasBarra = () => areasVisiveis().filter((a) => ['inicio', 'projetos', 'chat', pode('financeiro') ? 'financeiro' : 'comercial'].includes(a.id)).slice(0, 4);

const CONT = { chat: 0, mencoes: 0, hoje: 0 };
function contador(n, rotulo) { return n ? `<span class="cont" aria-label="${n} ${rotulo}">${n > 99 ? '99+' : n}</span>` : ''; }
function montarNav() {
  const [v] = rota();
  const atual = areaDe(v)?.id;
  const contArea = (a) => (a.id === 'chat' ? contador(CONT.chat, 'não lidas') : a.id === 'financeiro' ? contador(CONT.hoje, 'cobranças hoje') : '');
  $('#nav').innerHTML = areasVisiveis().map((a) => {
    const subs = telasVisiveis(a);
    const sub = a.id === atual && subs.length > 1 ? `<div class="subs">${subs.map(([t, nome]) => `<a href="#${t}" class="${t === v || (t === 'projetos' && (v === 'quadro' || v === 'marca')) ? 'on' : ''}" ${t === v ? 'aria-current="page"' : ''}>${esc(nome)}${t === 'hoje' ? contador(CONT.hoje, 'cobranças') : ''}</a>`).join('')}</div>` : '';
    return `<a href="#${subs[0][0]}" data-area="${a.id}" class="area ${a.id === atual ? 'on' : ''} ${areasBarra().includes(a) ? '' : 'extra'}" ${a.id === atual ? 'aria-current="true"' : ''}>${ic(a.ic)}<span>${esc(a.nome)}</span>${contArea(a)}</a>${sub}`;
  }).join('') + `<button id="mais" type="button" aria-expanded="false" aria-controls="folha-mais" onclick="alternarMais()">${ic('mais')}<span>Mais</span></button>`;
  requestAnimationFrame(tilTudo);
  $('#eu-rodape').innerHTML = EU ? `<a href="#conta" class="eu">${avatar(EU)}<span><b>${esc(EU.nome)}</b><small>${esc({ admin: 'Admin', financeiro: 'Financeiro', membro: 'Membro' }[EU.papel])}</small></span></a>` : '';
}
/** Sub-navegação da área (no celular vira uma faixa rolável no topo). */
function subnavHtml(v) {
  const a = areaDe(v); if (!a) return '';
  const subs = telasVisiveis(a); if (subs.length < 2) return '';
  return `<nav class="subnav" aria-label="${esc(a.nome)}">${subs.map(([t, nome]) => `<a href="#${t}" class="${t === v || (t === 'projetos' && (v === 'quadro' || v === 'marca')) ? 'on' : ''}" ${t === v ? 'aria-current="page"' : ''}>${esc(nome)}</a>`).join('')}</nav>`;
}
function alternarMais(forcar) {
  const f = $('#folha-mais'); const aberto = !f.hidden;
  const on = forcar ?? !aberto;
  $('#mais')?.setAttribute('aria-expanded', on);
  if (on === aberto) return;
  if (on) {
    const extras = areasVisiveis().filter((a) => !areasBarra().includes(a));
    f.innerHTML = `<div class="marca-f"><div class="marca">${marcaHtml(MARCA)}</div><button type="button" class="tema" onclick="alternarTema()" aria-label="Alternar tema claro/escuro"></button></div>` +
      extras.map((a) => `<div class="folha-grupo"><h2>${ic(a.ic)}${esc(a.nome)}</h2>${telasVisiveis(a).map(([t, nome]) => `<a href="#${t}">${esc(nome)}</a>`).join('')}</div>`).join('') +
      (EU?.papel === 'admin' ? `<button type="button" class="linha" onclick="alternarMais(false);novoAcessoForm()">${ic('mais_')}Novo acesso</button>` : '') +
      `<button type="button" class="linha" onclick="sair()">${ic('sair')}Sair <span class="muted">· ${esc(EU?.nome || '')}</span></button>`;
    f.hidden = false; f.classList.add('fora'); pintarBotaoTema();
    const veu = document.createElement('div'); veu.className = 'folha-veu'; veu.onclick = () => alternarMais(false); f.before(veu);
    requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('fora')));
    $$('a', f).forEach((a) => { a.onclick = () => alternarMais(false); });
    $('a, button', f)?.focus({ preventScroll: true });
  } else {
    $('.folha-veu')?.remove();
    f.classList.add('fora');
    const fim = () => { f.hidden = true; f.classList.remove('fora'); };
    if (semMovimento()) fim(); else setTimeout(fim, 320);
  }
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#folha-mais').hidden) alternarMais(false); });

/** Rótulo da coluna em cada célula (usado no celular, onde a tabela vira lista). */
function rotularTabelas() {
  $$('#main table').forEach((t) => {
    const ths = [...(t.querySelector('tr')?.querySelectorAll('th') || [])].map((th) => th.textContent.trim());
    t.querySelectorAll('tr').forEach((tr) => [...tr.children].forEach((td, i) => { if (td.tagName === 'TD' && !td.dataset.l) td.dataset.l = ths[i] ?? ''; }));
  });
}
const topoMobile = () => `<div class="topo"><a class="marca" href="#inicio"></a><button type="button" class="tema" onclick="alternarTema()" aria-label="Alternar tema claro/escuro"></button></div>`;
function marcarEntrada(m) {
  if (semMovimento()) return;
  [...m.children].forEach((el, i) => el.style.setProperty('--i', i));
  m.classList.add('entra');
  clearTimeout(m._e); m._e = setTimeout(() => m.classList.remove('entra'), 900);
}
const ESQ = '<div class="esqueleto" aria-busy="true" aria-label="Carregando"><i class="t"></i><i></i><i></i><i class="b"></i></div>';
const rota = () => { const [v, ...p] = decodeURIComponent(location.hash.slice(1)).split('/'); return [v || 'inicio', ...p]; };
/** Telas que ocupam a largura toda / altura toda. */
const LARGAS = new Set(['quadro', 'funil']); const CHEIAS = new Set(['chat']);

/* ---------------- Til: a barra do logo como indicador que desliza ----------------
   Um <i class="til-ind"> por grupo de abas; guarda a última posição por grupo para
   deslizar da aba anterior até a nova (só transform). */
const TIL_POS = {};
function tilIndicador(grupo, chave, eixo = 'x') {
  if (!grupo) return;
  const on = grupo.querySelector(':scope > .on, :scope > a[aria-current]');
  let ind = grupo.querySelector(':scope > .til-ind');
  if (!on || !on.offsetWidth) { ind?.remove(); return; }
  if (eixo === 'x' && grupo.scrollWidth > grupo.clientWidth) grupo.scrollLeft = Math.max(0, on.offsetLeft - 24);
  if (!ind) { ind = document.createElement('i'); ind.className = 'til-ind'; ind.setAttribute('aria-hidden', 'true'); grupo.prepend(ind); }
  const pos = () => eixo === 'y' ? `translate3d(0,${on.offsetTop}px,0)` : `translate3d(${on.offsetLeft + (on.offsetWidth - ind.offsetWidth) / 2}px,0,0)`;
  const alvo = pos(); const antes = TIL_POS[chave];
  if (antes && antes !== alvo && !semMovimento()) {
    ind.style.transition = 'none'; ind.style.transform = antes; void ind.offsetWidth;
    ind.style.transition = ''; requestAnimationFrame(() => { ind.style.transform = alvo; });
  } else ind.style.transform = alvo;
  TIL_POS[chave] = alvo;
}
function tilTudo() {
  const nav = $('#nav'); if (!nav) return;
  tilIndicador(nav, innerWidth < 761 ? 'nav-m' : 'nav-d', innerWidth < 761 ? 'x' : 'y');
  document.querySelectorAll('#main .subnav, #main .abas-proj').forEach((g, i) => tilIndicador(g, 'sub-' + g.className.split(' ')[0] + (g.getAttribute('aria-label') || i)));
}
addEventListener('resize', () => { for (const k in TIL_POS) delete TIL_POS[k]; tilTudo(); }, { passive: true });
let renderSeq = 0;
/** render(true) = atualização na mesma tela (sem animação de entrada). */
async function render(mesma = false) {
  if (!EU) return;
  let [v, ...params] = rota();
  if (!views[v] || !podeTela(v)) { if (views[v]) toast('Você não tem acesso a essa área'); v = 'inicio'; params = []; if (location.hash && location.hash !== '#inicio') history.replaceState(null, '', '#inicio'); }
  alternarMais(false); fecharMenu();
  const seq = ++renderSeq;
  const m = $('#main');
  if (views._sair && views._sair.v !== v) { views._sair.fn(); views._sair = null; }
  m.classList.toggle('largo', LARGAS.has(v)); m.classList.toggle('cheio', CHEIAS.has(v));
  document.body.dataset.tela = v;
  montarNav();
  const t = setTimeout(() => { if (seq === renderSeq) m.innerHTML = topoMobile() + subnavHtml(v) + ESQ; }, 150);
  const y = mesma === true ? scrollY : 0;
  try {
    const html = await views[v](...params); clearTimeout(t);
    if (seq !== renderSeq) return; // outra navegação começou
    m.innerHTML = (CHEIAS.has(v) ? '' : topoMobile() + subnavHtml(v)) + html; rotularTabelas(); aplicarMarca({}); pintarBotaoTema(); tilTudo();
    views[v + 'Apos']?.(...params);
    if (mesma !== true) { marcarEntrada(m); window.scrollTo(0, 0); } else window.scrollTo(0, y);
  } catch (e) {
    clearTimeout(t);
    if (EU && seq === renderSeq) m.innerHTML = topoMobile() + `<div class="erro-view"><h2>Não foi possível carregar</h2><p class="muted">${esc(e.message || 'Verifique a conexão com o servidor.')}</p><button onclick="render()">Tentar de novo</button></div>`;
  }
  if (pode('financeiro')) {
    api('/whatsapp', { silencioso: true }).then((s) => { $('#wa-badge').innerHTML = `${ic('whatsapp')}${tag(s.status)}`; }).catch(() => {});
    if (v !== 'hoje') api('/cobranca/previa', { silencioso: true }).then((l) => { if (CONT.hoje !== l.length) { CONT.hoje = l.length; montarNav(); } }).catch(() => {});
  } else $('#wa-badge').innerHTML = '';
}
window.onhashchange = () => render();
/** Compatibilidade com a tela "Cobrar hoje" da carteira, que atualiza o contador direto. */
Object.defineProperty(window, 'contHoje', { set(n) { CONT.hoje = n; montarNav(); } });

// ---------------- Tempo real (Server-Sent Events) ----------------
let FONTE = null;
const OUVINTES = { mensagem: [], lida: [], presenca: [] };
let ONLINE = new Set();
function abrirTempoReal() {
  if (FONTE || !EU) return;
  FONTE = new EventSource('/api/chat/stream');
  FONTE.addEventListener('pronto', (e) => { ONLINE = new Set(JSON.parse(e.data).online); atualizarNaoLidas(); });
  FONTE.addEventListener('presenca', (e) => { ONLINE = new Set(JSON.parse(e.data).online); OUVINTES.presenca.forEach((f) => f()); });
  FONTE.addEventListener('mensagem', (e) => {
    const d = JSON.parse(e.data);
    let tratado = false;
    OUVINTES.mensagem.forEach((f) => { if (f(d)) tratado = true; });
    if (!tratado && d.msg.usuario_id !== EU.id) {
      const mencao = String(d.msg.mencoes || '').includes(`,${EU.id},`);
      toast(`${mencao ? 'Você foi mencionado por' : 'Nova mensagem de'} ${primeiroNome(d.msg.autor)}`);
    }
    atualizarNaoLidas();
  });
  FONTE.addEventListener('lida', () => atualizarNaoLidas());
  FONTE.onerror = () => { if (FONTE?.readyState === 2) { FONTE = null; setTimeout(abrirTempoReal, 5000); } };
}
function fecharTempoReal() { FONTE?.close(); FONTE = null; }
let tNaoLidas;
function atualizarNaoLidas() {
  clearTimeout(tNaoLidas);
  tNaoLidas = setTimeout(() => api('/chat/nao-lidas', { silencioso: true }).then((n) => {
    if (n.total !== CONT.chat || n.mencoes !== CONT.mencoes) { CONT.chat = n.total; CONT.mencoes = n.mencoes; montarNav(); }
    document.title = `${n.total ? `(${n.total}) ` : ''}${MARCA.nome || 'Piatã'} · Piatã`;
  }).catch(() => {}), 120);
}

// ---------------- Início da sessão ----------------
const views = {};
async function iniciar() {
  $('#acesso').classList.add('hidden'); $('#app').classList.remove('hidden');
  try { aplicarMarca(await api('/marca')); } catch {}
  EQUIPE = await api('/equipe').catch(() => []);
  render();
  abrirTempoReal();
}
async function boot() {
  pintarBotaoTema();
  const s = await fetch('/api/auth/sessao').then((r) => r.json()).catch(() => ({}));
  if (s.usuario) { EU = s.usuario; entrou(); } else mostrarAcesso(s);
}
document.addEventListener('DOMContentLoaded', boot);
