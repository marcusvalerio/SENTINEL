/* Início (por pessoa), Minha conta, Equipe e Setores. */
const PAPEL = { admin: 'Admin', financeiro: 'Financeiro', membro: 'Membro' };
const saudacao = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };

Object.assign(views, {
  async inicio() {
    const d = await api('/inicio');
    const f = d.financeiro;
    const blocoFin = f ? `<section class="hoje-fin">
        <a class="fig-l" href="#fluxo"><small>Caixa hoje</small><b class="num ${f.saldo_hoje < 0 ? 'neg' : ''}">${brl(f.saldo_hoje)}${delta(f.saldo_fim_mes - f.saldo_hoje, 'até o fim do mês')}</b><span class="sub">fim do mês: <span class="num">${brl(f.saldo_fim_mes)}</span></span></a>
        <a class="fig-l ${f.cobrar_hoje.n ? 'acao' : ''}" href="#hoje"><small>Cobrar hoje</small><b class="num">${f.cobrar_hoje.n}</b><span class="sub">${f.cobrar_hoje.n ? `<span class="num">${brl(f.cobrar_hoje.v)}</span> em mensagens` : 'régua em dia'}</span></a>
        <a class="fig-l" href="#dashboard"><small>Recebido no mês</small><b class="num">${brl(f.recebido_mes)}</b><span class="sub">pago: <span class="num">${brl(f.pago_mes)}</span></span></a>
        <a class="fig-l ${f.vencidas.n ? 'alerta' : ''}" href="#faturas"><small>Em atraso</small><b class="num">${brl(f.vencidas.v)}</b><span class="sub">${f.vencidas.n} fatura(s)</span></a>
      </section>` : '';
    const tarefas = d.tarefas.length ? `<ul class="tarefas">${d.tarefas.map(tarefaHtml).join('')}</ul>${d.tarefas_total > d.tarefas.length ? `<a class="mais-l" href="#tarefas">Ver todas as ${d.tarefas_total}</a>` : ''}`
      : `<p class="muted vazio-l">Nenhum cartão com você. <a href="#projetos">Ver projetos</a></p>`;
    const chat = d.chat ? (d.chat.canais.length ? `<ul class="lista-simples">${d.chat.canais.map((c) => `<li><a class="linha-bt" href="#chat/${c.id}">${icCanal(c)}<span><b>${esc(nomeCanal(c))}</b><span class="sub">${c.ultima ? esc(primeiroNome(c.ultima.autor)) + ': ' + esc(c.ultima.texto.slice(0, 70)) : ''}</span></span>${c.mencoes ? '<span class="cont men">@</span>' : ''}<span class="cont">${c.nao_lidas}</span></a></li>`).join('')}</ul>`
      : `<p class="muted vazio-l">Tudo lido. <a href="#chat">Abrir o chat</a></p>`) : '';
    const pagar = f?.pagar_semana.length ? `${secao('A pagar nos próximos 7 dias', '<a href="#pagar">Todas</a>')}<ul class="lista-simples">${f.pagar_semana.map((c) => `<li><a class="linha-bt" href="#pagar"><span><b>${esc(c.descricao)}</b><span class="sub">${esc(c.fornecedor_nome || '')}</span></span><span class="num ${c.vencimento < hoje() ? 'atraso-v' : ''}">${dtCurta(c.vencimento)}</span><b class="num">${brl(c.valor)}</b></a></li>`).join('')}</ul>` : '';
    const prazos = d.prazos.length ? `${secao('Entregas de projeto', '<a href="#projetos">Projetos</a>')}<ul class="lista-simples">${d.prazos.map((p) => `<li><a class="linha-bt" href="#quadro/${p.id}"><span><b>${esc(p.nome)}</b><span class="sub">${esc(p.cliente_nome || 'Interno')}</span></span><span class="prazo ${classePrazo(p.prazo)}">${ic('calendario')}${prazoRel(p.prazo)}</span></a></li>`).join('')}</ul>` : '';
    return `<section class="palco palco-ola${blocoFin ? '' : ' so-ola'}"><div class="cab ola"><div><p class="sub">${esc(hojeExtenso())}</p><h1>${saudacao()}, ${esc(primeiroNome(EU.nome))}.</h1></div></div>${blocoFin}</section>
      <nav class="atalhos" aria-label="Ações rápidas">${[
        pode('financeiro') && ['#hoje', 'hoje', `Cobrar hoje${f?.cobrar_hoje.n ? ` (${f.cobrar_hoje.n})` : ''}`],
        ['#tarefas', 'lista', 'Minhas tarefas'],
        pode('comercial') ? ['javascript:novaProposta()', 'documento', 'Nova proposta'] : ['#projetos', 'projetos', 'Projetos'],
        ['#chat', 'chat', `Abrir chat${d.chat?.total ? ` (${d.chat.total})` : ''}`],
        !pode('financeiro') && ['#conta', 'pessoa', 'Minha conta'],
      ].filter(Boolean).slice(0, 4).map(([href, i, t]) => `<a class="atalho" href="${href}"><span class="a-ic">${ic(i)}</span><span class="a-rot">${esc(t)}</span></a>`).join('')}</nav>${aviso2fa()}
      <div class="duo inicio-duo">
        <section>${secao('Minhas tarefas', `<a href="#tarefas">${d.tarefas_total} no total</a>`)}${tarefas}${prazos}</section>
        <section>${d.chat ? secao('Mensagens não lidas', `<a href="#chat">${d.chat.total ? d.chat.total + ' nova(s)' : 'Chat'}</a>`) + chat : ''}${pagar}
          ${d.comercial ? `${secao('Comercial', '<a href="#funil">Funil</a>')}<a class="linha-bt" href="#funil"><span><b>${d.comercial.n} oportunidade(s) abertas</b><span class="sub">estimativa <span class="num">${brl(d.comercial.v)}</span>/mês</span></span>${ic('seta')}</a>` : ''}</section>
      </div>`;
  },

  async conta() {
    const [u, f2, ss] = await Promise.all([api('/eu'), api('/eu/2fa'), api('/eu/sessoes')]); EU = { ...EU, ...u };
    return cab('Minha conta', `${esc(u.email)} · ${PAPEL[u.papel]}${u.setores.length ? ' · ' + u.setores.map((s) => esc(s.nome)).join(', ') : ''}`,
      u.papel === 'admin' ? `<button onclick="novoAcessoForm()">${ic('mais_')}Novo acesso</button>` : '') + aviso2fa() +
      `<section class="bloco"><header><h2>Perfil</h2><p>Seu nome aparece nos cartões, no chat e nas menções (@${esc(apelidoJs(u.nome))}).</p></header><form class="corpo" onsubmit="salvarConta(event)">
        <div class="perfil">${avatar(u, 'g')}<div class="grade-form" style="flex:1"><label>Nome<input id="me_nome" value="${esc(u.nome)}" required maxlength="80" autocomplete="name"></label><label>Cargo <span class="opc">(opcional)</span><input id="me_cargo" value="${esc(u.cargo || '')}" maxlength="80"></label></div></div>
        <div><button class="pri">${ic('ok')}Salvar perfil</button></div></form></section>
      <section class="bloco"><header><h2>Trocar senha</h2><p>Ao trocar, os outros aparelhos conectados saem.</p></header><form class="corpo grade-form" onsubmit="trocarSenha(event)">
        <label class="lg">Senha atual<input id="me_atual" type="password" required autocomplete="current-password"></label>
        <label>Nova senha <span class="opc">(mín. 8)</span><input id="me_nova" type="password" minlength="8" required autocomplete="new-password"></label>
        <label>Confirme a nova senha<input id="me_conf" type="password" minlength="8" required autocomplete="new-password"></label>
        <p class="forca lg" id="me_forca" aria-live="polite"></p>
        <div class="lg"><button>${ic('cadeado')}Trocar senha</button></div></form></section>
      <section class="bloco"><header><h2>Verificação em 2 etapas</h2><p>Além da senha, o Piatã pede um código do app autenticador do seu celular.</p></header><div class="corpo">
        ${f2.ativo ? `<p class="estado-2fa">${ic('escudo')}<span><b>Ligada</b><span class="sub">${f2.codigos_restantes} código(s) de recuperação sem uso</span></span></p><div><button type="button" class="danger" onclick="desligar2fa()">Desligar</button></div>`
          : `<p class="estado-2fa">${ic('cadeado')}<span><b>Desligada</b><span class="sub">Recomendado para quem é admin ou mexe no financeiro.</span></span></p><div><button type="button" class="pri" onclick="ativar2fa()">${ic('escudo')}Ativar</button></div>`}</div></section>
      <section class="bloco"><header><h2>Aparelhos conectados</h2><p>Onde sua conta está aberta agora. Encerre o que você não reconhece.</p></header><div class="corpo">${aparelhosHtml(ss)}</div></section>
      <section class="bloco"><header><h2>Aparência</h2><p>Segue o sistema até você escolher.</p></header><div class="corpo"><div><button type="button" onclick="alternarTema();render(true)">${ic(temaAtual() === 'escuro' ? 'sol' : 'lua')}Usar tema ${temaAtual() === 'escuro' ? 'claro' : 'escuro'}</button></div></div></section>
      <section class="bloco"><header><h2>Sair</h2><p>Encerra a sessão neste aparelho.</p></header><div class="corpo"><div><button type="button" class="danger" onclick="sair()">${ic('sair')}Sair do Piatã</button></div></div></section>`;
  },
  contaApos() { const n = $('#me_nova'); if (n) ligarForca(n, $('#me_forca')); },

  async equipe() {
    const [us, setores] = await Promise.all([api('/usuarios'), api('/setores')]);
    views._us = us; views._setores = setores;
    return cab('Equipe', `${us.filter((u) => u.ativo).length} pessoa(s) ativas`, `<button onclick="location.hash='setores'">${ic('setor')}Setores</button><button class="pri" onclick="novoAcessoForm()">${ic('mais_')}Novo acesso</button>`) +
      `<p class="muted nota">Admin vê tudo. Financeiro vê financeiro, cobrança e comercial. Membro vê projetos, tarefas e chat (e o comercial, se estiver no setor Comercial).</p>` +
      tb(`<tr><th>Pessoa</th><th>Papel</th><th>Setores</th><th></th></tr>
      ${us.map((u, i) => `<tr><td data-m="a"><span class="pessoa">${avatar(u)}<span><b>${esc(u.nome)}</b>${u.ativo ? '' : ' ' + tag('cancelada', 'Desativado')}${u.ativo && u.senha_provisoria ? ' ' + tag('pendente', 'Aguardando 1º acesso') : ''}${u.totp_ativo ? ' ' + tag('ativa', '2 etapas') : ''}<span class="sub">${esc(u.email)}${u.cargo ? ' · ' + esc(u.cargo) : ''}</span></span></span></td>
        <td data-m="b2"><span class="papel p-${u.papel}">${PAPEL[u.papel]}</span></td>
        <td data-m="lin" data-l="Setores">${u.setores.map((s) => `<span class="chip">${esc(s.nome)}</span>`).join(' ') || '<span class="muted">—</span>'}</td>
        <td class="acoes"><button class="sm" onclick="editUsuario(views._us[${i}])">${ic('lapis')}Editar</button>${btnMenu('menuPessoa', i, 'Acesso de ' + esc(u.nome))}</td></tr>`).join('')}`);
  },

  async setores() {
    const l = await api('/setores');
    return cab('Setores', 'Cada setor tem um canal no chat; quem está no setor recebe as mensagens dele.', `<button class="pri" onclick="editSetor()">${ic('mais_')}Novo setor</button>`) +
      tb(`<tr><th>Setor</th><th>Canal</th><th class="n">Pessoas</th><th></th></tr>
      ${l.map((s) => `<tr><td data-m="a"><b>${esc(s.nome)}</b></td><td data-m="lin" data-l="Canal" class="num">#${esc(s.slug)}</td><td class="n num" data-m="b">${s.membros}</td>
        <td class="acoes"><button class="sm" onclick="editSetor(${s.id}, '${esc(s.nome).replace(/'/g, '')}')">${ic('lapis')}Renomear</button><button class="sm ico danger" aria-label="Excluir setor ${esc(s.nome)}" onclick="del('/setores/${s.id}', 'Excluir o setor ${esc(s.nome).replace(/'/g, '')}? O canal e o histórico dele também saem.')">${ic('lixo')}</button></td></tr>`).join('') || vazio(4, 'Nenhum setor.')}`);
  },
});

