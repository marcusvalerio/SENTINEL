/**
 * O HTML das propostas passa por lista de permissões antes de ser renderizado.
 *   node scripts/test-seguranca-xss-propostas.mjs
 */
import assert from 'node:assert/strict';
import { sanitizeHtml } from '../src/lib/sanitize-html.mjs';

const casos = [
  '<img src=x onerror=alert(1)>',
  '<script>alert(1)</script>',
  '<a href="javascript:alert(1)">x</a>',
  '<a href="jav&#x61;script:alert(1)">x</a>',
  '<svg onload=alert(1)></svg>',
  '<iframe src="https://evil"></iframe>',
  '<p style="background:url(javascript:alert(1))">x</p>',
  '<div onclick="alert(1)">x</div>',
  '<scr<script>ipt>alert(1)</script>',
];
for (const c of casos) {
  const out = sanitizeHtml(c).toLowerCase();
  assert.ok(!/<script|onerror=|onload=|onclick=|javascript:|<iframe|<svg/.test(out), `bloqueado: ${c} → ${out}`);
}
assert.equal(sanitizeHtml('<p><strong>Olá</strong> <em>mundo</em></p>'), '<p><strong>Olá</strong> <em>mundo</em></p>');
assert.equal(sanitizeHtml('<a href="https://piata.com.br" target="_blank">site</a>'), '<a href="https://piata.com.br" target="_blank" rel="noopener noreferrer">site</a>');
assert.equal(sanitizeHtml('<p style="text-align:center">{{cliente}}</p>'), '<p style="text-align:center">{{cliente}}</p>');
console.log('✅ HTML das propostas sanitizado.');
