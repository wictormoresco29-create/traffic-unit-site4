const { reply, readBody, sendWebhook, errorReply, resolveUser } = require('./http.cjs');
exports.handler = async event => {
  try {
    const user = await resolveUser(event);
    if (!user.admin) return reply(403, { error: 'Somente a administração pode publicar avisos operacionais.' });
    const notice = await readBody(event);
    const embed = {
      title: 'AVISO OPERACIONAL • T.E', description: String(notice.message || '').slice(0, 3500),
      fields: [['Destino', notice.destination], ['Data', notice.date], ['Horário', notice.time], ['Duração', notice.duration], ['Local', notice.location]]
        .filter(([, value]) => value).map(([name, value]) => ({ name, value: String(value).slice(0, 900), inline: true })),
      footer: { text: `Publicado por ${user.name}` }, timestamp: new Date().toISOString()
    };
    const url = notice.destination === 'chat'
      ? (process.env.DISCORD_CHAT_WEBHOOK_URL || process.env.DISCORD_ADUANA_NOTICE_WEBHOOK_URL)
      : (process.env.DISCORD_ADUANA_NOTICE_WEBHOOK_URL || process.env.DISCORD_ADUANA_WEBHOOK_URL);
    await sendWebhook(url, [embed]);
    return reply(200, { ok: true });
  } catch (error) { return errorReply(error); }
};