async function salvarConta(e) {
  e.preventDefault();
  EU = { ...EU, ...(await api('/eu', { method: 'PUT', body: { nome: $('#me_nome').value, cargo: $('#me_cargo').value } })) };
  EQUIPE = await api('/equipe'); toast('Perfil salvo'); render(true);
}
async function trocarSenha(e) {
  e.preventDefault();
  if ($('#me_nova').value !== $('#me_conf').value) return toast('As duas senhas novas não são iguais');
  EU = { ...EU, ...(await api('/auth/trocar-senha', { method: 'POST', body: { senha_atual: $('#me_atual').value, nova_senha: $('#me_nova').value } })) };
  toast('Senha alterada. Os outros aparelhos saíram.'); render(true);
}
function editUsuario(u = null) {
  const setores = views._setores || [];
  form(u ? 'Editar pessoa' : 'Convidar pessoa', [
    { n: 'nome', l: 'Nome', v: u?.nome, req: 1 }, { n: 'email', l: 'E-mail (login)', t: 'email', v: u?.email, req: 1, auto: 'off' },
    { n: 'cargo', l: 'Cargo', v: u?.cargo, ph: 'Ex.: Designer sênior' },
    { n: 'papel', l: 'Papel', t: 'select', v: u?.papel || 'membro', op: Object.entries(PAPEL) },
    { n: 'setores', l: 'Setores', t: 'checks', lg: 1, v: (u?.setores || []).map((s) => s.id), op: setores.map((s) => [s.id, s.nome]) },
    { n: 'telefone', l: 'WhatsApp', t: 'tel', v: u?.telefone, ph: '(11) 98888-7777' },
    ...(u ? [{ n: 'ativo', l: 'Situação', t: 'select', v: u.ativo ? '1' : '0', op: [['1', 'Ativo'], ['0', 'Desativado (perde o acesso)']] }] : [])],
    async (d) => {
      const body = { ...d, setores: d.setores.map(Number) }; if (u) body.ativo = d.ativo === '1';
      await api(u ? '/usuarios/' + u.id : '/usuarios', { method: u ? 'PUT' : 'POST', body });
      EQUIPE = await api('/equipe'); toast(u ? 'Pessoa atualizada' : 'Pessoa criada — envie o e-mail e a senha para ela');
    }, { sub: u ? 'Para uma senha nova, use “Gerar novo acesso” no menu da pessoa.' : '' });
}
async function editSetor(id, nome = '') {
  const n = await pedir(id ? 'Renomear setor' : 'Novo setor', 'Nome', { valor: nome, ok: id ? 'Salvar' : 'Criar' });
  if (!n) return; await api(id ? '/setores/' + id : '/setores', { method: id ? 'PUT' : 'POST', body: { nome: n } }); toast('Setor salvo'); render(true);
}
