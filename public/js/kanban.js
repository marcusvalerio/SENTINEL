/* Kanban: arrastar e soltar com pointer events (mouse, caneta e toque).
   Toque: arraste pela alça (touch-action:none), para não brigar com a rolagem.
   Mouse: o cartão inteiro arrasta depois de 5px. Alternativa acessível: botão "Mover para…".
   Marcação esperada: [data-kanban] > .col > .lista[data-col] > .cartao[data-id] (+ .alca) */
function ativarKanban(raiz, { aoSoltar }) {
  if (!raiz || raiz._kanban) return; raiz._kanban = true;
  const rolagem = raiz.querySelector('.quadro-rolagem') || raiz;
  raiz.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.cartao'); if (!card || !raiz.contains(card) || e.button !== 0) return;
    const alca = e.target.closest('.alca');
    if (e.pointerType !== 'mouse' && !alca) return;
    if (!alca && e.target.closest('a, input, textarea, select, button:not(.c-abrir)')) return;
    arrastar(e, card, alca || card);
  });
  // clique logo após um arraste não abre o cartão
  raiz.addEventListener('click', (e) => { if (raiz._acabouDeArrastar) { e.stopPropagation(); e.preventDefault(); } }, true);

  function arrastar(e, card, alvoCaptura) {
    const x0 = e.clientX, y0 = e.clientY; let px = x0, py = y0;
    let ativo = false, fant = null, ox = 0, oy = 0, raf = 0;
    const origem = { lista: card.parentElement, prox: card.nextElementSibling };
    try { alvoCaptura.setPointerCapture(e.pointerId); } catch {}
    if (e.pointerType !== 'mouse') { comecar(); e.preventDefault(); }

    function comecar() {
      ativo = true;
      const r = card.getBoundingClientRect(); ox = x0 - r.left; oy = y0 - r.top;
      fant = card.cloneNode(true); fant.classList.add('fantasma'); fant.removeAttribute('id');
      fant.style.width = r.width + 'px'; fant.style.left = '0px'; fant.style.top = '0px';
      document.body.append(fant);
      card.classList.add('origem'); raiz.classList.add('arrastando'); document.body.classList.add('sem-selecao');
      posicionar(); loop();
    }
    function posicionar() { if (fant) fant.style.transform = `translate(${px - ox}px, ${py - oy}px)${semMovimento() ? '' : ' rotate(1.5deg)'}`; }
    function loop() {
      // rolagem automática perto das bordas (horizontal no quadro, vertical na página / lista)
      const r = rolagem.getBoundingClientRect(); const borda = 48; const vel = 14;
      if (px < r.left + borda) rolagem.scrollLeft -= vel; else if (px > r.right - borda) rolagem.scrollLeft += vel;
      if (py < 64) scrollBy(0, -vel); else if (py > innerHeight - 90) scrollBy(0, vel);
      const lista = listaSob(px, py); if (lista) lista.scrollTop += py < lista.getBoundingClientRect().top + 30 ? -8 : py > lista.getBoundingClientRect().bottom - 30 ? 8 : 0;
      reposicionar();
      raf = requestAnimationFrame(loop);
    }
    function listaSob(x, y) {
      const el = document.elementFromPoint(x, y); if (!el) return null;
      const col = el.closest('.col'); return col && raiz.contains(col) ? col.querySelector('.lista') : null;
    }
    function reposicionar() {
      const lista = listaSob(px, py); if (!lista) return;
      const irmaos = [...lista.querySelectorAll('.cartao:not(.origem)')];
      const antes = irmaos.find((c) => { const r = c.getBoundingClientRect(); return py < r.top + r.height / 2; }) || null;
      if (card.parentElement === lista && (antes ? card.nextElementSibling === antes : !card.nextElementSibling || card.nextElementSibling === lista.querySelector('.add-cartao'))) return;
      // FLIP: os vizinhos deslizam até o lugar novo em vez de pular
      const vizinhos = semMovimento() ? [] : [...raiz.querySelectorAll('.cartao:not(.origem)')];
      const r0 = new Map(vizinhos.map((c) => [c, c.getBoundingClientRect().top]));
      lista.insertBefore(card, antes || lista.querySelector('.add-cartao'));
      vizinhos.forEach((c) => { const dy = r0.get(c) - c.getBoundingClientRect().top; if (!dy) return;
        c.style.transition = 'none'; c.style.transform = `translateY(${dy}px)`; void c.offsetWidth;
        c.style.transition = 'transform 200ms var(--mov-curva, ease-out)'; c.style.transform = ''; });
      $$('.col', raiz).forEach((c) => c.classList.toggle('alvo', c.contains(card)));
    }
    const mover = (ev) => {
      px = ev.clientX; py = ev.clientY;
      if (!ativo) { if (Math.hypot(px - x0, py - y0) < 5) return; comecar(); }
      ev.preventDefault(); posicionar();
    };
    let terminou = false;
    const fim = async (ev) => {
      alvoCaptura.removeEventListener('pointermove', mover); alvoCaptura.removeEventListener('pointerup', fim); alvoCaptura.removeEventListener('pointercancel', fim);
      removeEventListener('pointerup', fim, true); removeEventListener('pointercancel', fim, true);
      if (terminou || !ativo) return; terminou = true;
      cancelAnimationFrame(raf);
      raiz._acabouDeArrastar = true; setTimeout(() => { raiz._acabouDeArrastar = false; }, 50);
      const cancelado = ev.type === 'pointercancel';
      if (cancelado) origem.lista.insertBefore(card, origem.prox);
      // pouso: o fantasma desliza até o lugar do cartão (só transform)
      const destino = card.getBoundingClientRect();
      if (!semMovimento() && fant) {
        fant.style.transition = `transform 180ms var(--ease-saida)`;
        fant.style.transform = `translate(${destino.left}px, ${destino.top}px)`;
        await espera(180);
      }
      fant?.remove(); card.classList.remove('origem'); raiz.classList.remove('arrastando'); document.body.classList.remove('sem-selecao');
      $$('.col', raiz).forEach((c) => c.classList.remove('alvo'));
      if (cancelado) return;
      const lista = card.parentElement;
      const pos = [...lista.querySelectorAll('.cartao')].indexOf(card);
      if (lista === origem.lista && card.nextElementSibling === origem.prox) return; // não mudou
      try { await aoSoltar(card.dataset.id, lista.dataset.col, pos, origem.lista.dataset.col); }
      catch { origem.lista.insertBefore(card, origem.prox); }
      atualizarContagens(raiz);
    };
    alvoCaptura.addEventListener('pointermove', mover); alvoCaptura.addEventListener('pointerup', fim); alvoCaptura.addEventListener('pointercancel', fim);
    // rede de segurança: se a captura se perder, o soltar chega pela janela e nada fica "flutuando"
    addEventListener('pointerup', fim, true); addEventListener('pointercancel', fim, true);
  }
}
function atualizarContagens(raiz) {
  $$('.col', raiz).forEach((c) => { const n = c.querySelectorAll('.cartao').length; const el = c.querySelector('.col-n'); if (el && el.textContent !== String(n)) { el.textContent = n; pulsoNum(el); } });
}
/** Move um cartão no DOM sem arrastar (usado por "Mover para…"), com pouso animado. */
function moverNoDom(raiz, id, col) {
  const card = raiz.querySelector(`.cartao[data-id="${id}"]`); const lista = raiz.querySelector(`.lista[data-col="${col}"]`);
  if (!card || !lista) return;
  lista.insertBefore(card, lista.querySelector('.add-cartao'));
  atualizarContagens(raiz);
  if (!semMovimento()) { card.classList.add('pousou'); setTimeout(() => card.classList.remove('pousou'), 500); }
  card.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: semMovimento() ? 'auto' : 'smooth' });
}
