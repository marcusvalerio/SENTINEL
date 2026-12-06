/* Projetos, quadro kanban e minhas tarefas. */
const ST_PROJ = { planejamento: 'Planejamento', andamento: 'Em andamento', pausado: 'Pausado', concluido: 'Concluído' };
const tagProj = (s) => `<span class="tag p-${s}">${ST_PROJ[s] || s}</span>`;
/** Etiqueta com matiz estável pelo texto (rampas do tema). */
const matiz = (t) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 5;
const etiquetasHtml = (s) => String(s || '').split(',').filter(Boolean).map((t) => `<span class="etq" data-h="${matiz(t)}">${esc(t)}</span>`).join('');
const pessoa = (id) => EQUIPE.find((u) => u.id === id);
const opcoesEquipe = () => EQUIPE.map((u) => [u.id, u.nome]);

Object.assign(views, {
  async projetos() {
    const st = views._pst || 'abertos';
    const l = await api('/projetos' + (st === 'abertos' ? '' : '?status=' + st));
    views._projs = l;
    return cab('Projetos', `${l.length} projeto(s)`, `<button class="pri" onclick="editProjeto()">${ic('mais_')}Novo projeto</button>`) +
      `<div class="bar">${seg([['abertos', 'Abertos'], ['concluido', 'Concluídos'], ['todos', 'Todos']], st, 'filtroProj', 'Situação dos projetos')}</div>
      <div class="projs">${l.map((p) => {
        const pct = p.cartoes ? p.entregues / p.cartoes : 0;
        return `<a class="proj" href="#quadro/${p.id}">
          <div class="proj-l"><b>${esc(p.nome)}</b><span class="sub">${esc(p.cliente_nome || 'Interno')}${p.setor_nome ? ' · ' + esc(p.setor_nome) : ''}</span></div>
          <div class="proj-m">${tagProj(p.status)}${p.atrasados ? `<span class="tag vencida">${p.atrasados} atrasado(s)</span>` : ''}</div>
          <div class="proj-prog"><span class="num">${p.entregues}/${p.cartoes}</span><span class="medida" role="img" aria-label="${Math.round(pct * 100)}% entregue"><i style="transform:scaleX(${pct.toFixed(3)})"></i></span></div>
          <div class="proj-r"><span class="num ${classePrazo(p.prazo, p.status === 'concluido')}">${p.prazo ? ic('calendario') + dt(p.prazo) : '<span class="muted">sem prazo</span>'}</span>${p.responsavel_id ? avatar({ id: p.responsavel_id, nome: p.responsavel_nome }) : ''}</div>
        </a>`; }).join('') || `<div class="vazio-bloco">${ic('projetos')}<p>Nenhum projeto aqui. Crie o primeiro e o quadro já vem com as colunas Briefing → Entregue.</p></div>`}</div>`;
  },

  async quadro(pid) {
    if (!Number(pid)) { history.replaceState(null, '', '#projetos'); return views.projetos(); }
    const q = await api(`/projetos/${pid}/quadro`);
    views._quadro = q;
    return `<div class="bar quadro-topo"><a class="btn ghost" href="#projetos">${ic('voltar')}Projetos</a></div>` +
      cab(q.nome, `${esc(q.cliente_nome || 'Interno')}${q.prazo ? ` · prazo <span class="num">${dt(q.prazo)}</span>` : ''}${q.responsavel_nome ? ' · ' + esc(q.responsavel_nome) : ''} · ${tagProj(q.status)}`,
        `<button onclick="editProjeto(views._quadro)">${ic('lapis')}Projeto</button><button onclick="novaColuna(${q.id})">${ic('mais_')}Coluna</button><button class="pri" onclick="novoCartao(${q.id})">${ic('mais_')}Cartão</button>`) + abasProjeto(q.id, 'quadro') +
      `<div class="quadro" data-kanban id="kb" aria-describedby="kb-dica"><p id="kb-dica" class="dica">Arraste pela alça <span aria-hidden="true">⠿</span> ou use “Mover para…” em cada cartão.</p><div class="quadro-rolagem">${q.colunas.map((c) => colunaHtml(c, q)).join('')}</div></div>`;
  },
  quadroApos() {
    ativarKanban($('#kb'), {
      aoSoltar: async (id, col, pos) => { const r = await api(`/cartoes/${id}/mover`, { method: 'POST', body: { coluna_id: Number(col), posicao: pos } }); toast(`Movido para ${r.coluna}`); },
    });
  },

  async tarefas() {
    const l = await api('/minhas-tarefas');
    const h = hoje();
    const grupos = [['Atrasadas', l.filter((t) => t.prazo && t.prazo < h)], ['Hoje e amanhã', l.filter((t) => t.prazo && t.prazo >= h && t.prazo <= somarDias(h, 1))],
      ['Próximas', l.filter((t) => t.prazo && t.prazo > somarDias(h, 1))], ['Sem prazo', l.filter((t) => !t.prazo)]].filter(([, x]) => x.length);
    return cab('Minhas tarefas', `${l.length} cartão(ões) com você`) +
      (grupos.map(([t, x]) => secao(t, `<span class="muted">${x.length}</span>`) + `<ul class="tarefas">${x.map(tarefaHtml).join('')}</ul>`).join('') ||
        `<div class="feito"><h2>Nada com você agora.</h2><p>Quando alguém te colocar como responsável num cartão, ele aparece aqui.</p><a class="btn" href="#projetos">Ver projetos</a></div>`);
  },
});

