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
/** Número que muda: o valor novo sobe 4px e aparece (só transform/opacity). */
function pulsoNum(el) { if (!el || semMovimento()) return; el.classList.remove('muda'); void el.offsetWidth; el.classList.add('muda'); }
const NUM_ANT = {};
/** Marca, entre uma pintura e outra, os números que mudaram (chave → texto). */
function numerosMudaram(raiz, sel, chave) { $$(sel, raiz).forEach((el, i) => { const k = chave(el, i); const t = el.textContent; if (k in NUM_ANT && NUM_ANT[k] !== t) pulsoNum(el); NUM_ANT[k] = t; }); }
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

// ---------------- Ícones (desenho próprio "Grafite": grade 24, área viva 3–21, traço 1.75, pontas e cantos redondos) ----------------
// .s = detalhe sólido. IC_ATIVO = versão preenchida usada no item ativo da navegação.
const IC = {
  inicio: '<path d="M4 10.2 12 4l8 6.2V19a1.5 1.5 0 0 1-1.5 1.5h-3.5V15a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5.5H5.5A1.5 1.5 0 0 1 4 19z"/>',
  comercial: '<path d="M4 5h16l-6 7.5V18l-4 2.5v-8z"/>',
  projetos: '<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M9.5 4v16M15 4v16"/>',
  financeiro: '<path d="M4 20h16"/><rect x="5" y="12" width="3.5" height="5" rx="1"/><rect x="10.25" y="8" width="3.5" height="9" rx="1"/><rect x="15.5" y="4.5" width="3.5" height="12.5" rx="1"/>',
  chat: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.2a.5.5 0 0 1-.8-.4V17h0A1 1 0 0 1 4 16z"/>',
  config: '<path d="M4 7.5h8M18 7.5h2M4 16.5h2M12 16.5h8"/><circle cx="15" cy="7.5" r="2.5"/><circle cx="9" cy="16.5" r="2.5"/>',
  painel: '<rect x="3.5" y="3.5" width="7" height="9" rx="2"/><rect x="13.5" y="3.5" width="7" height="5" rx="2"/><rect x="3.5" y="15.5" width="7" height="5" rx="2"/><rect x="13.5" y="11.5" width="7" height="9" rx="2"/>',
  clientes: '<rect x="3.5" y="7" width="17" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3.5 12.5h17M11 12.5v1.5h2v-1.5"/>',
  planos: '<path d="M8.5 6.5h11.5M8.5 12h11.5M8.5 17.5h7"/><circle class="s" cx="4.75" cy="6.5" r="1.25"/><circle class="s" cx="4.75" cy="12" r="1.25"/><circle class="s" cx="4.75" cy="17.5" r="1.25"/>',
  assinaturas: '<rect x="4.5" y="3.5" width="15" height="17" rx="2.5"/><path d="M8 8.5h8M8 12h5M8 16.5c1-1.2 1.8-1.2 2.4 0s1.4 1.2 2.4 0"/>',
  faturas: '<path d="M6 3.5h12a1 1 0 0 1 1 1v16l-2.3-1.5-2.4 1.5-2.3-1.5-2.3 1.5-2.4-1.5L5 20.5v-16a1 1 0 0 1 1-1z"/><path d="M8.5 8h7M8.5 11.5h7M8.5 15h4"/>',
  mensagens: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/>',
  whatsapp: '<path d="M12 3.75a8.25 8.25 0 1 1-4.1 15.4L4 20.25l1.1-3.85A8.25 8.25 0 0 1 12 3.75z"/><path d="M9.2 8.5c0 3.4 2.9 6.3 6.3 6.3l.9-1.6-2-1-.9.8a4 4 0 0 1-2.5-2.5l.8-.9-1-2z"/>',
  ajustes: '<path d="M4 7.5h8M18 7.5h2M4 16.5h2M12 16.5h8"/><circle cx="15" cy="7.5" r="2.5"/><circle cx="9" cy="16.5" r="2.5"/>',
  hoje: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle class="s" cx="12" cy="12" r="1.5"/>',
  mais: '<circle class="s" cx="5.5" cy="12" r="1.6"/><circle class="s" cx="12" cy="12" r="1.6"/><circle class="s" cx="18.5" cy="12" r="1.6"/>',
  ok: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  alerta: '<path d="M10.3 4.9a2 2 0 0 1 3.4 0l7 12.1a2 2 0 0 1-1.7 3H5a2 2 0 0 1-1.7-3z"/><path d="M12 9.5v4"/><circle class="s" cx="12" cy="16.6" r="1.1"/>',
  mais_: '<path d="M12 5v14M5 12h14"/>',
  busca: '<circle cx="10.75" cy="10.75" r="6.25"/><path d="m15.5 15.5 4.5 4.5"/>',
  envio: '<path d="M20.5 3.5 3.8 10.3a.6.6 0 0 0 0 1.1l6.4 2.4 2.4 6.4a.6.6 0 0 0 1.1 0z"/><path d="m10.2 13.8 4.3-4.3"/>',
  olho: '<path d="M2.75 12C4.8 8 8.1 5.75 12 5.75S19.2 8 21.25 12C19.2 16 15.9 18.25 12 18.25S4.8 16 2.75 12z"/><circle cx="12" cy="12" r="3"/>',
  voltar: '<path d="M19 12H5.5M11 6l-6 6 6 6"/>',
  seta: '<path d="M5 12h13.5M13 6l6 6-6 6"/>',
  vazio: '<path d="M3.5 13.5 6 5.8A2 2 0 0 1 7.9 4.5h8.2a2 2 0 0 1 1.9 1.3l2.5 7.7V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M3.5 13.5h4.5l1.5 2.5h5l1.5-2.5h4.5"/>',
  importar: '<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M4 14v4a2.5 2.5 0 0 0 2.5 2.5h11A2.5 2.5 0 0 0 20 18v-4"/>',
  pasta: '<path d="M3.5 7A2.5 2.5 0 0 1 6 4.5h3.3a1.5 1.5 0 0 1 1.2.6l1.4 1.9H18A2.5 2.5 0 0 1 20.5 9.5V17a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 17z"/>',
  baixar: '<path d="M12 3.5V15M7.5 10.5 12 15l4.5-4.5"/><path d="M4 14v4a2.5 2.5 0 0 0 2.5 2.5h11A2.5 2.5 0 0 0 20 18v-4"/>',
  lapis: '<path d="M15.2 4.8a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/><path d="m13.5 6.5 3 3"/>',
  lixo: '<path d="M4 6.5h16M9.5 6.5V4.5h5v2M6 6.5l.9 12.1a2 2 0 0 0 2 1.9h6.2a2 2 0 0 0 2-1.9L18 6.5M10 10.5v6M14 10.5v6"/>',
  desligar: '<path d="M12 3.5v8"/><path d="M7 6.3a7.5 7.5 0 1 0 10 0"/>',
  qr: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><path d="M14 14h2.5M20 14v2.5M14 17.5V20h3M20 20h0"/>',
  copiar: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V6a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5"/>',
  sol: '<circle cx="12" cy="12" r="3.75"/><path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1"/>',
  lua: '<path d="M19.5 14.6A7.5 7.5 0 0 1 9.4 4.5a7.75 7.75 0 1 0 10.1 10.1z"/>',
  pausa: '<rect x="6.5" y="5" width="3.5" height="14" rx="1.25"/><rect x="14" y="5" width="3.5" height="14" rx="1.25"/>',
  play: '<path d="M7.5 5.9a1 1 0 0 1 1.5-.9l9.7 6.1a1 1 0 0 1 0 1.8L9 19a1 1 0 0 1-1.5-.9z"/>',
  sair: '<path d="M10 4H6.5A2.5 2.5 0 0 0 4 6.5v11A2.5 2.5 0 0 0 6.5 20H10"/><path d="M15.5 8 19.5 12l-4 4M19.5 12H9.5"/>',
  moeda: '<circle cx="12" cy="12" r="8.5"/><path d="M14.6 9.3a2.6 2.6 0 0 0-2.6-1.6c-1.5 0-2.6.8-2.6 2 0 2.8 5.3 1.6 5.3 4.4 0 1.2-1.1 2.1-2.7 2.1a2.8 2.8 0 0 1-2.7-1.6M12 6v1.7M12 16.2V18"/>',
  alca: '<circle class="s" cx="9" cy="6" r="1.5"/><circle class="s" cx="15" cy="6" r="1.5"/><circle class="s" cx="9" cy="12" r="1.5"/><circle class="s" cx="15" cy="12" r="1.5"/><circle class="s" cx="9" cy="18" r="1.5"/><circle class="s" cx="15" cy="18" r="1.5"/>',
  calendario: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v3.5M16 3v3.5"/><circle class="s" cx="8.5" cy="14.5" r="1.1"/>',
  lista: '<path d="m4 7 1.6 1.6L8.5 5.6M4 15.5l1.6 1.6 2.9-3M11.5 7.2h8.5M11.5 15.7h8.5"/>',
  balao: '<path d="M12 4c4.7 0 8.5 3.3 8.5 7.4s-3.8 7.4-8.5 7.4c-.9 0-1.8-.1-2.6-.4L5 20.3l.9-3.6A7 7 0 0 1 3.5 11.4C3.5 7.3 7.3 4 12 4z"/>',
  pessoa: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.25a7.5 7.5 0 0 1 15 0"/>',
  pessoas: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.75 19.5a6.25 6.25 0 0 1 12.5 0M15.5 5.2a3.5 3.5 0 0 1 0 6.6M18 14a6.3 6.3 0 0 1 3.25 5.5"/>',
  cerquilha: '<path d="M10 4 8 20M16 4l-2 16M4.5 9h15.5M4 15h15.5"/>',
  cadeado: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><circle class="s" cx="12" cy="15.5" r="1.3"/>',
  documento: '<path d="M13.5 3.5H7A2.5 2.5 0 0 0 4.5 6v12A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5V9.5z"/><path d="M13.5 3.5V8a1.5 1.5 0 0 0 1.5 1.5h4.5"/>',
  setor: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="3.5"/>',
  fluxo: '<path d="M3.5 17 9 11.5l3.5 3.5 8-8"/><path d="M15.5 7h5v5"/>',
  saida: '<path d="M12 4v15M6.5 13.5 12 19l5.5-5.5"/>',
  escudo: '<path d="M12 3.5 19 6v5.6c0 4.3-2.9 7.6-7 8.9-4.1-1.3-7-4.6-7-8.9V6z"/><path d="m9 12 2.1 2.1L15 10.2"/>',
  aparelho: '<rect x="6.5" y="2.75" width="11" height="18.5" rx="2.5"/><path d="M10.5 18h3"/>',
  atividade: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  fornecedor: '<path d="M4 9.5 5.3 5.2a1 1 0 0 1 1-.7h11.4a1 1 0 0 1 1 .7L20 9.5M4 9.5h16v.7a2.7 2.7 0 0 1-5.3.6 2.7 2.7 0 0 1-5.4 0A2.7 2.7 0 0 1 4 10.2zM5.5 13v5a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-5"/>',
};
const IC_ATIVO = {
  inicio: '<path class="s" d="M11.4 3.5a1 1 0 0 1 1.2 0l7.9 6.1a1.3 1.3 0 0 1 .5 1V19a2 2 0 0 1-2 2h-4V15.5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1V21h-4a2 2 0 0 1-2-2v-8.4a1.3 1.3 0 0 1 .5-1z"/>',
  comercial: '<path class="s" d="M4.6 4.25h14.8a1 1 0 0 1 .8 1.6l-5.45 6.9V18a1 1 0 0 1-.47.85l-3.5 2.2A1 1 0 0 1 9.25 20.2v-7.45L3.8 5.85a1 1 0 0 1 .8-1.6z"/>',
  projetos: '<path class="s" d="M6 3.25h2.75v17.5H6A3.25 3.25 0 0 1 2.75 17.5v-11A3.25 3.25 0 0 1 6 3.25zM10.25 3.25h3.5v17.5h-3.5zM15.25 3.25H18a3.25 3.25 0 0 1 3.25 3.25v11A3.25 3.25 0 0 1 18 20.75h-2.75z"/>',
  financeiro: '<path d="M4 20h16"/><rect class="s" x="4.5" y="11.5" width="4.5" height="6" rx="1.25"/><rect class="s" x="9.75" y="7.5" width="4.5" height="10" rx="1.25"/><rect class="s" x="15" y="4" width="4.5" height="13.5" rx="1.25"/>',
  chat: '<path class="s" d="M6.5 3.25h11a3.25 3.25 0 0 1 3.25 3.25v8a3.25 3.25 0 0 1-3.25 3.25h-7.25l-4 3.05A1.25 1.25 0 0 1 4.25 19.8v-2.4A2 2 0 0 1 3.25 15.6V6.5A3.25 3.25 0 0 1 6.5 3.25z"/>',
  config: '<path d="M4 7.5h7M19 7.5h1M4 16.5h1M13 16.5h7"/><circle class="s" cx="15" cy="7.5" r="3.25"/><circle class="s" cx="9" cy="16.5" r="3.25"/>',
  mais: '<circle class="s" cx="5.5" cy="12" r="2"/><circle class="s" cx="12" cy="12" r="2"/><circle class="s" cx="18.5" cy="12" r="2"/>',
};
// Ícones de navegação "Bolha" (v3): traço 2, cantos bem redondos, par contorno/preenchido.
// B = forma-base (vira sólida no ativo, classe s), K = detalhes (no ativo viram "cortes" na cor --ic-corte).
const NAV_IC = {
  inicio: ['<path C d="M4 10.6c0-.6.3-1.2.8-1.6l5.9-4.6a2 2 0 0 1 2.6 0l5.9 4.6c.5.4.8 1 .8 1.6v6.9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"/>', '<path class="k" d="M10 16.25h4"/>'],
  projetos: ['<rect C x="3.5" y="3.5" width="17" height="17" rx="5.5"/>', '<path class="k b" d="M9 8v8"/><path class="k b" d="M15 8v4.5"/>'],
  financeiro: ['<rect C x="3.5" y="3.5" width="17" height="17" rx="5.5"/>', '<path class="k b" d="M8 16v-2.5"/><path class="k b" d="M12 16V8"/><path class="k b" d="M16 16v-5"/>'],
  chat: ['<path C d="M12 3.75c4.6 0 8.25 3.2 8.25 7.25S16.6 18.25 12 18.25c-1 0-2-.15-2.9-.45l-3.6 1.85a.6.6 0 0 1-.85-.68l.75-3A6.9 6.9 0 0 1 3.75 11c0-4.05 3.65-7.25 8.25-7.25z"/>', '<path class="k" d="M8.5 11h.01M12 11h.01M15.5 11h.01"/>'],
  grade: ['<rect C x="3.5" y="3.5" width="7" height="7" rx="2.75"/><rect C x="13.5" y="3.5" width="7" height="7" rx="2.75"/><rect C x="3.5" y="13.5" width="7" height="7" rx="2.75"/><rect C x="13.5" y="13.5" width="7" height="7" rx="3.5"/>', ''],
  comercial: ['<path C d="M5.2 4.5h13.6a1.5 1.5 0 0 1 1.15 2.46L14.5 13.5v4.9a1.5 1.5 0 0 1-.83 1.34l-2 1A1.5 1.5 0 0 1 9.5 19.4v-5.9L4.05 6.96A1.5 1.5 0 0 1 5.2 4.5z"/>', ''],
  config: ['<circle C cx="15" cy="7.5" r="2.75"/><circle C cx="9" cy="16.5" r="2.75"/>', '<path d="M4 7.5h7.25M19.75 7.5H20M4 16.5h1.25M12.75 16.5H20"/>'],
};
for (const [n, [b, k]] of Object.entries(NAV_IC)) { IC[n] = b.replaceAll(' C ', ' ') + k; IC_ATIVO[n] = b.replaceAll(' C ', ' class="s" ') + k; }
const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
/** Ícone de navegação: contorno e versão ativa sobrepostos (o CSS troca com um esmaecer curto). */
let TOQUE = { n: '', t: 0 };
const icNav = (n) => (IC_ATIVO[n] ? `<svg class="ic ic-nav ${TOQUE.n === n && Date.now() - TOQUE.t < 350 ? 'toca' : ''}" data-n="${n}" viewBox="0 0 24 24" aria-hidden="true"><g class="ic-o">${IC[n]}</g><g class="ic-a">${IC_ATIVO[n]}</g></svg>` : ic(n));

