const { getStore } = require('@netlify/blobs');
const { reply, readBody, sendWebhook, errorReply, resolveUser } = require('./http.cjs');
exports.handler = async event => {
  try {
    const user = await resolveUser(event);
    if (!user.admin) return reply(403, { error: 'Somente a administração pode publicar avisos no Discord.' });
    const { id } = await readBody(event);
    const row = id && await getStore('traffic-unit-data').get(`notices/${id}`);
    if (!row) return reply(404, { error: 'Aviso não encontrado.' });
    const notice = JSON.parse(row);
    const url = process.env.DISCORD_NOTICE_WEBHOOK_URL || process.env.DISCORD_WEBHOOK_URL;
    await sendWebhook(url, [{ title: notice.title || 'Aviso T.E', description: String(notice.message || '').slice(0, 4000), color: String(notice.type).toLowerCase().includes('urgent') ? 15158332 : 15105570, footer: { text: `T.E • ${notice.authorName || user.name}` }, timestamp: notice.createdAt || new Date().toISOString() }]);
    return reply(200, { ok: true });
  } catch (error) { return errorReply(error); }
};