function tarefaHtml(t) {
  const chk = t.chk_total ? `<span class="mini">${ic('lista')}${t.chk_feitos}/${t.chk_total}</span>` : '';
  return `<li><button type="button" class="tarefa" onclick="abrirCartao(${t.id})">
    <span class="t-tit"><b>${esc(t.titulo)}</b><span class="sub">${esc(t.projeto_nome)}${t.cliente_nome ? ' · ' + esc(t.cliente_nome) : ''}</span></span>
    <span class="t-meta"><span class="coluna-n">${esc(t.coluna_nome)}</span>${chk}${t.prazo ? `<span class="prazo ${classePrazo(t.prazo)}">${ic('calendario')}${prazoRel(t.prazo)}</span>` : ''}</span></button></li>`;
}

function cartaoHtml(k, q) {
  const col = q.colunas.find((c) => c.id === k.coluna_id);
  const feito = col?.concluida;
  return `<article class="cartao ${feito ? 'feito' : ''}" data-id="${k.id}" tabindex="-1">
    <button type="button" class="alca" aria-label="Arrastar ${esc(k.titulo)}" title="Arrastar">${ic('alca')}</button>
    <button type="button" class="c-abrir" onclick="abrirCartao(${k.id})">
      ${k.etiquetas ? `<span class="etqs">${etiquetasHtml(k.etiquetas)}</span>` : ''}
      <span class="c-tit">${esc(k.titulo)}</span>
      <span class="c-meta">${k.prazo ? `<span class="prazo ${classePrazo(k.prazo, feito)}">${ic('calendario')}${prazoRel(k.prazo)}</span>` : ''}
        ${k.chk_total ? `<span class="mini ${k.chk_feitos === k.chk_total ? 'ok' : ''}">${ic('lista')}${k.chk_feitos}/${k.chk_total}</span>` : ''}
        ${k.comentarios ? `<span class="mini">${ic('balao')}${k.comentarios}</span>` : ''}
        <span class="avs">${k.responsaveis.map((u) => avatar(u, 'p')).join('')}</span></span>
    </button>
    <button type="button" class="mover" aria-haspopup="menu" aria-expanded="false" aria-label="Mover ${esc(k.titulo)} para…" title="Mover para…" onclick="menuMover(this, ${k.id})">${ic('seta')}</button>
  </article>`;
}
function colunaHtml(c, q) {
  return `<section class="col ${c.concluida ? 'final' : ''}" aria-label="${esc(c.nome)}">
    <header class="col-cab"><h2>${esc(c.nome)}</h2><span class="col-n num">${c.cartoes.length}</span><span class="sp"></span>${btnMenu('menuColuna', c.id, 'Ações da coluna ' + esc(c.nome))}</header>
    <div class="lista" data-col="${c.id}">${c.cartoes.map((k) => cartaoHtml(k, q)).join('')}<button type="button" class="add-cartao" onclick="novoCartao(${q.id}, ${c.id})">${ic('mais_')}Adicionar cartão</button></div>
  </section>`;
}
function filtroProj(v) { views._pst = v; render(true); }

