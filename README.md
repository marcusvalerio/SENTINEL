# Piatã — o ERP do Estúdio Piatã

Clientes, contratos, cobrança no WhatsApp, financeiro completo, projetos em kanban, comercial (funil e propostas) e chat da equipe. Tudo num servidor Node com SQLite embutido, pensado primeiro para o celular.

## Como rodar
Requisito: Node.js 22.5+.
```bash
npm install
cp .env.example .env    # API_KEY (opcional, para integrações), PORT, DATA_DIR
npm start               # http://localhost:3000
```
- **Primeiro acesso:** com o banco vazio, a tela pede nome, e-mail e senha do admin. Também cria os setores padrão (Marketing, Design, Social, Comercial, Financeiro) e o canal #geral.
- **Dados de demonstração:** `DATA_DIR=./demo npm run seed`. O comando só roda numa pasta vazia. Senha de todos: `piata2026`.
  - marina@estudiopiata.com.br: admin
  - rafael@estudiopiata.com.br: financeiro
  - livia@estudiopiata.com.br: membro, Design
  - caio@estudiopiata.com.br: membro, Social/Marketing
  - beatriz@estudiopiata.com.br: membro, Comercial
- Bancos antigos (`sentinel.db`) são abertos e migrados sem perda de dados.

> O servidor precisa ficar ligado (VPS, Railway etc.). Banco e sessão do WhatsApp ficam em `DATA_DIR`. Faça backup dessa pasta.

## Acesso e permissões
- Login por e-mail e senha (scrypt). A sessão fica num cookie `HttpOnly`/`SameSite=Lax`, que vira `Secure` atrás de https. Uma alteração autenticada por cookie só passa se vier com `content-type: application/json` (proteção contra CSRF).
- Integrações usam o header `x-api-key: $API_KEY` e agem como admin.
- Papéis:
  - **admin:** tudo, inclusive equipe e setores.
  - **financeiro:** carteira, financeiro e comercial.
  - **membro:** projetos, chat e início. Membros do setor Comercial também veem o comercial.
- Toda permissão é checada no servidor (403). O menu só mostra as áreas que o usuário pode acessar.

## Módulos
| Área | O que tem |
|---|---|
| Início | Tela de cada pessoa: tarefas, prazos, chat não lido, resumo financeiro (se tiver acesso), funil. No celular, atalhos rápidos. |
| Comercial | Funil de leads em kanban. Propostas com itens recorrentes ou avulsos, texto pronto para o WhatsApp e conversão: a proposta ganha vira cliente, contratos, faturas avulsas e, se quiser, um projeto. |
| Carteira | Clientes, Serviços, Contratos, A receber, Cobrar hoje, Visão geral e WhatsApp. Igual ao que já existia. |
| Financeiro | Contas a pagar (únicas ou recorrentes, geradas pelo cron), fornecedores, fluxo de caixa realizado e projetado (gráfico SVG próprio), resultado do mês por categoria. |
| Projetos | Projetos por cliente e quadro kanban. Arraste com o mouse ou, no toque, pela alça ⠿; também há o botão "Mover para…". Cartões têm responsáveis, prazo, etiquetas, checklist e comentários. "Minhas tarefas" reúne o que é seu. |
| Chat | Canais por setor, grupos (admin), DMs. Tempo real via SSE, não lidas, @menções, histórico paginado, links clicáveis. |
| Equipe | Usuários, papéis, setores e Minha conta (troca de senha). |

## Rotas principais (`/api`)
| Rota | Uso |
|---|---|
| `GET /auth/sessao`, `POST /auth/setup\|login\|logout` | Acesso (públicas) |
| `GET/PUT /eu`, `GET /equipe`, `/usuarios`, `/setores` | Conta e equipe (admin para gerir) |
| `GET /inicio` | Resumo do usuário |
| `/fornecedores`, `/contas-pagar[/:id/pagar\|reabrir\|cancelar\|parar-recorrencia]` | Contas a pagar |
| `GET /financeiro/fluxo`, `/financeiro/resultado?mes=AAAA-MM`, `PUT /financeiro/caixa-inicial` | Relatórios |
| `/projetos`, `/projetos/:id/quadro`, `/colunas`, `/cartoes[/:id/mover]`, `/minhas-tarefas` | Projetos |
| `/leads[/:id/mover]`, `/propostas[/:id/status\|texto\|converter]` | Comercial |
| `GET /chat/stream` (SSE), `/chat/canais`, `/chat/canais/:id/mensagens`, `POST /chat/dm` | Chat |

