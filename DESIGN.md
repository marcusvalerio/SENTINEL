# Piatã: linguagem visual

O Piatã é a ferramenta interna do Estúdio Piatã. A identidade vem de `brand/` e não é editada aqui. Dela usamos:
- Archivo expandida nos títulos.
- IBM Plex Mono nos números, datas e contadores.
- A linguagem do **"chão"**: uma barra-base grossa sob o cabeçalho de cada tela e sob a marca (`--chao-barra`).

A diagramação é editorial: fios no lugar de caixas, poucas sombras e um único acento (cobalto). O laranja "sinal" aparece só como bloco ou destaque, nunca como texto sobre fundo claro.

Evitado de propósito: gradientes, glassmorphism decorativo, emoji como ícone, grade genérica de KPIs, eyebrow em caixa-alta.

## Camadas de tema
1. `public/theme.css` é o **único** arquivo com cores e fontes. Ele traduz os tokens da marca em variáveis semânticas e traz valores de reserva para cada uma. Exemplos: `--fundo`, `--rebaixo`, `--tinta(-2/-3)`, `--acento*`, `--destaque`, `--ok`, `--atencao`, `--perigo`, `--g-*` (gráficos), `--av-*` (avatares), rampas por matiz, atalhos.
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

## Atalhos do Início (celular)
`.atalhos`: grade sobre fundo escuro (`--atalho-base`). Cada atalho tem uma célula quadrada com ícone e um bloco de rótulo em cor chapada (`--atalho-1..4`), sempre com texto escuro. Só aparece em telas de até 760px.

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
