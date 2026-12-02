const { reply, readBody, sendWebhook, errorReply, resolveUser } = require('./http.cjs');
exports.handler = async event => {
  try {
    const user = await resolveUser(event);
    const { boletim = {} } = await readBody(event);
    const fields = ['number', 'dateTime', 'officer', 'rank', 'qru', 'location', 'description', 'prison', 'involved', 'observations'];
    const embedFields = fields.filter(key => boletim[key]).map(key => ({ name: key === 'dateTime' ? 'Data' : key === 'qru' ? 'Tipo' : key[0].toUpperCase() + key.slice(1), value: String(boletim[key]).slice(0, 900), inline: key !== 'description' && key !== 'observations' }));
    await sendWebhook(process.env.DISCORD_BOLETIM_WEBHOOK_URL || process.env.DISCORD_WEBHOOK_URL, [{ title: `B.O. ${boletim.number || ''}`, fields: embedFields.slice(0, 25), footer: { text: `T.E • ${user.name}` }, timestamp: new Date().toISOString() }]);
    return reply(200, { ok: true });
  } catch (error) { return errorReply(error); }
};