### Carteira (rotas mantidas)
| Método | Rota | Uso |
|---|---|---|
| POST | `/api/clientes/importar` | Importa ou sincroniza clientes de outro sistema (`csv` ou `clientes[]`), atualizando pelo `id_externo` |
| GET/POST/PUT/DELETE | `/api/clientes[/:id]` | CRUD de clientes |
| GET/POST/PUT/DELETE | `/api/planos[/:id]` | CRUD de planos |
| GET/POST/PUT/DELETE | `/api/assinaturas[/:id]` | Assinaturas (status: ativa, pausada, cancelada) |
| GET/POST | `/api/faturas` | Lista (`?status=pendente\|vencida\|paga\|cancelada`) e cobrança avulsa |
| POST | `/api/faturas/:id/pagar\|cobrar\|cancelar\|reabrir` | Ações na fatura |
| POST | `/api/mensagens` | Mensagem livre `{cliente_id, texto}` |
| GET | `/api/cobranca/previa` | O que seria enviado hoje |
| POST | `/api/cobranca/executar` | Roda o lote do dia agora |
| GET/PUT | `/api/config` | Régua, horário, pagamento e marca (`agencia_nome`, `agencia_cor`, `agencia_logo` em data URL base64) |
| GET | `/api/marca` | Marca da agência (pública, usada no login) |
| GET | `/api/dashboard` | Recebido x previsto no mês, MRR, inadimplência, receita de 6 meses, ranking |
| GET/POST | `/api/whatsapp`, `/conectar`, `/desconectar` | Conexão (QR Code) |

Exemplo de sincronização a partir de outro sistema:
```bash
curl -X POST http://localhost:3000/api/clientes/importar -H 'x-api-key: SUA_CHAVE' -H 'content-type: application/json' -d '{
  "origem": "meu-erp",
  "clientes": [{ "id_externo": "123", "nome": "Maria Silva", "telefone": "11999998888",
                 "plano": "Mensal Pro", "valor": 99.9, "dia_vencimento": 10 }]
}'
```
CSV: colunas `empresa;contato;telefone;email;documento;segmento;tags;id_externo;servico;valor;ciclo;dia_vencimento` (`nome`/`plano` também aceitos). Veja `public/modelo.csv`.

## Aviso
A conexão usa o WhatsApp Web (biblioteca Baileys), que não é uma API oficial. Para volumes altos, use a WhatsApp Business API oficial.

## Testes
`npm test`: node:test cobre migrações idempotentes, auth e permissões, financeiro, conversão de proposta, chat com SSE e projetos.

Migrações: colunas novas entram por `ALTER TABLE ADD COLUMN` em `src/db.js` (`MIGRACOES`), só se faltarem — bancos antigos continuam funcionando.

Marca "Pisada" (Proposta 1A) em `brand/`: símbolo, assinaturas horizontal/negativa/vertical, favicon, `tokens.css` e fontes locais Unbounded, Familjen Grotesk e JetBrains Mono (SIL OFL 1.1). A identidade anterior fica em `brand/arquivo-v1/`. Linguagem visual e regras de vidro: `DESIGN.md`.

## Como a cobrança funciona
- Todo dia, no horário configurado (padrão 09:00), o sistema:
  1. gera as faturas das assinaturas ativas que vencem nos próximos *N* dias (padrão 5) e avança o próximo vencimento conforme o ciclo (mensal/trimestral/semestral/anual);
  2. envia a mensagem da etapa da régua de cada fatura pendente. Padrão: **3 dias antes**, **no dia**, **2 dias depois** (e **7 dias depois**, que vem desligada).
- Cada etapa é enviada **uma única vez** por fatura. Fatura paga (*Dar baixa*) para de ser cobrada.
- Variáveis: `{contato}` (primeiro nome do contato, sem "Dr."/"Sra."), `{empresa}`, `{agencia}`, `{plano}` (descrição do contrato ou nome do serviço), `{valor}`, `{vencimento}`, `{dias_atraso}`, `{pagamento}`; legado: `{nome}` (= `{contato}`), `{nome_completo}`.
- Contrato com data de fim não gera faturas depois dela.
- Na API, "planos" = Serviços e "assinaturas" = Contratos (rotas mantidas).
- Os envios têm intervalo aleatório de 8 a 16 s para reduzir o risco de bloqueio do número.
- Também dá para *Cobrar agora* uma fatura, mandar mensagem avulsa ou disparar o lote do dia manualmente, com prévia.

