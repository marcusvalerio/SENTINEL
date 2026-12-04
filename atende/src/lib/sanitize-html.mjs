// Sanitizador de HTML por lista de permissões (sem dependências; roda no navegador e no Node).
// Usado no conteúdo das propostas: só mantém tags de texto/formatação e atributos seguros.
// Tudo o que não está na lista vira texto escapado; <script>, <style>, <iframe> etc. são descartados com o conteúdo.

const ALLOWED_TAGS = new Set([
  'a', 'b', 'strong', 'i', 'em', 'u', 's', 'sub', 'sup', 'small', 'mark', 'span', 'div', 'p', 'br', 'hr',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col', 'img', 'font', 'section', 'header', 'footer',
]);
const VOID_TAGS = new Set(['br', 'hr', 'img', 'col']);
const DROP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'math', 'textarea', 'select', 'title']);
const GLOBAL_ATTRS = new Set(['class', 'style', 'title', 'align', 'colspan', 'rowspan', 'width', 'height', 'color', 'size', 'face', 'data-var', 'data-variable', 'data-placeholder']);
const TAG_ATTRS = { a: new Set(['href', 'target', 'rel']), img: new Set(['src', 'alt']) };

function escapeText(s) {
  return String(s).replace(/&(?!#?[a-zA-Z0-9]+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function escapeAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function decodeEntities(s) {
  return String(s)
    .replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);?/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&colon;/gi, ':').replace(/&tab;/gi, '\t').replace(/&newline;/gi, '\n');
}
function safeUrl(value, { image = false } = {}) {
  const v = decodeEntities(value).replace(/[\u0000- \u007f-\u009f]/g, '').toLowerCase();
  if (/^(https?:|mailto:|tel:|#|\/(?!\/))/.test(v)) return true;
  if (image && /^data:image\/(png|jpe?g|gif|webp);/.test(v)) return true;
  return !/^[a-z][a-z0-9+.-]*:/.test(v) && !v.startsWith('//');
}
function safeStyle(value) {
  const v = decodeEntities(value).toLowerCase().replace(/\s+/g, '');
  return !/(expression\(|url\(|javascript:|@import|behavior:|-moz-binding)/.test(v);
}

const ATTR_RE = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function cleanAttrs(tag, raw) {
  const out = [];
  let m;
  ATTR_RE.lastIndex = 0;
  while ((m = ATTR_RE.exec(raw))) {
    const name = m[1].toLowerCase();
    const value = m[2] ?? m[3] ?? m[4] ?? '';
    if (name.startsWith('on')) continue;
    if (!GLOBAL_ATTRS.has(name) && !TAG_ATTRS[tag]?.has(name)) continue;
    if ((name === 'href' || name === 'src') && !safeUrl(value, { image: name === 'src' })) continue;
    if (name === 'style' && !safeStyle(value)) continue;
    out.push(`${name}="${escapeAttr(value)}"`);
  }
  if (tag === 'a' && out.some((a) => a.startsWith('target='))) out.push('rel="noopener noreferrer"');
  return out.length ? ' ' + out.join(' ') : '';
}

export function sanitizeHtml(input) {
  const html = String(input ?? '');
  let out = '';
  let i = 0;
  const TAG_RE = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g;
  let m;
  while ((m = TAG_RE.exec(html))) {
    out += escapeText(html.slice(i, m.index));
    i = TAG_RE.lastIndex;
    if (m[0].startsWith('<!--')) continue;
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    if (DROP_WITH_CONTENT.has(tag)) {
      if (!closing) {
        const end = html.toLowerCase().indexOf(`</${tag}`, i);
        if (end === -1) { i = html.length; break; }
        const gt = html.indexOf('>', end);
        i = gt === -1 ? html.length : gt + 1;
        TAG_RE.lastIndex = i;
      }
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) continue;
    if (closing) {
      if (!VOID_TAGS.has(tag)) out += `</${tag}>`;
      continue;
    }
    out += `<${tag}${cleanAttrs(tag, m[3] || '')}>`;
  }
  out += escapeText(html.slice(i));
  return out;
}
