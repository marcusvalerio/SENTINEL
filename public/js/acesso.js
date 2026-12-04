/* Acesso e segurança: novo acesso com senha provisória, "Crie sua senha", verificação em 2 etapas,
   aparelhos conectados e registro de atividade (admin). */

// ---------------- Senha: dica de força ----------------
function forcaSenha(s) {
  if (!s) return ['', ''];
  if (s.length < 8) return ['fraca', `Curta demais — faltam ${8 - s.length} caractere(s)`];
  const tipos = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(s)).length;
  const pts = (s.length >= 12) + (s.length >= 16) + (tipos >= 3);
  return pts >= 2 ? ['forte', 'Forte'] : pts === 1 ? ['boa', 'Boa'] : ['media', 'Razoável — uma frase curta ou mais caracteres deixa mais forte'];
}
function ligarForca(inp, saida) {
  const f = () => { const [c, t] = forcaSenha(inp.value); saida.className = 'forca ' + c; saida.textContent = t; };
  inp.addEventListener('input', f); f();
}

// ---------------- Tela cheia: "Crie sua senha" (senha provisória) ----------------
function mostrarCriarSenha() {
  fecharTempoReal();
  $('#app').classList.add('hidden'); $('#acesso').classList.remove('hidden');
  const f = $('#acesso-form');
  f.innerHTML = `<div class="marca marca-login"></div><h1>Crie sua senha</h1>
    <p>${EU ? `Oi, ${esc(primeiroNome(EU.nome))}. ` : ''}Você entrou com uma senha provisória. Crie uma senha só sua para continuar.</p>
    <label>Nova senha <span class="opc">(mín. 8 caracteres)</span><input id="cs_nova" type="password" autocomplete="new-password" minlength="8" required></label>
    <p class="forca" id="cs_forca" aria-live="polite"></p>
    <label>Confirme a nova senha<input id="cs_conf" type="password" autocomplete="new-password" minlength="8" required></label>
    <p class="erro-form" id="cs_erro" role="alert"></p>
    <button class="pri">Salvar e entrar</button>
    <small class="plataforma">Dica: uma frase curta que só você conhece é fácil de lembrar e difícil de adivinhar. <button type="button" class="link" onclick="sair()">Sair</button></small>`;
  ligarForca($('#cs_nova'), $('#cs_forca'));
  f.onsubmit = async (e) => {
    e.preventDefault(); const erro = $('#cs_erro'); erro.textContent = '';
    const nova = $('#cs_nova').value;
    if (nova.length < 8) return (erro.textContent = 'A senha precisa ter pelo menos 8 caracteres');
    if (nova !== $('#cs_conf').value) return (erro.textContent = 'As duas senhas não são iguais');
    const b = $('button.pri', f); b.disabled = true;
    try { EU = await api('/auth/trocar-senha', { method: 'POST', body: { nova_senha: nova }, silencioso: true }); toast('Senha criada. Bem-vindo(a)!'); iniciar(); }
    catch (err) { erro.textContent = err.message; } finally { b.disabled = false; }
  };
  aplicarMarca({});
  setTimeout(() => $('#cs_nova')?.focus(), 0);
}

// ---------------- Login: segunda etapa ----------------
function mostrarSegundaEtapa(desafio) {
  const f = $('#acesso-form');
  let recuperacao = false;
  const pintar = () => {
    f.innerHTML = `<div class="marca marca-login"></div><h1>Verificação em 2 etapas</h1>
      <p>${recuperacao ? 'Digite um dos códigos de recuperação que você guardou. Cada um vale uma vez.' : 'Abra o app autenticador no celular e digite o código de 6 dígitos do Piatã.'}</p>
      <label>${recuperacao ? 'Código de recuperação' : 'Código'}<input id="a_cod" class="cod ${recuperacao ? '' : 'num'}" ${recuperacao ? 'autocapitalize="characters" placeholder="XXXX-XXXX"' : 'inputmode="numeric" pattern="[0-9 ]*" maxlength="7" placeholder="000000"'} autocomplete="one-time-code" required></label>
      <p class="erro-form" id="a_erro" role="alert"></p>
      <button class="pri">Confirmar</button>
      <small class="plataforma"><button type="button" class="link" id="a_alt">${recuperacao ? 'Usar o código do app' : 'Perdeu o celular? Use um código de recuperação'}</button> · <button type="button" class="link" onclick="mostrarAcesso()">Voltar</button></small>`;
    aplicarMarca({});
    $('#a_alt').onclick = () => { recuperacao = !recuperacao; pintar(); };
    setTimeout(() => $('#a_cod')?.focus(), 0);
  };
  pintar();
  f.onsubmit = async (e) => {
    e.preventDefault(); const b = $('button.pri', f); b.disabled = true; $('#a_erro').textContent = '';
    try { EU = await api('/auth/login/2fa', { method: 'POST', body: { desafio, codigo: $('#a_cod').value }, silencioso: true }); entrou(); }
    catch (err) { $('#a_erro').textContent = err.message; if (/acabou|Muitas/.test(err.message)) setTimeout(() => mostrarAcesso(), 2500); }
    finally { b.disabled = false; }
  };
}
/** Depois do login: senha provisória vai para "Crie sua senha". */
function entrou() { if (EU?.senha_provisoria) mostrarCriarSenha(); else iniciar(); }

