# SENTINEL — carteira de clientes e contratos recorrentes para agências, com cobrança no WhatsApp

Painel web + API para cadastrar/importar clientes, gerenciar planos, assinaturas e faturas,
e **cobrar automaticamente pelo seu WhatsApp pessoal** quando a fatura está para vencer, vence ou atrasa.

## Como rodar
Requisito: Node.js 22.5+ (o banco é SQLite embutido, sem instalar nada).
```bash
npm install
cp .env.example .env    # defina API_KEY (senha do painel e da API)
npm start               # http://localhost:3000
```
1. Entre com a `API_KEY`.
2. **WhatsApp → Conectar** e leia o QR Code no celular (*Aparelhos conectados*).
3. Em **Agência e régua**, defina nome, cor e logo da agência, dados do Pix e as mensagens.
4. Cadastre **Serviços** (fee mensal, redes, tráfego, hospedagem…), depois **Clientes** (empresa, CNPJ/CPF, contato e WhatsApp cobrado, e-mail financeiro, segmento, tags) e os **Contratos** (descrição própria, valor negociado, início e fim/fidelidade).
5. No celular, a tela **Cobrar hoje** mostra a fila do dia: copiar, abrir no WhatsApp e marcar como enviada.

> O servidor precisa ficar ligado (PC sempre ligado, VPS, Railway, etc.). A sessão do WhatsApp e o banco ficam em `DATA_DIR` (padrão `./data`). Faça backup dessa pasta.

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

## API (todas exigem o header `x-api-key`)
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
`npm test` (inclui migrações idempotentes e variáveis novas).

Migrações: colunas novas entram por `ALTER TABLE ADD COLUMN` em `src/db.js` (`MIGRACOES`), só se faltarem — bancos antigos continuam funcionando.

Fonte: Schibsted Grotesk, SIL OFL 1.1 (`public/fonts/OFL-SchibstedGrotesk.txt`).
