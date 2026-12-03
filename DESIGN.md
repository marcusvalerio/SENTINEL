# SENTINEL — design system "Pauta"

Conceito: a ferramenta de um estúdio. A **agência é a protagonista** (nome, cor e logo configuráveis em *Agência e régua*); o SENTINEL é só a plataforma. Linguagem de diagramação editorial: grade firme, **fios (hairlines) no lugar de caixas**, um fio preto abrindo cada seção, títulos grandes em grotesca com tracking negativo, números como protagonistas. Um único acento — a cor da agência — usado só para ação primária, item atual e o mês corrente do gráfico.

Evitado de propósito: creme + serifa, gradientes, glassmorphism (exceto o blur funcional da barra inferior), emoji como ícone, sombras em todo card, eyebrow em caixa-alta, grade de KPIs 4x2.

Tokens no topo de `public/style.css`.

## Cor
| Token | Uso |
|---|---|
| `--acento` / `--acento-tinta` | cor da agência / texto sobre ela (calculado por contraste em `app.js`) |
| `--acento-ui` | acento clareado no tema escuro |
| `--fundo` `--superficie` `--rebaixo` | papel frio de prancheta, superfícies, trilhos |
| `--linha` `--linha-forte` | fios |
| `--tinta` `--tinta-2` `--tinta-3` | texto (todos ≥ 4,5:1) |
| `--ok` `--atencao` `--perigo` | status |

Tema escuro: automático por `prefers-color-scheme` e forçado pelo botão sol/lua (`data-tema` no `<html>`, salvo em `localStorage`).

Status nunca só por cor: forma + texto (ponto cheio = ok, anel = em aberto, losango = vencida).

## Tipografia
Schibsted Grotesk (variável, OFL, servida de `public/fonts` — sem requisição externa). Escala 12/13/14/16/20/28/40/56. Dígitos lining; não usamos `tnum` porque nesta fonte ele alarga `.` e `,`.

## Componentes
`.cab` (título da tela), `.secao` (fio preto + título), `.lead`/`.figs` (painel), `.grafico` (SVG próprio), `.rank`, `.cobr` (card de "Cobrar hoje", mensagem recolhida em 3–4 linhas com *negrito* do WhatsApp renderizado), `.tbl` (no celular vira lista: `data-m="a|b|b2|lin|esconde"` define a posição), `.menu` (menu de ações próprio), `#conf` (`confirmar()`/`pedir()` no lugar de confirm/prompt nativos), `dialog` (folha inferior no celular), `.folha` ("Mais"), `#toast` (no topo no celular, nunca sob a barra/folha), `.bloco` (configurações).

## Movimento
Só `transform`/`opacity`. Entrada das telas em cascata (40 ms), barras do gráfico crescem, diálogo/menu/folha com entrada e saída. Ao marcar como enviada: o card desliza e some, os de baixo sobem (FLIP). `prefers-reduced-motion` respeitado no CSS e no JS (`semMovimento()`).

## Celular (≤ 760px)
Barra inferior: Cobrar hoje · Painel · Clientes · Faturas · Mais. Alvos ≥ 44px, inputs 16px. App abre em "Cobrar hoje".