// ---------------- Novo acesso (admin) ----------------
const soDigitos = (t) => String(t || '').replace(/\D/g, '');
const foneWa = (t) => { const d = soDigitos(t); return d.length === 10 || d.length === 11 ? '55' + d : d; };
function textoAcesso(u, senha) {
  return `Oi, ${primeiroNome(u.nome)}! Seu acesso ao Piatã está pronto.\n\nEndereço: ${location.origin}\nE-mail: ${u.email}\nSenha provisória: ${senha}\n\nNo primeiro acesso você cria a sua própria senha. Esta vale por 72 horas.`;
}
/** Mostra a senha provisória uma única vez, com Copiar e Enviar pelo WhatsApp. */
function mostrarAcessoGerado(u, senha, titulo = 'Acesso criado') {
  const d = $('#conf'); const f = $('#conf-form');
  const texto = textoAcesso(u, senha);
  f.innerHTML = `<h3>${esc(titulo)}</h3>
    <p>Envie para <b>${esc(u.nome)}</b>. A senha provisória vale por 72 horas e só aparece agora.</p>
    <dl class="credencial"><dt>Endereço</dt><dd class="num">${esc(location.origin)}</dd><dt>E-mail</dt><dd>${esc(u.email)}</dd><dt>Senha provisória</dt><dd class="num senha-prov">${esc(senha)}</dd></dl>
    <label>WhatsApp da pessoa <span class="opc">(opcional)</span><input id="ag_tel" type="tel" inputmode="tel" value="${esc(u.telefone || '')}" placeholder="(11) 98888-7777"></label>
    <div class="acts acts-col"><button type="button" id="ag_copiar">${ic('copiar')}Copiar</button><a class="btn" id="ag_wa" target="_blank" rel="noopener">${ic('whatsapp')}Enviar pelo WhatsApp</a><span class="sp"></span><button value="ok" class="pri">Pronto</button></div>`;
  const link = () => `https://wa.me/${foneWa($('#ag_tel').value)}?text=${encodeURIComponent(texto)}`;
  $('#ag_wa').href = link();
  $('#ag_tel').oninput = () => { $('#ag_wa').href = link(); };
  $('#ag_copiar').onclick = () => copiarTexto(texto, 'Acesso copiado');
  f.onsubmit = (e) => { e.preventDefault(); fecharDlg(d); };
  d.showModal(); $('#ag_copiar').focus();
}
function novoAcessoForm() {
  const setores = views._setores || [];
  const abrir = (ss) => form('Novo acesso', [
    { n: 'nome', l: 'Nome', req: 1, auto: 'off' }, { n: 'email', l: 'E-mail (login)', t: 'email', req: 1, auto: 'off' },
    { n: 'papel', l: 'Papel', t: 'select', v: 'membro', op: Object.entries(PAPEL) },
    { n: 'telefone', l: 'WhatsApp', t: 'tel', ph: '(11) 98888-7777' },
    { n: 'setores', l: 'Setores', t: 'checks', lg: 1, op: ss.map((s) => [s.id, s.nome]) }],
  async (d) => {
    const u = await api('/usuarios', { method: 'POST', body: { ...d, setores: d.setores.map(Number) } });
    EQUIPE = await api('/equipe');
    setTimeout(() => mostrarAcessoGerado(u, u.senha_provisoria_texto), 350);
  }, { sub: 'O Piatã gera uma senha provisória. No primeiro acesso a pessoa cria a própria senha.', ok: 'Gerar acesso', recarregar: location.hash === '#equipe' });
  if (setores.length) abrir(setores); else api('/setores').then((s) => { views._setores = s; abrir(s); });
}
async function gerarNovoAcesso(u) {
  const zerar = !!u.totp_ativo;
  if (!(await confirmar(`${u.nome} recebe uma senha provisória nova e sai de todos os aparelhos.${zerar ? ' A verificação em 2 etapas dela também é desligada (para o caso de ter perdido o celular).' : ''}`, { titulo: 'Gerar novo acesso?', ok: 'Gerar acesso' }))) return;
  const r = await api(`/usuarios/${u.id}/novo-acesso`, { method: 'POST', body: { zerar_2fa: zerar } });
  render(true);
  mostrarAcessoGerado(r, r.senha_provisoria_texto, 'Novo acesso gerado');
}
async function alternarAtivo(u) {
  if (u.ativo && !(await confirmar(`${u.nome} perde o acesso e sai de todos os aparelhos agora. O histórico dela continua.`, { titulo: 'Desativar acesso?', ok: 'Desativar', perigo: true }))) return;
  await api('/usuarios/' + u.id, { method: 'PUT', body: { ativo: !u.ativo } });
  EQUIPE = await api('/equipe'); toast(u.ativo ? 'Acesso desativado' : 'Acesso reativado'); render(true);
}
function menuPessoa(btn, i) {
  const u = views._us[i];
  abrirMenu(btn, [
    { t: 'Editar', ic: 'lapis', fn: () => editUsuario(u) },
    ...(u.id !== EU.id ? [{ t: 'Gerar novo acesso', ic: 'cadeado', fn: () => gerarNovoAcesso(u) }, '-',
      { t: u.ativo ? 'Desativar acesso' : 'Reativar acesso', ic: u.ativo ? 'desligar' : 'ok', perigo: !!u.ativo, fn: () => alternarAtivo(u) }] : []),
  ]);
}

