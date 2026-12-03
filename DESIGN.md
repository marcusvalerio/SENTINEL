# SENTINEL — design system "Vigília"

Conceito: um guarda-noturno das finanças. Sidebar verde-noite com textura de pontos (grade de ronda), conteúdo em papel morno, títulos em serifa (calma, editorial), números em sans tabular (precisão). Marca: escudo com olho.

Tokens ficam no topo de `public/style.css`.

## Cor (papel de cada uma)
| Token | Uso |
|---|---|
| `--papel` / `--superficie` | fundo / cartões, tabelas, diálogos |
| `--tinta`, `--tinta-2`, `--tinta-3` | texto principal, secundário, rótulos (todos ≥ 4,5:1 no papel) |
| `--noite` | navegação, KPI de destaque, login, código |
| `--guarda` | ação primária e "deu certo" (paga, ativa, enviada) |
| `--vigia` | atenção: pendente, pausada, aguardando |
| `--alerta` | atraso, erro, destrutivo |
| `--foco` | anel de foco (azul, separado da marca) |

Status nunca só por cor: `tag()` sempre gera ícone + texto.

## Tipografia
UI: system stack. Títulos: `--f-titulo` (Iowan/Charter/Georgia, locais). Código: `--f-mono`. Escala 12/13/14/16/20/26/32. Valores com `font-variant-numeric: tabular-nums`, alinhados à direita.

## Espaço, raios, sombras
Espaço base 4 (`--e-1`…`--e-10`). Raios 6/10/14/pill. Sombras quentes `--s-1..3`.

## Movimento
Só `transform`/`opacity`. `--d-rapida 120ms`, `--d-base 200ms`, `--d-lenta 320ms`; `--ease-saida`, `--ease-entrada`. `prefers-reduced-motion` respeitado.

## Componentes
Botões (`pri`, `danger`, `ghost`, `sm`, `ico`), `.seg` (filtro segmentado), `.tag`, `.kpi`, `.tbl` (tabela; no celular vira fichas com rótulo via `data-l`), `.panel`, `.cobr` (card da fila "Cobrar hoje"), `dialog` (folha inferior no celular), `#toast`, `.esqueleto` (carregando), `.erro-view`, `td.vazio`.

## Celular (≤ 760px)
Barra inferior: Cobrar hoje · Painel · Faturas · Mais (folha com o resto). Alvos ≥ 44px, inputs 16px (sem zoom no iOS). App abre em "Cobrar hoje".
