# Piatã Atende

Central de atendimento do Estúdio Piatã: conversas de WhatsApp, respostas automáticas, IA,
catálogo, cobrança Pix, agenda, contatos, funil simples e conexões. Roda num servidor Node
com banco SQLite local. Financeiro, propostas, estoque, rastreamento de anúncios e pacotes de
nicho ficam desligados por padrão, porque o **Piatã ERP** é a fonte oficial disso.

## Como rodar

Requer Node.js 22.13 ou mais novo.

```bash
npm ci
npm run build
DATA_DIR=/var/lib/atende PORT=4190 npm start
npm test   # testes automatizados
```

No primeiro start o servidor imprime no log um **token de instalação** (também salvo em
`DATA_DIR/setup-token`). Abra o endereço no navegador e informe o token para criar o
administrador. Depois disso o cadastro fica bloqueado e o arquivo do token é apagado.

## Variáveis de ambiente

| Variável | Para quê |
|---|---|
| `PORT` | Porta HTTP (padrão 4180). |
| `DATA_DIR` | Pasta de dados: banco, mídias, sessão do WhatsApp, segredos (padrão `./data`). Use um disco persistente com backup. |
| `ATENDE_SETUP_TOKEN` | Token de instalação fixo. Sem ele, um token aleatório é gerado e impresso no log. |
| `ATENDE_SECRET_KEY` | Chave-mestra que cifra os segredos (64 caracteres hex, ou qualquer frase longa). Sem ela, a chave é gerada em `DATA_DIR/.secret.key`. **Guarde-a fora do disco de dados** e não troque depois de configurar as conexões. |
| `ATENDE_MODULES` | Liga/desliga módulos sem mexer no banco, ex.: `financeiro,propostas` ou `-pix`. |
| `APP_URL` | Endereço público (HTTPS), usado na checagem de origem. |

Módulos também podem ser ligados em `PUT /api/settings/modules` (só administrador).

## Segurança

- Primeiro administrador só com o token de instalação.
- Chaves de IA e de conexões ficam cifradas (AES-256-GCM) no banco.
- Webhook do WhatsApp: envie o token no header `X-Atende-Token` (o `?token=` na URL ainda
  funciona por compatibilidade, mas fica gravado em logs de proxy). Com o App Secret da Meta
  configurado, payloads da Meta só entram com `X-Hub-Signature-256` válido.
- Chaves da API `/api/v1` têm escopo: novas chaves são **somente leitura**; escrita precisa de
  `scopes: ["read","write"]` na criação.
- Login limitado por IP e por conta (5 falhas em 15 min bloqueiam a conta temporariamente).
- HTML das propostas é sanitizado por lista de permissões antes de ser exibido ou impresso.
- WhatsApp por QR (Baileys) não é oficial e pode levar a banimento do número: em produção use a
  API oficial da Meta.

## Créditos

Baseado no [ZapFlow OS](https://github.com/matheusmongarde/zapflow) (MIT). Veja `NOTICE.md` e `LICENSE`.
