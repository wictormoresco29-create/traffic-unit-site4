const { resolveUser } = require('./data.cjs');
function reply(statusCode, value) { return { statusCode, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, body: JSON.stringify(value) }; }
async function readBody(event) {
  if (!event.body) return {};
  try { return JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body); }
  catch { const error = new Error('Corpo JSON inválido.'); error.statusCode = 400; throw error; }
}
async function sendWebhook(url, embeds) {
  if (!url) { const error = new Error('Configure o webhook Discord correspondente nas variáveis do Netlify.'); error.statusCode = 503; throw error; }
  const result = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ embeds }) });
  if (!result.ok) { const error = new Error(`O Discord recusou o envio (HTTP ${result.status}).`); error.statusCode = 502; throw error; }
}
function errorReply(error) { console.error(error); return reply(error.statusCode || 500, { error: error.message || 'Erro interno.' }); }
module.exports = { reply, readBody, sendWebhook, errorReply, resolveUser };
