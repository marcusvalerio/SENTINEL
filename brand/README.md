# Marca Piatã — "Monograma" (Proposta 1A)

Símbolo: um "p" com calcanhar (haste que pisa para a frente) num quadrado arredondado In Sync, miolo branco.
Assinatura: "piatã" em Unbounded 800, tracking −0,04em, convertida em curvas. O til do "ã" é uma **barra reta**
(espessura ≈ 56% da haste vertical, afastamento ≈ 34% da haste, largura = largura do "a" menos 6% de cada lado), como no logo anterior.

## Arquivos
- `piata-simbolo.svg` — símbolo (64×64, raio 16).
- `piata-horizontal.svg` / `piata-horizontal-negativo.svg` — símbolo + assinatura (Deep Focus / Dial para fundos escuros).
- `piata-vertical.svg` — símbolo sobre a assinatura.
- `piata-wordmark.svg` — só a assinatura, em `currentColor`.
- `favicon.svg`.
- `tokens.css` — cores (claro/escuro via `[data-theme]` e `prefers-color-scheme`), raios, fontes (`@font-face` locais) e tokens de vidro (`--vidro-*`, `--campo-opacidade`, `--vidro-blur`, `--vidro-grao`).
- `fonts/` — Unbounded, Familjen Grotesk, JetBrains Mono (variáveis, woff2 latin + latin-ext). Licença SIL OFL 1.1 em `fonts/OFL-*.txt`.
- `arquivo-v1/` — identidade anterior (Archivo + Plex Mono, cobalto/sinal). Não usar em peças novas.

## Paleta
| Nome | Hex | Papel |
|---|---|---|
| Deep Focus | `#0A0B1E` | texto; fundo do tema escuro |
| Movement | `#13217A` | títulos de marca, links, campo escuro |
| In Sync | `#3355FF` | marca e ação primária (com branco, 5,0:1) |
| Dial | `#F3F3F8` | fundo do tema claro |
| Flow | `#C4D1FF` | campo de projetos |
| Afterglow | `#F1C9F7` | campo de pessoas/chat |
| Human Touch | `#FCC4AD` | campo de financeiro |

Pastéis são sempre campos chapados com texto Deep Focus (13–15:1), nunca texto nem degradê na UI.
Status em rampas por matiz (fundo claro + texto escuro do mesmo matiz; invertido no escuro): sucesso `#CEF5E3/#0E5029`,
alerta `#F6E7BF/#7A2706`, perigo `#FDE1E1/#8A0E1B`, info `#C6F4FB/#2C4380`, neutro `#EDEDEC/#222`. Sempre com palavra + glifo.

Área de respiro = ⅛ do símbolo; mínimo 16px. Sobre pastel, símbolo em Movement; sobre escuro, In Sync com miolo branco.
