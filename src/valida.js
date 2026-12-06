/** Validação de entrada — lança ErroEntrada (vira HTTP 400). */
export class ErroEntrada extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

export const txt = (v, { obrig = false, max = 2000, nome = 'Campo' } = {}) => {
  const s = v == null ? '' : String(v).trim();
  if (obrig && !s) throw new ErroEntrada(`${nome} é obrigatório`);
  if (s.length > max) throw new ErroEntrada(`${nome} muito longo (máx. ${max})`);
  return s || null;
};
export const numero = (v, { obrig = false, min = -Infinity, max = Infinity, nome = 'Valor' } = {}) => {
  if (v === '' || v == null) { if (obrig) throw new ErroEntrada(`${nome} é obrigatório`); return null; }
  const n = typeof v === 'number' ? v : Number(String(v).replace(/\./g, (m, i, s) => (s.includes(',') ? '' : m)).replace(',', '.'));
  if (!Number.isFinite(n) || n < min || n > max) throw new ErroEntrada(`${nome} inválido`);
  return n;
};
export const data = (v, { obrig = false, nome = 'Data' } = {}) => {
  if (!v) { if (obrig) throw new ErroEntrada(`${nome} é obrigatória`); return null; }
  const s = String(v).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) throw new ErroEntrada(`${nome} inválida`);
  return s;
};
export const mes = (v) => {
  if (!/^\d{4}-\d{2}$/.test(String(v || ''))) throw new ErroEntrada('Mês inválido (AAAA-MM)');
  return String(v);
};
export const opcao = (v, lista, { padrao, nome = 'Opção' } = {}) => {
  if (v == null || v === '') { if (padrao !== undefined) return padrao; throw new ErroEntrada(`${nome} é obrigatório`); }
  if (!lista.includes(v)) throw new ErroEntrada(`${nome} inválido`);
  return v;
};
export const id = (v, nome = 'id') => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ErroEntrada(`${nome} inválido`);
  return n;
};
export const idOpc = (v, nome) => (v == null || v === '' ? null : id(v, nome));
export const bool = (v) => v === true || v === 1 || v === '1' || v === 'true';
export const email = (v) => {
  const s = txt(v, { obrig: true, max: 160, nome: 'E-mail' }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw new ErroEntrada('E-mail inválido');
  return s;
};

/** Envolve handler: erros de validação viram 400; o resto, 500. */
export const h = (fn) => async (req, res, next) => {
  try { await fn(req, res, next); } catch (e) {
    if (e instanceof ErroEntrada) return res.status(e.status).json({ erro: e.message });
    if (e.code === '23505' || /UNIQUE constraint/.test(e.message)) return res.status(409).json({ erro: 'Já existe um registro com esses dados' });
    if (e.code === '23503' || /FOREIGN KEY/.test(e.message)) return res.status(400).json({ erro: 'Referência inválida' });
    next(e);
  }
};
export const slug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
