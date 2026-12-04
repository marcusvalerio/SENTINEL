// Módulos do Piatã Atende ligáveis/desligáveis (feature flags no servidor).
// O que duplica o Piatã ERP ou não se aplica ao estúdio vem desligado, mas o código continua
// no projeto e pode ser religado em `settings.modules` (PUT /api/settings/modules) ou pela
// variável ATENDE_MODULES (ex.: "financeiro,propostas" liga; "-pix" desliga).
import { getSetting, setSetting } from './db.mjs';

export const MODULE_DEFS = {
  inbox: { label: 'Conversas', default: true },
  respostas: { label: 'Respostas automáticas', default: true },
  ia: { label: 'IA (Consulta e agentes)', default: true },
  catalogo: { label: 'Catálogo', default: true },
  pix: { label: 'Pix', default: true },
  agenda: { label: 'Agenda', default: true },
  contatos: { label: 'Contatos', default: true },
  funil: { label: 'Funil simples', default: true },
  conexoes: { label: 'Conexões', default: true },
  fluxograma: { label: 'Fluxograma', default: true },
  painel: { label: 'Painel geral (métricas financeiras)', default: false },
  operacao: { label: 'Sua Operação (sala ao vivo)', default: false },
  financeiro: { label: 'Financeiro, despesas e contas', default: false },
  propostas: { label: 'Propostas', default: false },
  estoque: { label: 'Estoque e fornecedores', default: false },
  rastreamento: { label: 'Rastreamento de anúncios', default: false },
  pedagio: { label: 'Pedágio', default: false },
  nichos: { label: 'Pacotes de nicho', default: false },
};

// Rotas da API que só existem para módulos desligáveis. Com o módulo desligado, respondem 404.
const MODULE_ROUTE_PREFIXES = {
  propostas: ['/api/proposals', '/api/doc-templates', '/api/documents'],
  rastreamento: ['/api/tracking', '/t/', '/r/'],
  estoque: ['/api/suppliers'],
  financeiro: ['/api/expenses'],
  nichos: ['/api/packs'],
};

function envOverrides() {
  const out = {};
  for (const raw of String(process.env.ATENDE_MODULES || '').split(/[\s,]+/)) {
    const t = raw.trim().toLowerCase();
    if (!t) continue;
    const off = t.startsWith('-');
    const id = t.replace(/^[+-]/, '');
    if (MODULE_DEFS[id]) out[id] = !off;
  }
  return out;
}

export function getModules() {
  const saved = getSetting('modules', {}) || {};
  const out = {};
  for (const [id, def] of Object.entries(MODULE_DEFS)) {
    out[id] = typeof saved[id] === 'boolean' ? saved[id] : def.default;
  }
  return { ...out, ...envOverrides() };
}

export function isModuleEnabled(id) {
  return getModules()[id] !== false;
}

export function moduleGuardMiddleware(req, res, next) {
  const p = req.path.toLowerCase();
  for (const [id, prefixes] of Object.entries(MODULE_ROUTE_PREFIXES)) {
    if (prefixes.some((pre) => p === pre || p.startsWith(pre.endsWith('/') ? pre : pre + '/')) && !isModuleEnabled(id)) {
      return res.status(404).json({ error: `Módulo "${MODULE_DEFS[id].label}" desativado neste Atende.`, code: 'MODULE_DISABLED', module: id });
    }
  }
  return next();
}

export function registerModuleRoutes(app) {
  app.get('/api/settings/modules', (_req, res) => {
    res.json({
      ok: true,
      modules: getModules(),
      defs: Object.fromEntries(Object.entries(MODULE_DEFS).map(([id, d]) => [id, { label: d.label, default: d.default }])),
    });
  });
  app.put('/api/settings/modules', (req, res) => {
    if (req.authUser?.role !== 'admin') return res.status(403).json({ error: 'Só o administrador muda os módulos.' });
    const incoming = req.body?.modules || {};
    const saved = { ...(getSetting('modules', {}) || {}) };
    for (const [id, val] of Object.entries(incoming)) {
      if (MODULE_DEFS[id] && typeof val === 'boolean') saved[id] = val;
    }
    setSetting('modules', saved);
    res.json({ ok: true, modules: getModules() });
  });
}
