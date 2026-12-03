/* Chat da equipe: canais por setor, canais criados pelo admin e mensagens diretas. Tempo real via SSE (app.js). */
const CHAT = { atual: null, canais: [], msgs: [], mais: false, carregando: false, ultimaLida: 0 };
const nomeCanal = (c) => (c.tipo === 'dm' ? c.nome : '#' + c.nome);
const icCanal = (c) => (c.tipo === 'dm' ? avatar(c.outro || { id: 0, nome: c.nome }, 'p') : `<span class="cerq" aria-hidden="true">${ic('cerquilha')}</span>`);

Object.assign(views, {
  async chat(id) {
    CHAT.canais = await api('/chat/canais');
    const estreito = matchMedia('(max-width:760px)').matches;
    if (!id && !estreito && CHAT.canais.length) id = String((CHAT.canais.find((c) => c.nome === 'geral') || CHAT.canais[0]).id);
    CHAT.atual = id ? Number(id) : null;
    let conv = '';
    if (CHAT.atual) {
      const r = await api(`/chat/canais/${CHAT.atual}/mensagens?limite=40`);
      CHAT.msgs = r.mensagens; CHAT.mais = r.mais; CHAT.ultimaLida = r.ultima_lida; CHAT.membros = r.membros;
      conv = conversaHtml();
    }
    return `<div class="chat ${CHAT.atual ? 'com-conversa' : ''}">${listaCanaisHtml()}${conv || `<section class="conversa vazia"><p class="muted">Escolha um canal ou pessoa.</p></section>`}</div>`;
  },
  chatApos() {
    const box = $('#msgs'); if (!box) return;
    const nova = $('.divisor-novas', box);
    if (nova) nova.scrollIntoView({ block: 'center' }); else box.scrollTop = box.scrollHeight;
    box.addEventListener('scroll', () => { if (box.scrollTop < 60) carregarAntigas(); }, { passive: true });
    const ta = $('#composer'); ta.addEventListener('keydown', teclaComposer); ta.addEventListener('input', () => { autoAltura(ta); sugerirMencao(ta); });
    if (!matchMedia('(max-width:760px)').matches) ta.focus();
    marcarLidaAtual();
  },
});