// ---------------- Verificação em 2 etapas (perfil) ----------------
async function ativar2fa() {
  const senha = await pedir('Ativar verificação em 2 etapas', 'Confirme sua senha', { tipo: 'password', ok: 'Continuar' });
  if (!senha) return;
  const r = await api('/eu/2fa/iniciar', { method: 'POST', body: { senha } });
  const d = $('#dlg'); const f = $('#dlg-form');
  f.innerHTML = `<h3>Ativar verificação em 2 etapas</h3>
    <ol class="passos">
      <li><b>Adicione o Piatã no app autenticador</b> (Google Authenticator, Microsoft Authenticator, 1Password…). No celular, toque em <i>Abrir no app autenticador</i>.
        <div class="acts acts-col"><a class="btn" href="${esc(r.uri)}">${ic('cadeado')}Abrir no app autenticador</a></div></li>
      <li><b>Se o botão não abrir o app</b>, escolha “inserir chave” no app e cole esta chave:
        <div class="chave"><code class="num">${esc(r.segredo)}</code><button type="button" class="sm" onclick="copiarTexto('${esc(r.segredo.replace(/ /g, ''))}', 'Chave copiada')">${ic('copiar')}Copiar</button></div></li>
      <li><b>Digite o código de 6 dígitos</b> que o app mostra:
        <label class="sr" for="tf_cod">Código</label><input id="tf_cod" class="cod num" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="000000" required></li>
    </ol>
    <div class="acts"><span class="sp"></span><button value="cancel" type="button" formnovalidate>Cancelar</button><button class="pri" value="ok">Ativar</button></div>`;
  f.onsubmit = async (e) => {
    e.preventDefault(); const b = $('button.pri', f); b.disabled = true;
    try {
      const ok = await api('/eu/2fa/confirmar', { method: 'POST', body: { codigo: $('#tf_cod').value } });
      fecharDlg(d); EU.totp_ativo = 1;
      setTimeout(() => mostrarCodigos(ok.codigos), 350); render(true);
    } catch {} finally { b.disabled = false; }
  };
  d.classList.remove('largo'); if (!d.open) d.showModal();
}
function mostrarCodigos(codigos) {
  const d = $('#conf'); const f = $('#conf-form');
  f.innerHTML = `<h3>Guarde seus códigos de recuperação</h3>
    <p>Se perder o celular, cada código abaixo entra uma única vez no lugar do código do app. Eles só aparecem agora — salve num lugar seguro (gerenciador de senhas ou nota protegida).</p>
    <ul class="codigos num">${codigos.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
    <div class="acts"><button type="button" onclick="copiarTexto('${codigos.join('\\n')}', 'Códigos copiados')">${ic('copiar')}Copiar</button><span class="sp"></span><button value="ok" class="pri">Já guardei</button></div>`;
  f.onsubmit = (e) => { e.preventDefault(); fecharDlg(d); };
  d.showModal();
}
function desligar2fa() {
  form('Desligar verificação em 2 etapas', [
    { n: 'senha', l: 'Sua senha', t: 'password', req: 1, auto: 'current-password' },
    { n: 'codigo', l: 'Código do app (ou de recuperação)', req: 1, auto: 'one-time-code' }],
  async (d) => { await api('/eu/2fa/desligar', { method: 'POST', body: d }); EU.totp_ativo = 0; toast('Verificação em 2 etapas desligada'); },
  { ok: 'Desligar', sub: 'Sua conta volta a pedir só a senha.' });
}
/** Recomendação para admins sem 2 etapas (usa a linha de lista existente). */
const aviso2fa = () => (EU?.papel === 'admin' && !EU.totp_ativo
  ? `<a class="linha-bt rec-2fa" href="#conta">${ic('alerta')}<span><b>Proteja a conta de admin</b><span class="sub">Ative a verificação em 2 etapas: além da senha, um código do celular.</span></span>${ic('seta')}</a>` : '');

