// Datas em YYYY-MM-DD, sempre no fuso local.
export function hoje(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function parseData(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export function diffDias(a, b) { return Math.round((parseData(a) - parseData(b)) / 86400000); }
export function addDias(s, n) { const d = parseData(s); d.setDate(d.getDate() + n); return hoje(d); }

const MESES = { mensal: 1, trimestral: 3, semestral: 6, anual: 12 };
/** Próximo vencimento após `data`, respeitando o dia fixo (ajusta para o último dia do mês). */
export function avancarCiclo(data, ciclo, dia) {
  const d = parseData(data);
  const alvo = new Date(d.getFullYear(), d.getMonth() + (MESES[ciclo] || 1), 1);
  const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  alvo.setDate(Math.min(dia, ultimo));
  return hoje(alvo);
}
/** Primeiro vencimento >= hoje para um dia do mês. */
export function primeiroVencimento(dia, ref = hoje()) {
  const d = parseData(ref);
  for (let i = 0; i < 2; i++) {
    const m = new Date(d.getFullYear(), d.getMonth() + i, 1);
    const ultimo = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    m.setDate(Math.min(dia, ultimo));
    if (hoje(m) >= ref) return hoje(m);
  }
}

export function brl(v) { return Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
export function dataBR(s) { const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; }

/** Normaliza telefone para formato internacional só com dígitos (assume Brasil se faltar DDI). */
export function normalizarTelefone(t) {
  let n = String(t || '').replace(/\D/g, '');
  if (!n) return '';
  n = n.replace(/^0+/, '');
  if (n.length === 10 || n.length === 11) n = '55' + n;
  return n;
}

export function preencher(texto, vars) {
  return texto.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
}

/** Parser CSV simples com aspas; detecta ; ou , como separador. */
export function parseCSV(txt) {
  txt = txt.replace(/^﻿/, '');
  const primeira = txt.split(/\r?\n/)[0] || '';
  const sep = (primeira.match(/;/g) || []).length > (primeira.match(/,/g) || []).length ? ';' : ',';
  const linhas = []; let campo = '', linha = [], aspas = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (aspas) {
      if (c === '"' && txt[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false; else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && txt[i + 1] === '\n') i++;
      linha.push(campo); linhas.push(linha); linha = []; campo = '';
    } else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  const [cab, ...resto] = linhas.filter((l) => l.some((x) => x.trim()));
  if (!cab) return [];
  const chaves = cab.map((h) => h.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
  return resto.map((l) => Object.fromEntries(chaves.map((k, i) => [k, (l[i] ?? '').trim()])));
}
