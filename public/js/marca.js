/* Marca do cliente, dentro do projeto: briefing da empresa, cores, fontes, logos, manual e referências. */
const TIPO_ARQ = { logo: 'Logos', manual: 'Manual da marca', referencia: 'Referências', outro: 'Outros arquivos' };
function urlArq(a, baixar) { return `${BASE}/api/marca/arquivos/${a.id}/conteudo${baixar ? '?baixar' : ''}`; }
const ehImagem = (a) => a.mime.startsWith('image/');
const tamanhoArq = (n) => (n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

function abasProjeto(pid, atual) {
  return `<nav class="abas-proj" aria-label="Seções do projeto">${[['quadro', 'Quadro', 'projetos'], ['marca', 'Marca do cliente', 'pasta']]
    .map(([t, n, i]) => `<a href="#${t}/${pid}" class="${t === atual ? 'on' : ''}" ${t === atual ? 'aria-current="page"' : ''}>${ic(i)}${n}</a>`).join('')}</nav>`;
}

Object.assign(views, {
  async marca(pid) {
    const [q, m] = await Promise.all([api(`/projetos/${pid}/quadro`), api(`/projetos/${pid}/marca`)]);
    views._quadro = q; views._marca = { ...m, pid: Number(pid) };
    const dono = m.dono === 'cliente' ? `Marca de <b>${esc(m.cliente_nome)}</b> · vale para todos os projetos desse cliente` : 'Projeto interno · marca guardada neste projeto';
    const acoes = `<button onclick="editMarca()">${ic('lapis')}Informações</button><button class="pri" onclick="enviarArquivosMarca()">${ic('mais_')}Enviar arquivos</button>`;
    const temInfo = ['sobre', 'segmento', 'publico', 'tom', 'site', 'instagram', 'cores', 'fontes', 'observacoes'].some((c) => m[c]);
    const topo = `<div class="bar quadro-topo"><a class="btn ghost" href="#projetos">${ic('voltar')}Projetos</a></div>` + cab(q.nome, dono, acoes) + abasProjeto(pid, 'marca');
    if (!temInfo && !m.arquivos.length) {
      return topo + `<div class="mcl-vazia">
        <h2>Comece pela marca do cliente</h2>
        <p>Junte aqui o que a equipe precisa antes de criar: quem é a empresa, o público, o tom de voz, cores, fontes, logos e o manual da marca. Fica salvo no cliente e aparece em todos os projetos dele.</p>
        <div class="acoes"><button class="pri" onclick="editMarca()">${ic('lapis')}Preencher informações</button><button onclick="enviarArquivosMarca()">${ic('mais_')}Enviar logos e manual</button></div>
      </div>`;
    }
    const cores = String(m.cores || '').match(/#[0-9a-f]{3,8}\b/gi) || [];
    const linha = (rot, v, link) => (v ? `<div class="m-linha"><dt>${rot}</dt><dd>${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">${esc(v)}</a>` : esc(v)}</dd></div>` : '');
    const site = m.site ? (/^https?:\/\//.test(m.site) ? m.site : 'https://' + m.site) : '';
    const insta = m.instagram ? 'https://instagram.com/' + m.instagram.replace(/^@|.*instagram\.com\//g, '').replace(/\/$/, '') : '';
    const grupos = Object.keys(TIPO_ARQ).map((t) => [t, m.arquivos.filter((a) => a.tipo === t)]).filter(([, l]) => l.length);
    return topo + `<div class="mcl">
      <section class="m-cartao m-sobre">
        <h2>Sobre a empresa</h2>
        ${m.sobre ? `<p class="m-texto">${esc(m.sobre)}</p>` : `<p class="muted">Sem descrição ainda. <button class="link" onclick="editMarca()">Escrever</button></p>`}
        <dl>${linha('Segmento', m.segmento)}${linha('Público', m.publico)}${linha('Tom de voz', m.tom)}${linha('Site', m.site, site)}${linha('Instagram', m.instagram, insta)}</dl>
        ${m.observacoes ? `<div class="m-obs"><h3>Observações para a equipe</h3><p class="m-texto">${esc(m.observacoes)}</p></div>` : ''}
      </section>
      <section class="m-cartao m-paleta">
        <h2>Cores</h2>
        ${cores.length ? `<div class="m-cores">${cores.map((c) => `<button type="button" class="m-cor" onclick="copiarTexto('${c}', 'Cor ${c} copiada')" aria-label="Copiar ${c}"><i style="background:${c}"></i><span class="num">${c.toUpperCase()}</span></button>`).join('')}</div>`
          : m.cores ? `<p class="m-texto">${esc(m.cores)}</p>` : '<p class="muted">Nenhuma cor anotada.</p>'}
        <h2>Fontes</h2>
        ${m.fontes ? `<p class="m-texto m-fontes">${esc(m.fontes)}</p>` : '<p class="muted">Nenhuma fonte anotada.</p>'}
      </section>
      ${grupos.map(([t, l]) => `<section class="m-cartao m-arqs m-${t}">
        <h2>${TIPO_ARQ[t]} <span class="muted num">${l.length}</span></h2>
        <div class="${t === 'logo' || t === 'referencia' ? 'm-grade' : 'm-lista'}">${l.map((a) => arquivoHtml(a, t)).join('')}</div>
      </section>`).join('')}
      ${!m.arquivos.length ? `<section class="m-cartao m-arqs"><h2>Arquivos</h2><p class="muted">Logos, manual em PDF, referências e fontes entram aqui.</p><button onclick="enviarArquivosMarca()">${ic('mais_')}Enviar arquivos</button></section>` : ''}
    </div>`;
  },
});

function arquivoHtml(a, t) {
  const menu = btnMenu('menuArquivoMarca', a.id, 'Ações de ' + esc(a.nome));
  if ((t === 'logo' || t === 'referencia') && ehImagem(a)) {
    return `<figure class="m-img ${t === 'logo' ? 'logo' : ''}"><a href="${urlArq(a)}" target="_blank" rel="noopener"><img src="${urlArq(a)}" alt="${esc(a.nome)}" loading="lazy"></a>
      <figcaption><span class="m-nome">${esc(a.nome)}</span>${menu}</figcaption></figure>`;
  }
  const ext = (a.nome.split('.').pop() || '').slice(0, 4).toUpperCase();
  return `<div class="m-arq"><span class="m-ext">${esc(ext)}</span><a href="${urlArq(a)}" target="_blank" rel="noopener" class="m-nome">${esc(a.nome)}</a>
    <span class="muted num">${tamanhoArq(a.tamanho)}</span>${menu}</div>`;
}

function menuArquivoMarca(btn, aid) {
  const a = views._marca.arquivos.find((x) => x.id === aid);
  abrirMenu(btn, [
    { t: 'Abrir', ic: 'olho', fn: () => window.open(urlArq(a), '_blank', 'noopener') },
    { t: 'Baixar', ic: 'baixar', fn: () => { location.href = urlArq(a, 1); } },
    { titulo: 'Mover para' },
    ...Object.entries(TIPO_ARQ).filter(([t]) => t !== a.tipo).map(([t, n]) => ({ t: n, ic: 'seta', fn: async () => { await api('/marca/arquivos/' + aid, { method: 'PUT', body: { tipo: t } }); render(true); } })),
    '-', { t: 'Excluir', ic: 'lixo', perigo: true, fn: async () => { if (await confirmar(`Excluir "${a.nome}"?`, { titulo: 'Excluir arquivo', ok: 'Excluir', perigo: true })) { await api('/marca/arquivos/' + aid, { method: 'DELETE' }); render(true); } } },
  ]);
}

function editMarca() {
  const m = views._marca;
  form('Marca do cliente', [
    { n: 'sobre', l: 'Sobre a empresa', t: 'textarea', v: m.sobre, lg: 1, ph: 'O que a empresa faz, história, diferenciais, momento atual…' },
    { n: 'segmento', l: 'Segmento', v: m.segmento, ph: 'Ex.: cafeteria de especialidade' },
    { n: 'publico', l: 'Público', v: m.publico, ph: 'Ex.: 25–40 anos, centro da cidade' },
    { n: 'tom', l: 'Tom de voz', v: m.tom, lg: 1, ph: 'Ex.: acolhedor, direto, sem gírias' },
    { n: 'site', l: 'Site', v: m.site, ph: 'cafeaurora.com.br' },
    { n: 'instagram', l: 'Instagram', v: m.instagram, ph: '@cafeaurora' },
    { n: 'cores', l: 'Cores', v: m.cores, lg: 1, ph: 'Ex.: #1B3A2F verde, #F2E8D5 creme, #C8553D terracota' },
    { n: 'fontes', l: 'Fontes', v: m.fontes, lg: 1, ph: 'Ex.: Títulos Recoleta · Textos Inter' },
    { n: 'observacoes', l: 'Observações para a equipe', t: 'textarea', v: m.observacoes, lg: 1, ph: 'O que evitar, aprovações, contatos, prazos fixos…' }],
    async (d) => { await api(`/projetos/${m.pid}/marca`, { method: 'PUT', body: d }); },
    { sub: m.dono === 'cliente' ? `Fica salvo em ${esc(m.cliente_nome)} e aparece em todos os projetos desse cliente.` : '' });
}

/** Seletor de arquivos do celular → base64 → envio um a um (logos, PDF, SVG, fontes, ZIP). */
function enviarArquivosMarca() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.multiple = true;
  inp.accept = 'image/*,.svg,.pdf,.ai,.eps,.zip,.otf,.ttf,.woff,.woff2';
  inp.onchange = async () => {
    const fs = [...inp.files]; if (!fs.length) return;
    const pid = views._marca.pid; let ok = 0;
    for (const [i, f] of fs.entries()) {
      if (f.size > 25 * 1024 * 1024) { toast(`${f.name}: acima de 25 MB`); continue; }
      toast(`Enviando ${i + 1} de ${fs.length}…`);
      const base64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
      const ext = f.name.split('.').pop().toLowerCase();
      const mime = f.type || ({ svg: 'image/svg+xml', pdf: 'application/pdf', ai: 'application/postscript', eps: 'application/postscript', zip: 'application/zip', otf: 'font/otf', ttf: 'font/ttf', woff: 'font/woff', woff2: 'font/woff2' }[ext] || 'application/octet-stream');
      const tipo = /logo|marca|simbolo|símbolo/i.test(f.name) ? 'logo' : mime === 'application/pdf' ? 'manual' : mime.startsWith('image/') ? 'referencia' : 'outro';
      try { await api(`/projetos/${pid}/marca/arquivos`, { method: 'POST', body: { nome: f.name, mime, tipo, base64 } }); ok++; } catch {}
    }
    if (ok) { toast(`${ok} arquivo(s) enviado(s)`); render(true); }
  };
  inp.click();
}