// ---------------- Aparelhos conectados ----------------
function aparelho(ua) {
  ua = ua || '';
  const so = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  const nav = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
  return [nav, so].filter(Boolean).join(' no ') || (ua ? 'Navegador' : 'Aparelho desconhecido');
}
function haQuanto(iso) {
  if (!iso) return '';
  const min = Math.round((Date.now() - new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso.replace(' ', 'T')).getTime()) / 60e3);
  if (min < 2) return 'agora'; if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60); if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24); return d === 1 ? 'ontem' : `há ${d} dias`;
}
const aparelhosHtml = (ss) => `<ul class="lista-simples">${ss.map((s) => `<li class="linha-bt">${ic('aparelho')}<span><b>${esc(aparelho(s.user_agent))}${s.atual ? ' ' + tag('ativa', 'Este aparelho') : ''}</b>
    <span class="sub">${s.atual ? 'em uso agora' : 'último uso ' + haQuanto(s.ultimo_uso || s.criado_em)} · entrou em ${dt(s.criado_em)}</span></span>
    ${s.atual ? '' : `<button type="button" class="sm" onclick="encerrarAparelho('${esc(s.id)}')">Encerrar</button>`}</li>`).join('')}</ul>
  ${ss.length > 1 ? `<div><button type="button" class="danger" onclick="encerrarOutros()">${ic('sair')}Sair de todos os outros</button></div>` : ''}`;
async function encerrarAparelho(sid) {
  if (!(await confirmar('Esse aparelho sai do Piatã e precisa entrar de novo.', { titulo: 'Encerrar sessão?', ok: 'Encerrar' }))) return;
  await api('/eu/sessoes/' + sid, { method: 'DELETE' }); toast('Sessão encerrada'); render(true);
}
async function encerrarOutros() {
  if (!(await confirmar('Todos os outros aparelhos saem do Piatã. Este continua conectado.', { titulo: 'Sair de todos os outros?', ok: 'Sair dos outros', perigo: true }))) return;
  const r = await api('/eu/sessoes/encerrar-outras', { method: 'POST', body: {} }); toast(`${r.encerradas} aparelho(s) desconectado(s)`); render(true);
}

