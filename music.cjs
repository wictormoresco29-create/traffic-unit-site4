const crypto = require('crypto');
const { getStore } = require('@netlify/blobs');
const { reply, errorReply, resolveUser } = require('./http.cjs');
const { parseMultipart } = require('./multipart.cjs');
const allowed = new Set(['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/webm', 'application/ogg', 'application/octet-stream']);
exports.handler = async event => {
  try {
    const user = await resolveUser(event);
    if (!user.admin) return reply(403, { error: 'Somente a administração pode alterar a música.' });
    if (event.httpMethod !== 'POST') return reply(405, { error: 'Método não permitido.' });
    const { file } = parseMultipart(event);
    if (!file || !allowed.has(file.mime)) return reply(415, { error: 'Formato não suportado. Use MP3, M4A/AAC, OGG, WAV ou WebM.' });
    if (!file.data.length || file.data.length > 4 * 1024 * 1024) return reply(413, { error: 'O arquivo deve ter até 4 MB.' });
    const ext = (file.filename.match(/\.[a-z0-9]{2,5}$/i)?.[0] || '.mp3').toLowerCase();
    const item = { name: file.filename.slice(0, 120), type: file.mime === 'application/octet-stream' ? 'audio/mpeg' : file.mime, size: file.data.length, data: file.data.toString('base64'), id: crypto.randomUUID() };
    await getStore('traffic-unit-data').set('media/music', JSON.stringify(item));
    return reply(200, { url: '/.netlify/functions/media?asset=music', fileName: item.name || `faixa${ext}` });
  } catch (error) { return errorReply(error); }
};