/** Status: forma + texto (nunca só cor). */
const ROTULO = {
  pendente: 'Em aberto', vencida: 'Vencida', paga: 'Paga', cancelada: 'Cancelada', ativa: 'Ativo', pausada: 'Pausado', enviada: 'Enviada', erro: 'Erro', ok: 'OK',
  conectado: 'Conectado', desconectado: 'Desconectado', aguardando_qr: 'Aguardando QR', conectando: 'Conectando', indisponivel: 'Indisponível',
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

/** Prefixo onde o app está publicado ("" localmente, "/app" na Vercel). */
const BASE = location.pathname.startsWith('/app') ? '/app' : '';
/** Chamada à API com a sessão (cookie httpOnly). 401 → tela de acesso. */
async function api(path, opts = {}) {
  const r = await fetch(BASE + '/api' + path, { ...opts, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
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
  : `<img class="logo-pos" src="brand/piata-horizontal.svg" alt="${esc(m.nome || 'Estúdio Piatã')}"><img class="logo-neg" src="brand/piata-horizontal-negativo.svg" alt="${esc(m.nome || 'Estúdio Piatã')}">`);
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
  fetch(BASE + '/api/marca').then((r) => r.json()).then(aplicarMarca).catch(() => {});
  const est = estado?.configurado !== undefined ? estado : await fetch(BASE + '/api/auth/estado').then((r) => r.json()).catch(() => ({ configurado: true }));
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
    return `<a href="#${subs[0][0]}" data-area="${a.id}" class="area ${a.id === atual ? 'on' : ''} ${areasBarra().includes(a) ? '' : 'extra'}" ${a.id === atual ? 'aria-current="true"' : ''}>${icNav(a.ic)}<span>${esc(a.nome)}</span>${contArea(a)}</a>${sub}`;
  }).join('') + `<button id="mais" type="button" class="${atual && !areasBarra().some((a) => a.id === atual) ? 'on' : ''}" aria-expanded="false" aria-controls="folha-mais" onclick="alternarMais()">${icNav('grade')}<span>Mais</span></button>`;
  numerosMudaram($('#nav'), 'a.area .cont', (el) => 'nav-' + el.parentElement.dataset.area);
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
    f.hidden = false; f.scrollTop = 0; f.scrollLeft = 0; f.classList.add('fora'); pintarBotaoTema(); document.body.classList.add('folha-aberta'); arrastarFolha(f);
    const veu = document.createElement('div'); veu.className = 'folha-veu'; veu.onclick = () => alternarMais(false); f.before(veu);
    requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('fora')));
    $$('a', f).forEach((a) => { a.onclick = () => alternarMais(false); });
    $('a, button', f)?.focus({ preventScroll: true });
  } else {
    $('.folha-veu')?.remove(); document.body.classList.remove('folha-aberta');
    f.style.transform = ''; f.classList.remove('arrastando'); f.classList.add('fora');
    const fim = () => { f.hidden = true; f.classList.remove('fora'); };
    if (semMovimento()) fim(); else setTimeout(fim, 320);
  }
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#folha-mais').hidden) alternarMais(false); });
/** Folha presa: só desce. Arrastar para baixo a partir do topo (rolagem em 0) fecha. */
function arrastarFolha(f) {
  if (f._arr) return; f._arr = true;
  let y0 = null, dy = 0;
  f.addEventListener('touchstart', (e) => { y0 = f.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  f.addEventListener('touchmove', (e) => {
    if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0);
    if (dy > 0) { e.preventDefault(); f.classList.add('arrastando'); f.style.transform = `translateY(${dy}px)`; }
  }, { passive: false });
  f.addEventListener('touchend', () => {
    if (y0 == null) return; y0 = null; f.classList.remove('arrastando');
    if (dy > 90) alternarMais(false); else f.style.transform = '';
  });
}
/** Troca o conteúdo do main mantendo vivos o topo e a sub-navegação da mesma área (não piscam, não perdem a rolagem). */
function trocarMain(m, html) {
  const velhoSub = m.querySelector(':scope > .subnav'); const velhoTopo = m.querySelector(':scope > .topo');
  const tpl = document.createElement('template'); tpl.innerHTML = html; const frag = tpl.content;
  const novoSub = [...frag.children].find((e) => e.matches('.subnav')); const novoTopo = [...frag.children].find((e) => e.matches('.topo'));
  const manterSub = velhoSub && novoSub && velhoSub.getAttribute('aria-label') === novoSub.getAttribute('aria-label') && velhoSub.querySelectorAll('a').length === novoSub.querySelectorAll('a').length;
  const manterTopo = velhoTopo && novoTopo;
  if (!manterSub && !manterTopo) { m.replaceChildren(frag); return; }
  // não tira do DOM o que fica (tirar zera a rolagem horizontal das abas)
  [...m.children].forEach((el) => { if (!((manterTopo && el === velhoTopo) || (manterSub && el === velhoSub))) el.remove(); });
  if (manterTopo) novoTopo.remove(); else if (novoTopo) m.prepend(novoTopo);
  if (manterSub) {
    const nov = [...novoSub.querySelectorAll('a')];
    velhoSub.querySelectorAll('a').forEach((a, i) => { a.className = nov[i].className; if (nov[i].hasAttribute('aria-current')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    novoSub.remove();
  } else if (novoSub) (manterTopo ? velhoTopo : m.firstElementChild)?.after(novoSub);
  m.append(frag);
}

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
  [...m.children].filter((el) => !el.matches('.topo, .subnav')).forEach((el, i) => el.style.setProperty('--i', i));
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
  const on = [...grupo.querySelectorAll(':scope > .on, :scope > a[aria-current]')].find((e) => e.offsetWidth); // no celular, área "extra" ativa → o "Mais" visível
  let ind = grupo.querySelector(':scope > .til-ind');
  if (!on || !on.offsetWidth) { ind?.remove(); return; }
  if (eixo === 'x' && grupo.scrollWidth > grupo.clientWidth) { const alvoX = Math.max(0, on.offsetLeft - (grupo.clientWidth - on.offsetWidth) / 2); if (Math.abs(grupo.scrollLeft - alvoX) > 2) grupo.scrollTo({ left: alvoX, behavior: semMovimento() ? 'auto' : 'smooth' }); }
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
  const t = setTimeout(() => { if (seq !== renderSeq) return; const sub = subnavHtml(v); trocarMain(m, (CHEIAS.has(v) ? '' : topoMobile() + sub) + ESQ); tilTudo(); }, 150);
  const y = mesma === true ? scrollY : 0;
  try {
    const html = await views[v](...params); clearTimeout(t);
    if (seq !== renderSeq) return; // outra navegação começou
    trocarMain(m, (CHEIAS.has(v) ? '' : topoMobile() + subnavHtml(v)) + html); rotularTabelas(); aplicarMarca({}); pintarBotaoTema(); tilTudo();
    views[v + 'Apos']?.(...params); numerosMudaram(m, '.hoje-fin .fig-l b', (el, i) => 'fig-' + v + i);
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
/** Micro-animação do ícone ao tocar (CSS decide por data-n; respeita prefers-reduced-motion). */
document.addEventListener('pointerdown', (e) => {
  const svg = e.target.closest?.('#nav a, #mais')?.querySelector('.ic-nav'); if (!svg) return;
  TOQUE = { n: svg.dataset.n, t: Date.now() };
  svg.classList.remove('toca'); void svg.getBoundingClientRect(); svg.classList.add('toca');
});
document.addEventListener('animationend', (e) => { if (e.target.closest?.('.ic-nav.toca') && e.target.matches('.ic-nav')) e.target.classList.remove('toca'); }, true);
/** Compatibilidade com a tela "Cobrar hoje" da carteira, que atualiza o contador direto. */
Object.defineProperty(window, 'contHoje', { set(n) { CONT.hoje = n; montarNav(); } });

// ---------------- Tempo real (Server-Sent Events) ----------------
let FONTE = null;
const OUVINTES = { mensagem: [], lida: [], presenca: [] };
let ONLINE = new Set();
let SISTEMA = { serverless: false };
let tPoll = null, ultimoVisto = 0;
/** Sem processo persistente (Vercel), o tempo real vira consulta periódica de mensagens novas. */
async function consultarNovas() {
  if (!EU) return;
  try {
    const r = await api('/chat/novas?desde=' + ultimoVisto, { silencioso: true });
    if (ultimoVisto) for (const d of r.itens) despacharMensagem(d);
    ultimoVisto = r.ultimo;
    if (r.itens.length || !ultimoVisto) atualizarNaoLidas();
  } catch {}
  tPoll = setTimeout(consultarNovas, document.hidden ? 30000 : 8000);
}
function despacharMensagem(d) {
  let tratado = false;
  OUVINTES.mensagem.forEach((f) => { if (f(d)) tratado = true; });
  if (!tratado && d.msg.usuario_id !== EU.id) {
    const mencao = String(d.msg.mencoes || '').includes(`,${EU.id},`);
    toast(`${mencao ? 'Você foi mencionado por' : 'Nova mensagem de'} ${primeiroNome(d.msg.autor)}`);
  }
  atualizarNaoLidas();
}
function abrirTempoReal() {
  if (FONTE || tPoll || !EU) return;
  if (SISTEMA.serverless) { ultimoVisto = 0; consultarNovas(); return; }
  FONTE = new EventSource(BASE + '/api/chat/stream');
  FONTE.addEventListener('pronto', (e) => { ONLINE = new Set(JSON.parse(e.data).online); atualizarNaoLidas(); });
  FONTE.addEventListener('presenca', (e) => { ONLINE = new Set(JSON.parse(e.data).online); OUVINTES.presenca.forEach((f) => f()); });
  FONTE.addEventListener('mensagem', (e) => despacharMensagem(JSON.parse(e.data)));
  FONTE.addEventListener('lida', () => atualizarNaoLidas());
  FONTE.onerror = () => { if (FONTE?.readyState === 2) { FONTE = null; setTimeout(abrirTempoReal, 5000); } };
}
function fecharTempoReal() { FONTE?.close(); FONTE = null; clearTimeout(tPoll); tPoll = null; }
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
  SISTEMA = await api('/sistema', { silencioso: true }).catch(() => SISTEMA);
  EQUIPE = await api('/equipe').catch(() => []);
  render();
  abrirTempoReal();
}
async function boot() {
  pintarBotaoTema();
  const s = await fetch(BASE + '/api/auth/sessao').then((r) => r.json()).catch(() => ({}));
  if (s.usuario) { EU = s.usuario; entrou(); } else mostrarAcesso(s);
}
document.addEventListener('DOMContentLoaded', boot);