function listaCanaisHtml() {
  const grupos = CHAT.canais.filter((c) => c.tipo !== 'dm'); const dms = CHAT.canais.filter((c) => c.tipo === 'dm');
  const item = (c) => `<a href="#chat/${c.id}" class="canal ${c.id === CHAT.atual ? 'on' : ''} ${c.nao_lidas ? 'nl' : ''}" ${c.id === CHAT.atual ? 'aria-current="page"' : ''}>
    ${icCanal(c)}<span class="c-nome"><b>${esc(nomeCanal(c))}</b>${c.ultima ? `<span class="sub">${c.tipo !== 'dm' ? esc(primeiroNome(c.ultima.autor)) + ': ' : ''}${esc(c.ultima.texto.slice(0, 60))}</span>` : `<span class="sub">${esc(c.descricao || (c.tipo === 'setor' ? 'Setor ' + (c.setor_nome || '') : 'Sem mensagens'))}</span>`}</span>
    ${c.tipo === 'dm' && c.outro && ONLINE.has(c.outro.id) ? '<span class="online" title="Online"><span class="sr">online</span></span>' : ''}
    ${c.mencoes ? `<span class="cont men" aria-label="${c.mencoes} menção(ões)">@</span>` : ''}${c.nao_lidas ? `<span class="cont" aria-label="${c.nao_lidas} não lidas">${c.nao_lidas}</span>` : ''}</a>`;
  return `<aside class="canais" aria-label="Conversas">
    <div class="canais-cab"><h1>Chat</h1><span class="sp"></span>${EU.papel === 'admin' ? `<button class="sm ico" type="button" aria-label="Novo canal" title="Novo canal" onclick="novoCanal()">${ic('cerquilha')}</button>` : ''}<button class="sm" type="button" onclick="novaDm()">${ic('mais_')}Conversa</button></div>
    <h2 class="rot">Canais</h2>${grupos.map(item).join('') || '<p class="muted">Nenhum canal.</p>'}
    <h2 class="rot">Mensagens diretas</h2>${dms.map(item).join('') || '<p class="muted pad">Comece uma conversa com alguém da equipe.</p>'}
  </aside>`;
}
function conversaHtml() {
  const c = CHAT.canais.find((x) => x.id === CHAT.atual) || { nome: 'Conversa', tipo: 'grupo' };
  const sub = c.tipo === 'dm' ? esc(c.outro?.cargo || '') + (c.outro && ONLINE.has(c.outro.id) ? ' · online' : '') : `${CHAT.membros} pessoa(s)${c.tipo === 'setor' ? ' · setor ' + esc(c.setor_nome || '') : ''}`;
  return `<section class="conversa" aria-label="${esc(nomeCanal(c))}">
    <header class="conv-cab"><a class="btn ghost ico so-m" href="#chat" aria-label="Voltar para conversas">${ic('voltar')}</a>${icCanal(c)}<div><h2>${esc(nomeCanal(c))}</h2><p class="sub">${sub}</p></div></header>
    <div class="msgs" id="msgs" role="log" aria-live="polite" aria-relevant="additions">${CHAT.mais ? '<p class="carregar muted">Role para cima para ver anteriores</p>' : '<p class="inicio-conv muted">Início da conversa</p>'}${msgsHtml(CHAT.msgs)}</div>
    <form class="composer" onsubmit="enviarMsg(event)"><div id="sugestoes" class="sugestoes" role="listbox" hidden></div>
      <textarea id="composer" rows="1" maxlength="4000" placeholder="Mensagem para ${esc(nomeCanal(c))} — use @nome para mencionar" aria-label="Escrever mensagem"></textarea>
      <button class="pri ico" aria-label="Enviar">${ic('envio')}</button></form>
  </section>`;
}
function textoMsg(t) {
  const meus = new Set(['todos', 'canal', apelidoJs(EU.nome)]);
  return linkificar(t).replace(/(^|[^\w@&])@([\p{L}\d_]{2,30})/gu, (m, a, n) => `${a}<span class="mencao ${meus.has(apelidoJs(n)) ? 'eu' : ''}">@${n}</span>`).replace(/\n/g, '<br>');
}
const apelidoJs = (n) => String(n).trim().split(/\s+/)[0].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
function msgsHtml(l, anterior = null) {
  let out = ''; let ant = anterior;
  for (const m of l) {
    const dia = m.criado_em.slice(0, 10);
    if (!ant || ant.criado_em.slice(0, 10) !== dia) out += `<div class="divisor"><span>${dia === hoje() ? 'Hoje' : dia === somarDias(hoje(), -1) ? 'Ontem' : dt(dia)}</span></div>`;
    if (CHAT.ultimaLida && ant && ant.id <= CHAT.ultimaLida && m.id > CHAT.ultimaLida && m.usuario_id !== EU.id) out += '<div class="divisor divisor-novas"><span>Novas</span></div>';
    const junta = ant && ant.usuario_id === m.usuario_id && ant.criado_em.slice(0, 10) === dia && (new Date(m.criado_em.replace(' ', 'T')) - new Date(ant.criado_em.replace(' ', 'T'))) < 5 * 60e3;
    const men = String(m.mencoes || '').includes(`,${EU.id},`);
    out += `<div class="msg ${junta ? 'junta' : ''} ${m.usuario_id === EU.id ? 'minha' : ''} ${men ? 'men' : ''}" data-id="${m.id}">
      ${junta ? '<span class="av-esp"></span>' : avatar({ id: m.usuario_id, nome: m.autor || '?' })}
      <div class="m-corpo">${junta ? '' : `<div class="m-cab"><b>${esc(m.autor || 'Removido')}</b><time class="num" datetime="${esc(m.criado_em)}">${m.criado_em.slice(11, 16)}</time></div>`}<p>${textoMsg(m.texto)}</p></div></div>`;
    ant = m;
  }
  return out;
}
async function carregarAntigas() {
  if (!CHAT.mais || CHAT.carregando || !CHAT.msgs.length) return;
  CHAT.carregando = true;
  try {
    const box = $('#msgs'); const alt = box.scrollHeight;
    const r = await api(`/chat/canais/${CHAT.atual}/mensagens?limite=40&antes=${CHAT.msgs[0].id}`);
    CHAT.msgs = [...r.mensagens, ...CHAT.msgs]; CHAT.mais = r.mais;
    box.innerHTML = (CHAT.mais ? '<p class="carregar muted">Role para cima para ver anteriores</p>' : '<p class="inicio-conv muted">Início da conversa</p>') + msgsHtml(CHAT.msgs);
    box.scrollTop = box.scrollHeight - alt; // mantém a posição de leitura
  } finally { CHAT.carregando = false; }
}
async function enviarMsg(e) {
  e?.preventDefault();
  const ta = $('#composer'); const t = ta.value.trim(); if (!t) return;
  ta.value = ''; autoAltura(ta); fecharSugestoes();
  try { const m = await api(`/chat/canais/${CHAT.atual}/mensagens`, { method: 'POST', body: { texto: t } }); anexarMsg(m); }
  catch { ta.value = t; }
}
function anexarMsg(m) {
  if (CHAT.msgs.some((x) => x.id === m.id)) return;
  const box = $('#msgs'); if (!box) return;
  const perto = box.scrollHeight - box.scrollTop - box.clientHeight < 120 || m.usuario_id === EU.id;
  const ant = CHAT.msgs.at(-1); CHAT.msgs.push(m);
  box.insertAdjacentHTML('beforeend', msgsHtml([m], ant));
  const el = box.lastElementChild; if (!semMovimento()) el.classList.add('chega');
  if (perto) box.scrollTo({ top: box.scrollHeight, behavior: semMovimento() ? 'auto' : 'smooth' });
}
function marcarLidaAtual() {
  if (!CHAT.atual || document.visibilityState !== 'visible') return;
  const ult = CHAT.msgs.at(-1); if (!ult) return;
  api(`/chat/canais/${CHAT.atual}/lida`, { method: 'POST', body: { ate: ult.id }, silencioso: true }).catch(() => {});
  const c = CHAT.canais.find((x) => x.id === CHAT.atual); if (c) { c.nao_lidas = 0; c.mencoes = 0; }
}
document.addEventListener('visibilitychange', () => { if (document.body.dataset.tela === 'chat') marcarLidaAtual(); });
// tempo real: mensagem nova
OUVINTES.mensagem.push((d) => {
  const naTela = document.body.dataset.tela === 'chat' && $('.chat');
  if (!naTela) return false;
  if (d.canal_id === CHAT.atual && $('#msgs')) { anexarMsg(d.msg); marcarLidaAtual(); }
  else {
    const c = CHAT.canais.find((x) => x.id === d.canal_id);
    if (c) { c.nao_lidas++; if (String(d.msg.mencoes || '').includes(`,${EU.id},`)) c.mencoes++; }
  }
  const c = CHAT.canais.find((x) => x.id === d.canal_id);
  if (c) { c.ultima = { id: d.msg.id, texto: d.msg.texto, autor: d.msg.autor, criado_em: d.msg.criado_em }; }
  else { api('/chat/canais', { silencioso: true }).then((l) => { CHAT.canais = l; redesenharLista(); }).catch(() => {}); }
  redesenharLista();
  return true;
});
OUVINTES.presenca.push(() => { if (document.body.dataset.tela === 'chat' && $('.chat')) redesenharLista(); });
function redesenharLista() { const a = $('.chat .canais'); if (a) a.outerHTML = listaCanaisHtml(); }