function menuMover(btn, id) {
  const q = views._quadro; const atual = $(`.cartao[data-id="${id}"]`)?.closest('.lista')?.dataset.col;
  abrirMenu(btn, [{ titulo: 'Mover para' }, ...q.colunas.map((c) => ({ t: c.nome, ic: String(c.id) === atual ? 'ok' : 'seta', atual: String(c.id) === atual,
    fn: async () => { if (String(c.id) === atual) return; await api(`/cartoes/${id}/mover`, { method: 'POST', body: { coluna_id: c.id } }); moverNoDom($('#kb'), id, c.id); toast(`Movido para ${c.nome}`); } }))]);
}
function menuColuna(btn, cid) {
  const c = views._quadro.colunas.find((x) => x.id === cid);
  abrirMenu(btn, [
    { t: 'Renomear', ic: 'lapis', fn: async () => { const n = await pedir('Renomear coluna', 'Nome', { valor: c.nome }); if (n) { await api('/colunas/' + cid, { method: 'PUT', body: { nome: n } }); render(true); } } },
    { t: c.concluida ? 'Não é coluna de entrega' : 'Marcar como entrega', ic: 'ok', fn: async () => { await api('/colunas/' + cid, { method: 'PUT', body: { concluida: !c.concluida } }); render(true); } },
    '-', { t: 'Excluir coluna', ic: 'lixo', perigo: true, fn: async () => { if (await confirmar(`Excluir a coluna "${c.nome}"? Ela precisa estar vazia.`, { titulo: 'Excluir coluna', ok: 'Excluir', perigo: true })) { await api('/colunas/' + cid, { method: 'DELETE' }); render(true); } } },
  ]);
}
async function novaColuna(pid) { const n = await pedir('Nova coluna', 'Nome', { ok: 'Criar' }); if (n) { await api(`/projetos/${pid}/colunas`, { method: 'POST', body: { nome: n } }); render(true); } }

async function editProjeto(p = {}) {
  const [cs, setores] = await Promise.all([api('/clientes-nomes'), api('/setores')]);
  form(p.id ? 'Editar projeto' : 'Novo projeto', [
    { n: 'nome', l: 'Nome do projeto', v: p.nome, req: 1, lg: 1, ph: 'Ex.: Rebranding Café Aurora' },
    { n: 'cliente_id', l: 'Cliente', t: 'select', v: p.cliente_id ?? '', op: [['', 'Interno (sem cliente)'], ...cs.map((c) => [c.id, c.nome])] },
    { n: 'setor_id', l: 'Setor', t: 'select', v: p.setor_id ?? '', op: [['', '—'], ...setores.map((s) => [s.id, s.nome])] },
    { n: 'responsavel_id', l: 'Responsável', t: 'select', v: p.responsavel_id ?? EU.id, op: opcoesEquipe() },
    { n: 'prazo', l: 'Prazo', t: 'date', v: p.prazo },
    { n: 'status', l: 'Status', t: 'select', v: p.status || 'andamento', op: Object.entries(ST_PROJ) },
    { n: 'descricao', l: 'Descrição', t: 'textarea', v: p.descricao, lg: 1 }],
    async (d) => { const r = await api(p.id ? '/projetos/' + p.id : '/projetos', { method: p.id ? 'PUT' : 'POST', body: d }); if (!p.id) { location.hash = 'marca/' + r.id; toast('Projeto criado. Agora a marca do cliente.'); } },
    { esquerda: p.id && EU.papel === 'admin' ? `<button type="button" class="ghost danger" onclick="excluirProjeto(${p.id})">${ic('lixo')}Excluir</button>` : '' });
}
async function excluirProjeto(id) {
  if (!(await confirmar('Excluir o projeto com todas as colunas, cartões e comentários?', { titulo: 'Excluir projeto', ok: 'Excluir', perigo: true }))) return;
  await api('/projetos/' + id, { method: 'DELETE' }); fecharDlg($('#dlg')); location.hash = 'projetos';
}
function novoCartao(pid, col) {
  const q = views._quadro;
  form('Novo cartão', [
    { n: 'titulo', l: 'Título', req: 1, lg: 1, ph: 'Ex.: Moodboard da campanha' },
    { n: 'coluna_id', l: 'Coluna', t: 'select', v: col || q?.colunas[0]?.id, op: (q?.colunas || []).map((c) => [c.id, c.nome]) },
    { n: 'prazo', l: 'Prazo', t: 'date' },
    { n: 'responsaveis', l: 'Responsáveis', t: 'checks', v: [EU.id], op: opcoesEquipe(), lg: 1 },
    { n: 'etiquetas', l: 'Etiquetas', lg: 1, ph: 'Separe por vírgula: social, urgente' },
    { n: 'descricao', l: 'Descrição', t: 'textarea', lg: 1 }],
    (d) => api(`/projetos/${pid}/cartoes`, { method: 'POST', body: d }), { ok: 'Criar cartão' });
}

