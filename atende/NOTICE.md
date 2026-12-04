# Aviso de créditos

O **Piatã Atende** é baseado no **ZapFlow OS** — https://github.com/matheusmongarde/zapflow —
Copyright (c) 2026 Matheus Mongarde, distribuído sob a licença MIT (ver `LICENSE`, mantido sem alterações).

Modificações feitas pelo **Estúdio Piatã** (2026):

- correções de segurança (token de instalação do primeiro administrador, chaves de IA cifradas,
  chave-mestra por `ATENDE_SECRET_KEY`, webhook por header `X-Atende-Token` e assinatura da Meta
  obrigatória com App Secret, escopos de leitura/escrita nas chaves da `/api/v1`, sanitização do HTML
  das propostas, limite de login por conta, `DATA_DIR`);
- identidade visual Piatã (nome, logotipo, fontes Funnel Display / Inter Tight / JetBrains Mono, paleta);
- módulos que duplicam o Piatã ERP desligados por padrão (feature flags em `server/modules.mjs`);
- remoção do módulo "Pedágio", do mascote e de links promocionais de terceiros.

As fontes em `src/assets/fonts/` seguem a SIL Open Font License 1.1 (arquivos `OFL-*.txt`).
