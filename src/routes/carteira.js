import express from 'express';
import { registrar } from '../seguranca.js';
import { tx } from '../db.js';
import { getConfig, setConfig } from '../db.js';
import { normalizarTelefone, primeiroVencimento, parseCSV, hoje, diffDias } from '../util.js';
import { gerarFaturas, pendentesDeEnvio, rodarCobranca, montarMensagem, registrarEnvio } from '../cobranca.js';

/** Os 6 meses (YYYY-MM) terminando no mês de `ref`. */
export function meses6(ref) {
  const [y, m] = ref.split('-').map(Number);
  return Array.from({ length: 6 }, (_, i) => { const d = new Date(y, m - 1 - (5 - i), 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
}
/** Marca da agência (pública: aparece no login). */
export async function marca(db) {
  return { nome: await getConfig(db, 'agencia_nome') || '', cor: await getConfig(db, 'agencia_cor') || '#2340F5', logo: await getConfig(db, 'agencia_logo') || '' };
}

const linkWhats = (tel, texto) => `https://wa.me/${tel}?text=${encodeURIComponent(texto)}`;

export function criarApi(db, wa) {
  const r = express.Router();
  const resumoFatura = async (fid) => { const f = (await db.prepare('SELECT f.descricao, f.valor, c.nome FROM faturas f JOIN clientes c ON c.id=f.cliente_id WHERE f.id=?').get(fid)); return f && `${f.nome} · ${f.descricao} · R$ ${Number(f.valor).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`; };
  const erro = (res, status, msg) => res.status(status).json({ erro: msg });
  const num = (v) => (v === '' || v == null ? null : Number(String(v).replace(',', '.')));

  // Carteira (clientes, serviços, contratos, faturas, régua de cobrança). Montado só para admin/financeiro.
  // ---------- Dashboard ----------
  r.get('/dashboard', async (req, res) => {
    const h = hoje();
    const um = async (sql, ...p) => (await db.prepare(sql).get(...p));
    res.json({
      clientes: (await um('SELECT COUNT(*) n FROM clientes WHERE ativo=1')).n,
      assinaturas: (await um(`SELECT COUNT(*) n FROM assinaturas WHERE status='ativa'`)).n,
      mrr: (await um(`SELECT COALESCE(SUM(COALESCE(a.valor,p.valor) / CASE p.ciclo WHEN 'trimestral' THEN 3 WHEN 'semestral' THEN 6 WHEN 'anual' THEN 12 ELSE 1 END),0) v
        FROM assinaturas a JOIN planos p ON p.id=a.plano_id WHERE a.status='ativa'`)).v,
      a_receber: await um(`SELECT COUNT(*) n, COALESCE(SUM(valor),0) v FROM faturas WHERE status='pendente' AND vencimento >= ?`, h),
      vencidas: await um(`SELECT COUNT(*) n, COALESCE(SUM(valor),0) v FROM faturas WHERE status='pendente' AND vencimento < ?`, h),
      recebido_mes: (await um(`SELECT COALESCE(SUM(valor),0) v FROM faturas WHERE status='paga' AND substr(pago_em,1,7)=?`, h.slice(0, 7))).v,
      // previsto = faturas do mês + contratos ativos que ainda vão gerar fatura neste mês
      previsto_mes: (await um(`SELECT COALESCE(SUM(valor),0) v FROM faturas WHERE status<>'cancelada' AND substr(vencimento,1,7)=?`, h.slice(0, 7))).v
        + (await um(`SELECT COALESCE(SUM(COALESCE(a.valor,p.valor)),0) v FROM assinaturas a JOIN planos p ON p.id=a.plano_id
          WHERE a.status='ativa' AND substr(a.proximo_vencimento,1,7)=? AND (a.fim IS NULL OR a.proximo_vencimento <= a.fim)`, h.slice(0, 7))).v,
      inadimplentes: (await um(`SELECT COUNT(DISTINCT cliente_id) n FROM faturas WHERE status='pendente' AND vencimento < ?`, h)).n,
      receita_meses: await Promise.all(meses6(h).map(async (m) => ({ mes: m, v: (await um(`SELECT COALESCE(SUM(valor),0) v FROM faturas WHERE status='paga' AND substr(pago_em,1,7)=?`, m)).v }))),
      ranking: (await db.prepare(`SELECT c.id, c.nome, c.segmento, COUNT(a.id) contratos,
          SUM(COALESCE(a.valor,p.valor) / CASE p.ciclo WHEN 'trimestral' THEN 3 WHEN 'semestral' THEN 6 WHEN 'anual' THEN 12 ELSE 1 END) mrr
        FROM assinaturas a JOIN planos p ON p.id=a.plano_id JOIN clientes c ON c.id=a.cliente_id
        WHERE a.status='ativa' GROUP BY c.id ORDER BY mrr DESC LIMIT 6`).all()),
      mensagens_hoje: (await um(`SELECT COUNT(*) n FROM mensagens WHERE status='enviada' AND substr(enviado_em,1,10)=?`, h)).n,
      proximas: (await db.prepare(`SELECT f.*, c.nome cliente_nome, c.contato FROM faturas f JOIN clientes c ON c.id=f.cliente_id
        WHERE f.status='pendente' ORDER BY f.vencimento LIMIT 10`).all()),
      whatsapp: wa.status(),
    });
  });

  // ---------- Clientes ----------
  // Cliente = conta de empresa: nome (fantasia), documento (CNPJ/CPF), contato + telefone (WhatsApp cobrado),
  // email (financeiro), segmento, tags (texto separado por vírgula), observações.
  r.get('/clientes', async (req, res) => {
    const q = `%${req.query.q || ''}%`;
    res.json(await db.prepare(`SELECT c.*,
      (SELECT COUNT(*) FROM assinaturas a WHERE a.cliente_id=c.id AND a.status='ativa') assinaturas_ativas,
      (SELECT COALESCE(SUM(valor),0) FROM faturas f WHERE f.cliente_id=c.id AND f.status='pendente' AND f.vencimento < date('now','localtime')) em_atraso,
      (SELECT COALESCE(SUM(COALESCE(a.valor,p.valor) / CASE p.ciclo WHEN 'trimestral' THEN 3 WHEN 'semestral' THEN 6 WHEN 'anual' THEN 12 ELSE 1 END),0)
        FROM assinaturas a JOIN planos p ON p.id=a.plano_id WHERE a.cliente_id=c.id AND a.status='ativa') mrr
      FROM clientes c WHERE c.nome LIKE ? OR c.telefone LIKE ? OR COALESCE(c.email,'') LIKE ? OR COALESCE(c.documento,'') LIKE ?
        OR COALESCE(c.contato,'') LIKE ? OR COALESCE(c.segmento,'') LIKE ? OR COALESCE(c.tags,'') LIKE ?
      ORDER BY c.nome`).all(q, q, q, q, q, q, q));
  });
  r.get('/clientes/:id', async (req, res) => {
    const c = (await db.prepare('SELECT * FROM clientes WHERE id=?').get(req.params.id));
    if (!c) return erro(res, 404, 'Cliente não encontrado');
    c.assinaturas = (await db.prepare(`SELECT a.*, COALESCE(NULLIF(a.descricao,''), p.nome) plano, p.nome servico, p.ciclo, COALESCE(a.valor,p.valor) valor_final FROM assinaturas a JOIN planos p ON p.id=a.plano_id WHERE a.cliente_id=?`).all(c.id));
    c.faturas = (await db.prepare('SELECT * FROM faturas WHERE cliente_id=? ORDER BY vencimento DESC').all(c.id));
    c.mensagens = (await db.prepare('SELECT * FROM mensagens WHERE cliente_id=? ORDER BY id DESC LIMIT 50').all(c.id));
    res.json(c);
  });
  const salvarCliente = async (b, id) => {
    const telefone = normalizarTelefone(b.telefone);
    if (!b.nome?.trim() || !telefone) throw new Error('Nome e telefone são obrigatórios');
    const t = (x) => (x == null || String(x).trim() === '' ? null : String(x).trim());
    const tags = Array.isArray(b.tags) ? b.tags.join(', ') : b.tags;
    const v = [b.nome.trim(), telefone, t(b.email), t(b.documento), t(b.observacoes), b.ativo === false || b.ativo === 0 ? 0 : 1, t(b.contato), t(b.segmento), t(tags)];
    if (id) { (await db.prepare('UPDATE clientes SET nome=?, telefone=?, email=?, documento=?, observacoes=?, ativo=?, contato=?, segmento=?, tags=? WHERE id=?').run(...v, id)); return Number(id); }
    return Number((await db.prepare('INSERT INTO clientes (nome, telefone, email, documento, observacoes, ativo, contato, segmento, tags) VALUES (?,?,?,?,?,?,?,?,?)').run(...v)).lastInsertRowid);
  };
  r.post('/clientes', async (req, res) => { try { const cid = await salvarCliente(req.body); await registrar(db, req, 'cliente_criado', 'cliente', cid, req.body.nome); res.status(201).json({ id: cid }); } catch (e) { erro(res, 400, e.message); } });
  r.put('/clientes/:id', async (req, res) => { try { const cid = await salvarCliente(req.body, req.params.id); await registrar(db, req, 'cliente_editado', 'cliente', cid, req.body.nome); res.json({ id: cid }); } catch (e) { erro(res, 400, e.message); } });
  r.delete('/clientes/:id', async (req, res) => { const n = (await db.prepare('SELECT nome n FROM clientes WHERE id=?').get(req.params.id))?.n; (await db.prepare('DELETE FROM clientes WHERE id=?').run(req.params.id)); if (n) await registrar(db, req, 'cliente_excluido', 'cliente', req.params.id, n); res.json({ ok: true }); });

  /**
   * Importação em lote (CSV ou JSON). Aceita colunas:
   * nome, telefone, email, documento, id_externo, observacoes,
   * e opcionalmente plano, valor, dia_vencimento → cria a assinatura.
   * Upsert por (origem, id_externo) — pode ser chamado repetidamente pelo outro sistema.
   */
  r.post('/clientes/importar', async (req, res) => {
    const origem = req.body.origem || 'importacao';
    let linhas = req.body.clientes;
    if (typeof req.body.csv === 'string') linhas = parseCSV(req.body.csv);
    if (!Array.isArray(linhas)) return erro(res, 400, 'Envie "csv" (texto) ou "clientes" (array)');
    const resultado = { criados: 0, atualizados: 0, assinaturas: 0, erros: [] };
    const planoPorNome = db.prepare('SELECT * FROM planos WHERE lower(nome)=lower(?)');
    await tx(db, async () => {
      for (const [i, l] of linhas.entries()) {
        const nome = l.empresa || l.nome || l.name || l.cliente;
        const contato = l.contato || l.responsavel || null;
        const telefone = normalizarTelefone(l.telefone || l.celular || l.whatsapp || l.phone);
        if (!nome || !telefone) { resultado.erros.push({ linha: i + 2, erro: 'nome/telefone ausente' }); continue; }
        const idExt = l.id_externo || l.id || l.codigo || null;
        const existente = idExt ? (await db.prepare('SELECT id FROM clientes WHERE origem=? AND id_externo=?').get(origem, String(idExt)))
          : (await db.prepare('SELECT id FROM clientes WHERE telefone=?').get(telefone));
        let id;
        if (existente) {
          await db.prepare('UPDATE clientes SET nome=?, telefone=?, email=COALESCE(?,email), documento=COALESCE(?,documento), contato=COALESCE(?,contato), segmento=COALESCE(?,segmento), tags=COALESCE(?,tags) WHERE id=?')
            .run(nome, telefone, l.email || null, l.documento || l.cpf || l.cnpj || null, contato, l.segmento || null, l.tags || null, existente.id);
          id = existente.id; resultado.atualizados++;
        } else {
          id = Number((await db.prepare('INSERT INTO clientes (nome, telefone, email, documento, observacoes, origem, id_externo, contato, segmento, tags) VALUES (?,?,?,?,?,?,?,?,?,?)')
            .run(nome, telefone, l.email || null, l.documento || l.cpf || l.cnpj || null, l.observacoes || null, origem, idExt ? String(idExt) : null, contato, l.segmento || null, l.tags || null)).lastInsertRowid);
          resultado.criados++;
        }
        l.plano ||= l.servico;
        if (l.plano && l.dia_vencimento) {
          let plano = await planoPorNome.get(l.plano);
          if (!plano) {
            const pid = (await db.prepare('INSERT INTO planos (nome, valor, ciclo) VALUES (?,?,?)').run(l.plano, num(l.valor) || 0, l.ciclo || 'mensal')).lastInsertRowid;
            plano = { id: Number(pid) };
          }
          const ja = (await db.prepare(`SELECT 1 FROM assinaturas WHERE cliente_id=? AND plano_id=? AND status<>'cancelada'`).get(id, plano.id));
          if (!ja) {
            const dia = Math.min(31, Math.max(1, Number(l.dia_vencimento)));
            await db.prepare('INSERT INTO assinaturas (cliente_id, plano_id, valor, dia_vencimento, proximo_vencimento) VALUES (?,?,?,?,?)')
              .run(id, plano.id, num(l.valor), dia, l.proximo_vencimento || primeiroVencimento(dia));
            resultado.assinaturas++;
          }
        }
      }
    });
    res.json(resultado);
  });

  // ---------- Planos ----------
  r.get('/planos', async (req, res) => res.json(await db.prepare(`SELECT p.*, (SELECT COUNT(*) FROM assinaturas a WHERE a.plano_id=p.id AND a.status='ativa') assinantes FROM planos p ORDER BY nome`).all()));
  r.post('/planos', async (req, res) => {
    const b = req.body; if (!b.nome || num(b.valor) == null) return erro(res, 400, 'Nome e valor obrigatórios');
    res.status(201).json({ id: Number((await db.prepare('INSERT INTO planos (nome, valor, ciclo, descricao) VALUES (?,?,?,?)').run(b.nome, num(b.valor), b.ciclo || 'mensal', b.descricao || null)).lastInsertRowid) });
  });
  r.put('/planos/:id', async (req, res) => {
    const b = req.body;
    (await db.prepare('UPDATE planos SET nome=?, valor=?, ciclo=?, descricao=?, ativo=? WHERE id=?').run(b.nome, num(b.valor), b.ciclo || 'mensal', b.descricao || null, b.ativo === false ? 0 : 1, req.params.id));
    res.json({ ok: true });
  });
  r.delete('/planos/:id', async (req, res) => {
    try { (await db.prepare('DELETE FROM planos WHERE id=?').run(req.params.id)); res.json({ ok: true }); }
    catch { erro(res, 409, 'Plano possui assinaturas; desative-o em vez de excluir'); }
  });

  // ---------- Assinaturas ----------
  r.get('/assinaturas', async (req, res) => {
    res.json(await db.prepare(`SELECT a.*, c.nome cliente_nome, c.telefone, COALESCE(NULLIF(a.descricao,''), p.nome) plano, p.nome servico, p.ciclo, COALESCE(a.valor,p.valor) valor_final
      FROM assinaturas a JOIN clientes c ON c.id=a.cliente_id JOIN planos p ON p.id=a.plano_id
      WHERE (? = '' OR a.status = ?) ORDER BY a.proximo_vencimento`).all(req.query.status || '', req.query.status || ''));
  });
  r.post('/assinaturas', async (req, res) => {
    const b = req.body; const dia = Number(b.dia_vencimento);
    if (!b.cliente_id || !b.plano_id || !(dia >= 1 && dia <= 31)) return erro(res, 400, 'Cliente, plano e dia de vencimento (1-31) obrigatórios');
    const id = (await db.prepare('INSERT INTO assinaturas (cliente_id, plano_id, valor, dia_vencimento, proximo_vencimento, cobranca_automatica, descricao, inicio, fim) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(b.cliente_id, b.plano_id, num(b.valor), dia, b.proximo_vencimento || primeiroVencimento(dia), b.cobranca_automatica === false ? 0 : 1,
        b.descricao || null, b.inicio || hoje(), b.fim || null)).lastInsertRowid;
    await gerarFaturas(db);
    await registrar(db, req, 'contrato_criado', 'contrato', id, (await db.prepare('SELECT nome n FROM clientes WHERE id=?').get(b.cliente_id))?.n);
    res.status(201).json({ id: Number(id) });
  });
  r.put('/assinaturas/:id', async (req, res) => {
    const b = req.body; const a = (await db.prepare('SELECT * FROM assinaturas WHERE id=?').get(req.params.id));
    if (!a) return erro(res, 404, 'Assinatura não encontrada');
    const opc = (k) => (b[k] !== undefined ? (b[k] || null) : a[k]);
    (await db.prepare('UPDATE assinaturas SET plano_id=?, valor=?, dia_vencimento=?, proximo_vencimento=?, status=?, cobranca_automatica=?, descricao=?, inicio=?, fim=? WHERE id=?').run(
      b.plano_id ?? a.plano_id, b.valor !== undefined ? num(b.valor) : a.valor, b.dia_vencimento ?? a.dia_vencimento,
      b.proximo_vencimento ?? a.proximo_vencimento, b.status ?? a.status,
      b.cobranca_automatica === undefined ? a.cobranca_automatica : (b.cobranca_automatica ? 1 : 0), opc('descricao'), opc('inicio'), opc('fim'), a.id));
    if ((b.status ?? a.status) === 'cancelada') (await db.prepare(`UPDATE faturas SET status='cancelada' WHERE assinatura_id=? AND status='pendente' AND vencimento >= date('now','localtime')`).run(a.id));
    res.json({ ok: true });
  });
  r.delete('/assinaturas/:id', async (req, res) => { (await db.prepare('DELETE FROM assinaturas WHERE id=?').run(req.params.id)); res.json({ ok: true }); });

  // ---------- Faturas ----------
  r.get('/faturas', async (req, res) => {
    const st = req.query.status || ''; const h = hoje();
    const where = st === 'vencida' ? `f.status='pendente' AND f.vencimento < '${h}'` : st ? 'f.status = ?' : '1=1';
    const params = st && st !== 'vencida' ? [st] : [];
    res.json(await db.prepare(`SELECT f.*, c.nome cliente_nome, c.contato, c.telefone,
      (SELECT COUNT(*) FROM mensagens m WHERE m.fatura_id=f.id AND m.status='enviada') lembretes
      FROM faturas f JOIN clientes c ON c.id=f.cliente_id WHERE ${where} ORDER BY f.vencimento DESC LIMIT 500`).all(...params));
  });
  r.post('/faturas', async (req, res) => {
    const b = req.body; if (!b.cliente_id || num(b.valor) == null || !b.vencimento) return erro(res, 400, 'Cliente, valor e vencimento obrigatórios');
    res.status(201).json({ id: Number((await db.prepare('INSERT INTO faturas (cliente_id, descricao, valor, vencimento) VALUES (?,?,?,?)').run(b.cliente_id, b.descricao || 'Cobrança avulsa', num(b.valor), b.vencimento)).lastInsertRowid) });
  });
  r.post('/faturas/:id/pagar', async (req, res) => {
    (await db.prepare(`UPDATE faturas SET status='paga', pago_em=? WHERE id=?`).run(req.body?.pago_em || hoje(), req.params.id));
    await registrar(db, req, 'fatura_paga', 'fatura', req.params.id, await resumoFatura(req.params.id)); res.json({ ok: true });
  });
  r.post('/faturas/:id/reabrir', async (req, res) => { (await db.prepare(`UPDATE faturas SET status='pendente', pago_em=NULL WHERE id=?`).run(req.params.id)); res.json({ ok: true }); });
  r.post('/faturas/:id/cancelar', async (req, res) => { (await db.prepare(`UPDATE faturas SET status='cancelada' WHERE id=?`).run(req.params.id)); await registrar(db, req, 'fatura_cancelada', 'fatura', req.params.id, await resumoFatura(req.params.id)); res.json({ ok: true }); });
  r.post('/faturas/:id/cobrar', async (req, res) => {
    const f = (await db.prepare('SELECT f.*, c.nome cliente_nome, c.contato, c.telefone FROM faturas f JOIN clientes c ON c.id=f.cliente_id WHERE f.id=?').get(req.params.id));
    if (!f) return erro(res, 404, 'Fatura não encontrada');
    const regua = JSON.parse(await getConfig(db, 'regua'));
    const dias = diffDias(hoje(), f.vencimento);
    const modelo = req.body?.texto || (regua.find((r) => r.gatilho === (dias > 0 ? 'depois_2' : dias === 0 ? 'no_dia' : 'antes_3')) || regua[0]).texto;
    const texto = await montarMensagem(db, f, modelo);
    const r2 = await registrarEnvio(db, wa.enviar, { fatura: f, cliente: f.cliente_id, gatilho: 'manual', texto, telefone: f.telefone });
    if (r2.ok) await registrar(db, req, 'cobranca_enviada', 'cobranca', f.id, await resumoFatura(f.id));
    r2.ok ? res.json({ ok: true, texto }) : erro(res, 502, r2.erro);
  });

  /** Texto pronto da cobrança + link do WhatsApp, para copiar/enviar manualmente pelo celular. */
  r.get('/faturas/:id/mensagem', async (req, res) => {
    const f = (await db.prepare('SELECT f.*, c.nome cliente_nome, c.contato, c.telefone FROM faturas f JOIN clientes c ON c.id=f.cliente_id WHERE f.id=?').get(req.params.id));
    if (!f) return erro(res, 404, 'Fatura não encontrada');
    const regua = JSON.parse(await getConfig(db, 'regua'));
    const dias = diffDias(hoje(), f.vencimento);
    const etapa = regua.filter((x) => x.dias <= dias).sort((a, b) => b.dias - a.dias)[0] || regua[0];
    const texto = await montarMensagem(db, f, etapa.texto);
    res.json({ fatura_id: f.id, gatilho: etapa.gatilho, telefone: f.telefone, texto, link: linkWhats(f.telefone, texto) });
  });
  /** Registra que a mensagem foi enviada à mão (não será repetida pela régua). */
  r.post('/faturas/:id/marcar-enviada', async (req, res) => {
    const f = (await db.prepare('SELECT * FROM faturas WHERE id=?').get(req.params.id));
    if (!f) return erro(res, 404, 'Fatura não encontrada');
    const c = (await db.prepare('SELECT telefone FROM clientes WHERE id=?').get(f.cliente_id));
    const gatilho = req.body?.gatilho || 'manual';
    await db.prepare(`INSERT OR IGNORE INTO mensagens (fatura_id, cliente_id, gatilho, telefone, texto, status) VALUES (?,?,?,?,?, 'enviada')`)
      .run(f.id, f.cliente_id, gatilho, c.telefone, req.body?.texto || '(enviada manualmente)');
    await registrar(db, req, 'cobranca_marcada', 'cobranca', f.id, await resumoFatura(f.id));
    res.json({ ok: true });
  });

  // ---------- Mensagens / cobrança ----------
  r.get('/mensagens', async (req, res) => res.json(await db.prepare(`SELECT m.*, c.nome cliente_nome FROM mensagens m LEFT JOIN clientes c ON c.id=m.cliente_id ORDER BY m.id DESC LIMIT 300`).all()));
  r.post('/mensagens', async (req, res) => {
    const { cliente_id, texto } = req.body; const c = (await db.prepare('SELECT * FROM clientes WHERE id=?').get(cliente_id));
    if (!c || !texto) return erro(res, 400, 'Cliente e texto obrigatórios');
    const r2 = await registrarEnvio(db, wa.enviar, { cliente: c.id, gatilho: 'manual', texto, telefone: c.telefone });
    r2.ok ? res.json({ ok: true }) : erro(res, 502, r2.erro);
  });
  r.get('/cobranca/previa', async (req, res) => {
    await gerarFaturas(db);
    res.json((await pendentesDeEnvio(db, req.query.data || hoje())).map((x) => ({ link: linkWhats(x.fatura.telefone, x.texto), fatura_id: x.fatura.id, cliente: x.fatura.cliente_nome, contato: x.fatura.contato, valor: x.fatura.valor, vencimento: x.fatura.vencimento, descricao: x.fatura.descricao, telefone: x.fatura.telefone, gatilho: x.gatilho, texto: x.texto })));
  });
  r.post('/cobranca/executar', async (req, res) => {
    if (wa.status().status !== 'conectado') return erro(res, 409, 'Conecte o WhatsApp antes');
    res.json(await rodarCobranca(db, wa.enviar));
  });

  // ---------- Configurações ----------
  const CHAVES = ['regua', 'pagamento', 'horario_envio', 'dias_gerar_fatura', 'agencia_nome', 'agencia_cor', 'agencia_logo', 'caixa_inicial'];
  r.get('/config', async (req, res) => {
    const out = {};
    for (const k of CHAVES) { const v = await getConfig(db, k); out[k] = k === 'regua' ? JSON.parse(v) : v; }
    res.json(out);
  });
  r.put('/config', async (req, res) => {
    const logo = req.body.agencia_logo;
    if (logo && !/^data:image\/(png|jpe?g|webp|svg\+xml|gif);base64,/.test(logo)) return erro(res, 400, 'Logo deve ser uma imagem');
    if (logo && logo.length > 700000) return erro(res, 400, 'Logo muito grande (máx. ~500 KB)');
    if (req.body.agencia_cor !== undefined && !/^#[0-9a-f]{6}$/i.test(req.body.agencia_cor)) return erro(res, 400, 'Cor inválida');
    for (const k of CHAVES) if (req.body[k] !== undefined) await setConfig(db, k, k === 'regua' ? JSON.stringify(req.body[k]) : req.body[k]);
    await wa.reagendar?.(); res.json({ ok: true });
  });

  // ---------- WhatsApp ----------
  r.get('/whatsapp', (req, res) => res.json(wa.status()));
  r.post('/whatsapp/conectar', async (req, res) => { await wa.conectar(); res.json(wa.status()); });
  r.post('/whatsapp/desconectar', async (req, res) => { await wa.desconectar(); res.json(wa.status()); });

  return r;
}
