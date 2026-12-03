# Piatã: linguagem visual

O Piatã é a ferramenta interna do Estúdio Piatã. A identidade é a **Pisada** (Proposta 1A), em `brand/` (ver `brand/README.md`). Dela usamos:
- **Unbounded** nos títulos e na marca; **Familjen Grotesk** no texto e na UI; **JetBrains Mono** em números, datas e contadores.
- **In Sync** como cor de ação (uma ação primária por tela) e marcador do título (barra curta sob o h1).
- **Pastéis como endereço de área**, sempre chapados com texto Deep Focus: Flow = projetos, Afterglow = pessoas/chat, Human Touch = financeiro. Aparecem na área ativa da barra lateral, nos atalhos do Início, nos avatares e como véu do card de destaque.

## Vidro (glass) — onde sim, onde não
Um **campo de fundo** único e fixo (`.campo`, em `index.html`) fica atrás do app: 5 manchas em gradiente radial (In Sync/Movement, Flow, Afterglow, Human Touch), movendo devagar só com `transform` (ciclo `--mancha-tempo`, 38 s).

**Vidro embaçado** (`backdrop-filter: blur + saturate`, fio de luz interno, grão SVG `--vidro-grao`) **só** em: barra lateral, barra superior do celular (`.topo`), barra de abas inferior, abas/segmented (`.seg`, `.subnav`), diálogos e folhas, toasts, menus e o **card de destaque** de cada tela (`.hoje-fin` no Início, `.resumo-fila` em Cobrar hoje, `.lead-fig` em Visão geral, `.fluxo-kpis` em Fluxo de caixa; classe livre `.vidro-destaque` para novas telas).

**Sólido**: listas, tabelas, kanban, formulários, chat, gráficos de ranking — ficam sobre `--superficie` (cartões de raio `--r-lg`).

Contraste: a tinta do vidro (`--vidro` 72% Dial no claro / 70% Deep Focus no escuro; `--vidro-forte` 84% em diálogos, menus, toasts e barra de abas do celular) garante AA para texto e texto secundário mesmo sobre a mancha mais saturada (pior caso medido ≈ 6:1 no texto secundário). O véu de área (`--vidro-fin`) mistura o pastel na tinta, sem baixar a opacidade.

Desempenho: no celular só 3 manchas e blur 15px (`--vidro-blur`); a animação pausa com a aba oculta (`visibilitychange` → `.campo.pausa`); `prefers-reduced-motion` deixa o fundo estático (CSS e JS); `@supports not (backdrop-filter)` troca o vidro por `--superficie` sólida.

Evitado de propósito: degradês nos componentes, vidro em conteúdo denso, emoji como ícone, eyebrow em caixa-alta.

## Camadas de tema
1. `public/theme.css` é o **único** arquivo (inclui `--area-*`, `--mancha-*` e `--vidro*`) com cores e fontes. Ele traduz os tokens da marca em variáveis semânticas e traz valores de reserva para cada uma. Exemplos: `--fundo`, `--rebaixo`, `--tinta(-2/-3)`, `--acento*`, `--destaque`, `--ok`, `--atencao`, `--perigo`, `--g-*` (gráficos), `--av-*` (avatares), rampas por matiz, atalhos.
2. `/brand.css`: o servidor serve `brand/tokens.css` reescrevendo as URLs das fontes para `/brand/`.
3. `public/style.css` só usa as variáveis, sem nenhum hex. Para trocar a paleta, edite apenas `theme.css`.

O botão sol/lua alterna o tema e grava `data-tema` (escuro/claro) e `data-theme` (dark/light) no `<html>`. A escolha fica salva no `localStorage`. Sem escolha salva, segue `prefers-color-scheme`.

## Rampas de matiz (tags, status, etiquetas)
Cada matiz tem fundo claro, texto escuro do mesmo matiz e um tom médio:
| Matiz | Fundo | Texto | Tom médio (ícones e gráficos) |
|---|---|---|---|
| azul | `--azul-fundo` | `--azul-texto` | `--azul-medio` |
| vermelho | `--vermelho-fundo` | `--vermelho-texto` | `--vermelho-medio` |
| verde | `--verde-fundo` | `--verde-texto` | `--verde-medio` |
| âmbar | `--ambar-fundo` | `--ambar-texto` | `--ambar-medio` |
| neutro | `--neutro-fundo` | `--neutro-texto` | — |

- Chips em pílula (`.tag`, `.etq[data-h]`).
- No escuro a rampa inverte (fundo escuro, texto claro) e mantém o contraste AA.
- Etiquetas de cartão recebem o matiz por hash do texto (`matiz()`), então a mesma etiqueta tem sempre a mesma cor.
- O status nunca depende só da cor: há sempre texto e forma.

## Atalhos do Início
`.atalhos`: blocos com célula de ícone (pastel cheio) + rótulo (pastel clareado), sempre com texto Deep Focus. A cor vem da área do destino (Cobrar hoje = Human Touch, tarefas/projetos/propostas = Flow, chat/conta = Afterglow). 4 colunas no desktop, 2 no celular.

## Padrões
- **Kanban** (`js/kanban.js`): pointer events com `setPointerCapture`.
  - O "fantasma" do cartão se move só com transform.
  - No toque, arrasta pela alça ⠿ (`touch-action:none`); assim a rolagem do quadro continua livre.
  - O mouse arrasta o cartão inteiro depois de 5px. Perto das bordas, o quadro rola sozinho.
  - Alternativa acessível: "Mover para…" em cada cartão. O mesmo componente serve projetos e funil de leads.
- **Chat**:
  - Lista e conversa lado a lado no desktop; no celular, alternam.
  - Mensagens agrupadas por autor, divisor por dia e divisor "Novas".
  - Texto sempre escapado, com links clicáveis e @menções destacadas.
  - "Carregar anteriores" pagina o histórico.
- **Diálogos e menus próprios**: `confirmar()`, `pedir()` e `abrirMenu()`. Nunca `confirm`/`prompt`/`alert` nativos. No celular, os diálogos viram folha inferior.
- **Gráficos SVG próprios**:
  - O fluxo de caixa usa duas escalas: faixa de saldo em cima, barras de entradas e saídas embaixo.
  - O resultado do mês usa barras horizontais por categoria.

## Movimento
Só `transform` e `opacity`: telas entram em cascata e diálogos, menus e folhas têm entrada e saída. `prefers-reduced-motion` é respeitado no CSS e no JS (`semMovimento()`).

## Celular (≤ 760px)
- Barra inferior por área (Início, Projetos, Financeiro/Comercial conforme a permissão, Chat, Mais) com contadores.
- As subáreas viram uma faixa de abas no topo.
- Alvos de toque ≥ 44px, inputs com 16px e foco sempre visível.