/** Detalhe do cartão: título, descrição, responsáveis, prazo, etiquetas, checklist e comentários. */
async function abrirCartao(id) {
  const c = await api('/cartoes/' + id);
  const f = $('#dlg-form'); const d = $('#dlg'); d.classList.add('largo');
  const chk = () => `<ul class="chk-lista">${c.checklist.map((i) => `<li><label class="chk"><input type="checkbox" ${i.feito ? 'checked' : ''} onchange="itemChk(${i.id}, this.checked)">${esc(i.texto)}</label><button type="button" class="ghost sm ico" aria-label="Remover item ${esc(i.texto)}" onclick="removerChk(${i.id}, ${c.id})">${ic('x')}</button></li>`).join('')}</ul>`;
  const pct = c.checklist.length ? c.checklist.filter((i) => i.feito).length / c.checklist.length : 0;
  f.innerHTML = `<div class="c-cab"><p class="muted">${esc(c.projeto_nome)} · <b>${esc(c.coluna_nome)}</b></p><button type="button" class="ghost ico" value="cancel" aria-label="Fechar">${ic('x')}</button></div>
    <label>Título<input id="ct_tit" value="${esc(c.titulo)}" maxlength="200"></label>
    <div class="grade-form">
      <label>Prazo<input id="ct_prazo" type="date" value="${esc(c.prazo || '')}"></label>
      <label>Etiquetas<input id="ct_etq" value="${esc((c.etiquetas || '').replaceAll(',', ', '))}" placeholder="social, urgente"></label>
      <fieldset class="checks lg" id="ct_resp"><legend>Responsáveis</legend>${EQUIPE.map((u) => `<label class="chk">${avatar(u, 'p')}<input type="checkbox" value="${u.id}" ${c.responsaveis.some((r) => r.id === u.id) ? 'checked' : ''}>${esc(u.nome)}</label>`).join('')}</fieldset>
      <label class="lg">Descrição<textarea id="ct_desc" rows="4" placeholder="Briefing, links, referências…">${esc(c.descricao || '')}</textarea></label>
    </div>
    <section class="c-sec"><h4>${ic('lista')}Checklist <span class="muted num">${c.checklist.filter((i) => i.feito).length}/${c.checklist.length}</span></h4>
      <span class="medida"><i style="transform:scaleX(${pct})"></i></span>${chk()}
      <div class="linha-add"><input id="ct_novo_chk" placeholder="Novo item" aria-label="Novo item do checklist" onkeydown="if(event.key==='Enter'){event.preventDefault();addChk(${c.id})}"><button type="button" onclick="addChk(${c.id})">Adicionar</button></div></section>
    <section class="c-sec"><h4>${ic('balao')}Comentários</h4>
      <ol class="coments">${c.comentarios.map((x) => `<li>${avatar({ id: x.usuario_id, nome: x.autor || '?' }, 'p')}<div><b>${esc(x.autor || 'Removido')}</b> <span class="muted num">${dtCurta(x.criado_em)} ${x.criado_em.slice(11, 16)}</span><p>${linkificar(x.texto)}</p></div></li>`).join('') || '<li class="muted">Sem comentários ainda.</li>'}</ol>
      <div class="linha-add"><textarea id="ct_coment" rows="2" placeholder="Escreva um comentário" aria-label="Novo comentário"></textarea><button type="button" onclick="addComent(${c.id})">${ic('envio')}Comentar</button></div></section>
    <div class="acts"><button type="button" class="ghost danger" onclick="excluirCartao(${c.id})">${ic('lixo')}Excluir</button><span class="sp"></span><button type="button" value="cancel">Fechar</button><button class="pri">Salvar</button></div>`;
  f.onsubmit = async (e) => {
    e.preventDefault();
    await api('/cartoes/' + c.id, { method: 'PUT', body: { titulo: $('#ct_tit').value, prazo: $('#ct_prazo').value, etiquetas: $('#ct_etq').value, descricao: $('#ct_desc').value, responsaveis: $$('#ct_resp input:checked').map((i) => Number(i.value)) } });
    toast('Cartão salvo'); fecharDlg(d); render(true);
  };
  d.addEventListener('close', () => d.classList.remove('largo'), { once: true });
  if (!d.open) d.showModal();
}
async function itemChk(id, feito) { await api('/checklist/' + id, { method: 'PUT', body: { feito } }); }
async function addChk(cid) { const v = $('#ct_novo_chk').value.trim(); if (!v) return; await api(`/cartoes/${cid}/checklist`, { method: 'POST', body: { texto: v } }); abrirCartao(cid); }
async function removerChk(id, cid) { await api('/checklist/' + id, { method: 'DELETE' }); abrirCartao(cid); }
async function addComent(cid) { const v = $('#ct_coment').value.trim(); if (!v) return; await api(`/cartoes/${cid}/comentarios`, { method: 'POST', body: { texto: v } }); abrirCartao(cid); }
async function excluirCartao(id) {
  if (!(await confirmar('Excluir este cartão com checklist e comentários?', { titulo: 'Excluir cartão', ok: 'Excluir', perigo: true }))) return;
  await api('/cartoes/' + id, { method: 'DELETE' }); fecharDlg($('#dlg')); render(true);
}
/** Escapa e transforma URLs em links (usado em comentários e no chat). */
function linkificar(t) {
  return esc(t).replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)"'\]]/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
}