function autoAltura(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 160) + 'px'; }
function teclaComposer(e) {
  const sug = $('#sugestoes');
  if (!sug.hidden) {
    const itens = $$('button', sug); const i = itens.indexOf($('button[aria-selected="true"]', sug));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = (i + (e.key === 'ArrowDown' ? 1 : -1) + itens.length) % itens.length; itens.forEach((b, k) => b.setAttribute('aria-selected', k === n)); return; }
    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); (itens[i] || itens[0]).click(); return; }
    if (e.key === 'Escape') { fecharSugestoes(); return; }
  }
  if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); enviarMsg(); }
}
function sugerirMencao(ta) {
  const antes = ta.value.slice(0, ta.selectionStart); const m = antes.match(/(^|\s)@([\p{L}\d_]*)$/u);
  const sug = $('#sugestoes');
  if (!m) return fecharSugestoes();
  const q = apelidoJs(m[2] || '');
  const l = [...EQUIPE.filter((u) => u.id !== EU.id).map((u) => ({ ap: apelidoJs(u.nome), nome: u.nome, u })), { ap: 'todos', nome: 'Todos do canal' }].filter((x) => x.ap.startsWith(q)).slice(0, 6);
  if (!l.length) return fecharSugestoes();
  sug.innerHTML = l.map((x, i) => `<button type="button" role="option" aria-selected="${i === 0}" data-ap="${x.ap}">${x.u ? avatar(x.u, 'p') : ic('pessoas')}<b>@${x.ap}</b><span class="muted">${esc(x.nome)}</span></button>`).join('');
  sug.hidden = false;
  sug.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const ini = antes.length - m[2].length - 1;
    ta.value = ta.value.slice(0, ini) + '@' + b.dataset.ap + ' ' + ta.value.slice(ta.selectionStart); ta.focus(); const p = ini + b.dataset.ap.length + 2; ta.setSelectionRange(p, p); fecharSugestoes(); };
}
function fecharSugestoes() { const s = $('#sugestoes'); if (s) s.hidden = true; }
function novaDm() {
  form('Nova conversa', [{ n: 'usuario_id', l: 'Com quem?', t: 'select', lg: 1, op: EQUIPE.filter((u) => u.id !== EU.id).map((u) => [u.id, `${u.nome}${u.cargo ? ' — ' + u.cargo : ''}`]) }],
    async (d) => { const r = await api('/chat/dm', { method: 'POST', body: { usuario_id: Number(d.usuario_id) } }); location.hash = 'chat/' + r.id; }, { ok: 'Abrir conversa', recarregar: false });
}
function novoCanal() {
  form('Novo canal', [{ n: 'nome', l: 'Nome', req: 1, lg: 1, ph: 'Ex.: campanha-verao' }, { n: 'descricao', l: 'Descrição', lg: 1 },
    { n: 'todos', l: 'Quem participa', t: 'select', v: '0', lg: 1, op: [['0', 'Só as pessoas escolhidas'], ['1', 'Toda a equipe']] },
    { n: 'membros', l: 'Pessoas', t: 'checks', lg: 1, op: EQUIPE.filter((u) => u.id !== EU.id).map((u) => [u.id, u.nome]) }],
    async (d) => { const r = await api('/chat/canais', { method: 'POST', body: { ...d, todos: d.todos === '1', membros: d.membros.map(Number) } }); location.hash = 'chat/' + r.id; }, { ok: 'Criar canal', recarregar: false });
}
