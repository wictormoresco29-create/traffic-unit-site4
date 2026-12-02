const { reply, readBody, sendWebhook, errorReply, resolveUser } = require('./http.cjs');
exports.handler = async event => {
  try {
    const user = await resolveUser(event);
    const body = await readBody(event);
    const operational = body.destination === 'operational';
    if (operational && !user.admin) return reply(403, { error: 'Somente a administração pode publicar o resumo operacional.' });
    const url = operational
      ? (process.env.DISCORD_PAINEL_BLITZ_WEBHOOK_URL || process.env.DISCORD_ADUANA_REPORT_WEBHOOK_URL)
      : (process.env.DISCORD_ADUANA_REPORT_WEBHOOK_URL || process.env.DISCORD_PAINEL_BLITZ_WEBHOOK_URL);
    const title = operational ? 'RELATÓRIO OPERACIONAL • PAINEL BLITZ' : 'REGISTRO • PAINEL BLITZ';
    const description = JSON.stringify(body.summary || body.report || body).slice(0, 3900);
    await sendWebhook(url, [{ title, description, footer: { text: `T.E • ${user.name}` }, timestamp: new Date().toISOString() }]);
    return reply(200, { ok: true });
  } catch (error) { return errorReply(error); }
};
