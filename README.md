# Traffic Unit — Netlify

Este pacote contém o painel HTML, autenticação OAuth do Discord e o endpoint `/data` com persistência no Netlify Blobs. O site público fica em `site/`; o código das funções e do armazenamento permanece fora da pasta publicada.

## Publicação

Extraia o ZIP e publique esta pasta como a raiz do projeto. Para que as funções e a dependência sejam incluídas, conecte a pasta a um repositório Git no Netlify ou publique pelo Netlify CLI. O `netlify.toml` publica `site/` e aponta para `netlify/functions`; use Node.js 22.12 ou mais recente. As rotas que usam Blobs agora são funções v2 do Netlify, o formato que recebe o contexto do site necessário ao armazenamento.

No CLI, instale a dependência na pasta extraída antes de publicar (`npm install`), depois vincule o projeto Netlify e rode `netlify deploy`. Um deploy somente dos arquivos estáticos não inclui as funções.

## Variáveis obrigatórias no Netlify

Configure em **Project configuration → Environment variables**, com escopo de Functions e Builds:

- `SITE_URL`: URL HTTPS do site, sem barra no final.
- `DISCORD_CLIENT_ID`: ID da aplicação Discord.
- `DISCORD_CLIENT_SECRET`: segredo OAuth da aplicação.
- `SESSION_SECRET`: segredo aleatório longo usado para assinar sessões. Se omitido, o código usa `DISCORD_CLIENT_SECRET`.
- `DISCORD_ADMIN_IDS`: IDs Discord separados por vírgula. Inclua pelo menos o ID do responsável pelo site para que alguém possa aprovar o primeiro cadastro.

No portal Discord, configure o redirect OAuth como `SITE_URL/.netlify/functions/discord-callback`.

Para exigir que os usuários pertençam ao servidor Discord, configure também `DISCORD_GUILD_ID` e `DISCORD_BOT_TOKEN`; o bot precisa estar no servidor.

Os dados são guardados no site-wide store `traffic-unit-data` do Netlify Blobs, preservado entre deploys. Não é necessário criar uma variável com credenciais de banco. O armazenamento começa vazio; cadastros novos ficam pendentes até serem aprovados pela administração.

## Webhooks opcionais

Para os envios de embeds, configure os webhooks correspondentes:

- `DISCORD_NOTICE_WEBHOOK_URL`
- `DISCORD_BOLETIM_WEBHOOK_URL`
- `DISCORD_PAINEL_BLITZ_WEBHOOK_URL` (ou `DISCORD_ADUANA_REPORT_WEBHOOK_URL`)
- `DISCORD_ADUANA_NOTICE_WEBHOOK_URL`
- `DISCORD_CHAT_WEBHOOK_URL` (destino Informativos da aba Avisos Blitz)

`DISCORD_WEBHOOK_URL` pode servir como fallback para avisos gerais e boletins. Sem webhook, os registros continuam salvos no painel, e o envio ao Discord mostra uma mensagem de configuração ausente.

Depois de configurar ou alterar variáveis, publique um novo deploy para que as funções recebam os valores.
