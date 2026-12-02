const crypto = require('crypto');
const { getStore } = require('@netlify/blobs');
const { parseMultipart } = require('./multipart.cjs');

function reply(statusCode, value) { return { statusCode, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, body: JSON.stringify(value) }; }
function sessionFrom(event) {
  const secret = process.env.SESSION_SECRET || process.env.DISCORD_CLIENT_SECRET;
  if (!secret) throw Object.assign(new Error('A sessão do Discord não está configurada.'), { statusCode: 500 });
  const header = event.headers?.cookie || event.headers?.Cookie || '';
  const part = header.split(';').map(x => x.trim()).find(x => x.startsWith('te_session='));
  const token = part ? decodeURIComponent(part.slice(11)) : '';
  const [body, signature] = token.split('.');
  if (!body || !signature) throw Object.assign(new Error('Entre com o Discord novamente.'), { statusCode: 401 });
  const expected = crypto.createHmac('sha256', secret).update(body).digest();
  const actual = Buffer.from(signature, 'base64url');
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) throw Object.assign(new Error('Sessão inválida.'), { statusCode: 401 });
  const session = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  if (Number(session.exp) <= Date.now()) throw Object.assign(new Error('Sessão expirada.'), { statusCode: 401 });
  return session;
}
exports.handler = async event => {
  try {
    const session = sessionFrom(event);
    const db = getStore('traffic-unit-data');
    const userId = String(session.id);
    if (event.httpMethod === 'GET') {
      const requested = String(event.queryStringParameters?.userId || userId);
      if (requested !== userId) return { statusCode: 403, body: 'Forbidden' };
      const image = await db.get(`avatars/${userId}`);
      if (!image) return { statusCode: 404, body: '' };
      const item = JSON.parse(image);
      return { statusCode: 200, isBase64Encoded: true, headers: { 'Content-Type': item.type, 'Cache-Control': 'private, max-age=300' }, body: item.data };
    }
    if (event.httpMethod === 'DELETE') {
      await db.delete(`avatars/${userId}`);
      const raw = await db.get(`profiles/${userId}`);
      if (raw) { const profile = JSON.parse(raw); delete profile.customAvatar; await db.set(`profiles/${userId}`, JSON.stringify(profile)); }
      return reply(200, { ok: true });
    }
    if (event.httpMethod !== 'POST') return reply(405, { error: 'Método não permitido.' });
    const { file } = parseMultipart(event);
    const mime = file?.mime;
    const data = file?.data || Buffer.alloc(0);
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(mime)) return reply(400, { error: 'Use PNG, JPG, WEBP ou GIF.' });
    if (!data.length || data.length > 2 * 1024 * 1024) return reply(413, { error: 'A imagem deve ter no máximo 2 MB.' });
    await db.set(`avatars/${userId}`, JSON.stringify({ type: mime, data: data.toString('base64') }));
    const profile = JSON.parse(await db.get(`profiles/${userId}`) || '{}');
    profile.customAvatar = `/.netlify/functions/avatar?userId=${encodeURIComponent(userId)}`;
    await db.set(`profiles/${userId}`, JSON.stringify(profile));
    return reply(200, { url: profile.customAvatar });
  } catch (error) { return reply(error.statusCode || 500, { error: error.message || 'Não foi possível salvar o avatar.' }); }
};
