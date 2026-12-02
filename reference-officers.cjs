const { getStore } = require('@netlify/blobs');
const crypto = require('crypto');

function reply(statusCode, value) { return { statusCode, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, body: JSON.stringify(value) }; }
function cookie(header) { const part = (header || '').split(';').map(x => x.trim()).find(x => x.startsWith('te_session=')); return part ? decodeURIComponent(part.slice(11)) : ''; }
exports.handler = async event => {
  try {
    const secret = process.env.SESSION_SECRET || process.env.DISCORD_CLIENT_SECRET;
    if (!secret) return reply(500, { error: 'A sessão do Discord não está configurada.' });
    const [body, signature] = cookie(event.headers?.cookie || event.headers?.Cookie).split('.');
    if (!body || !signature) return reply(401, { error: 'Entre com o Discord novamente.' });
    const expected = crypto.createHmac('sha256', secret).update(body).digest();
    const actual = Buffer.from(signature, 'base64url');
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return reply(401, { error: 'Sessão inválida.' });
    const session = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (Number(session.exp) <= Date.now()) return reply(401, { error: 'Sessão expirada.' });
    const db = getStore('traffic-unit-data');
    const { blobs } = await db.list({ prefix: 'members/' });
    const members = await Promise.all(blobs.map(async item => JSON.parse(await db.get(item.key))));
    return reply(200, members.filter(x => x.name).map(x => ({ id: x.discordId || x.id, name: x.name, role: x.role, patente: x.patente, badge: x.badge })));
  } catch (error) { console.error('reference-officers:', error); return reply(500, { error: 'Não foi possível carregar os oficiais.' }); }
};