// ---------------- Atividade (admin) ----------------
const ACAO = {
  login: 'entrou no Piatã', logout: 'saiu do Piatã', login_falha: 'tentativa de entrada recusada', senha_trocada: 'trocou a senha',
  acesso_criado: 'criou um acesso', acesso_resetado: 'gerou novo acesso', acesso_desativado: 'desativou um acesso', acesso_reativado: 'reativou um acesso',
  '2fa_ligado': 'ligou a verificação em 2 etapas', '2fa_desligado': 'desligou a verificação em 2 etapas', sessao_encerrada: 'encerrou sessões',
  cliente_criado: 'cadastrou um cliente', cliente_editado: 'editou um cliente', cliente_excluido: 'excluiu um cliente',
  fatura_paga: 'deu baixa numa fatura', fatura_cancelada: 'cancelou uma fatura', cobranca_enviada: 'enviou uma cobrança', cobranca_marcada: 'marcou cobrança como enviada',
  contrato_criado: 'criou um contrato', conta_paga: 'pagou uma conta',
  projeto_criado: 'criou um projeto', projeto_excluido: 'excluiu um projeto', cartao_criado: 'criou um cartão', cartao_movido: 'moveu um cartão', cartao_concluido: 'concluiu um cartão',
  proposta_criada: 'criou uma proposta', proposta_enviada: 'enviou uma proposta', proposta_ganha: 'ganhou uma proposta', proposta_perdida: 'marcou proposta como perdida',
  lead_criado: 'cadastrou um lead', lead_movido: 'moveu um lead no funil', marca_editada: 'editou a marca do cliente', marca_arquivo: 'enviou arquivo de marca',
};
const TIPO_ATIV = [['', 'Tudo'], ['acesso', 'Acesso'], ['clientes', 'Clientes'], ['financeiro', 'Financeiro'], ['projetos', 'Projetos'], ['comercial', 'Comercial']];
const ATIV = { usuario_id: '', setor_id: '', tipo: '', periodo: '7d' };
function filtroAtiv(k, v) { ATIV[k] = v; if (k === 'usuario_id' && v) ATIV.setor_id = ''; if (k === 'setor_id' && v) ATIV.usuario_id = ''; render(true); }
const ativPeriodo = (v) => filtroAtiv('periodo', v); const ativTipo = (v) => filtroAtiv('tipo', v);
function diaRotulo(d) {
  if (d === hoje()) return 'Hoje'; if (d === somarDias(hoje(), -1)) return 'Ontem';
  const s = new Date(d + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return s[0].toUpperCase() + s.slice(1);
}

Object.assign(views, {
  async atividade() {
    const q = new URLSearchParams(Object.entries(ATIV).filter(([, v]) => v)).toString();
    const [r, setores, pessoas] = await Promise.all([api('/atividades?' + q), api('/setores'), api('/usuarios')]);
    const porDia = {}; for (const a of r.itens) (porDia[a.criado_em.slice(0, 10)] ||= []).push(a);
    const opt = (l, atual) => l.map(([v, t]) => `<option value="${v}" ${String(v) === String(atual) ? 'selected' : ''}>${esc(t)}</option>`).join('');
    const filtros = `<div class="filtros-ativ">
      <label>Pessoa<select onchange="filtroAtiv('usuario_id', this.value)">${opt([['', 'Todas'], ...pessoas.map((u) => [u.id, u.nome])], ATIV.usuario_id)}</select></label>
      <label>Setor<select onchange="filtroAtiv('setor_id', this.value)">${opt([['', 'Todos'], ...setores.map((s) => [s.id, s.nome])], ATIV.setor_id)}</select></label>
      ${seg([['hoje', 'Hoje'], ['7d', '7 dias'], ['30d', '30 dias']], ATIV.periodo, 'ativPeriodo', 'Período')}
      ${seg(TIPO_ATIV, ATIV.tipo, 'ativTipo', 'Tipo')}</div>`;
    const item = (a) => {
      const u = a.usuario_id ? { id: a.usuario_id, nome: a.usuario_nome } : null;
      return `<li class="linha-bt ativ ${a.acao === 'login_falha' ? 'falha' : ''}">${u ? avatar(u) : `<span class="av" data-t="0" aria-hidden="true">${ic('alerta')}</span>`}
        <span><span class="ativ-t"><b>${esc(u ? primeiroNome(u.nome) : 'Alguém')}</b> ${esc(ACAO[a.acao] || a.acao.replace(/_/g, ' '))}</span>${a.resumo && !(a.acao === 'login' && a.resumo === 'senha') ? `<span class="sub">${esc(a.resumo)}</span>` : ''}</span>
        <time class="num" datetime="${esc(a.criado_em)}">${esc(a.criado_em.slice(11, 16))}</time></li>`;
    };
    const dias = Object.keys(porDia);
    return cab('Atividade', 'O que a equipe fez no Piatã. Fica guardado por 180 dias.') + filtros +
      (dias.length ? dias.map((d) => secao(diaRotulo(d), `<span class="muted">${porDia[d].length} ${porDia[d].length === 1 ? 'ação' : 'ações'}</span>`) + `<ul class="lista-simples">${porDia[d].map(item).join('')}</ul>`).join('')
        : `<div class="vazio-bloco">${ic('vazio')}Nada registrado com esses filtros.</div>`);
  },
});
