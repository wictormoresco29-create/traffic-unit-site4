const crypto = require('crypto');
const { getStore } = require('@netlify/blobs');
const { reply, readBody, errorReply, resolveUser } = require('./http.cjs');
const { parseMultipart } = require('./multipart.cjs');
const CHUNK_SIZE = 3 * 1024 * 1024;
exports.handler = async event => {
  try {
    const user = await resolveUser(event);
    if (!user.admin) return reply(403, { error: 'Somente a administração pode enviar o cinematic.' });
    const db = getStore('traffic-unit-data');
    const action = String(event.queryStringParameters?.action || '');
    if (event.httpMethod !== 'POST') return reply(405, { error: 'Método não permitido.' });
    if (action === 'start') {
      const body = await readBody(event); const size = Number(body.size);
      if (!Number.isInteger(size) || size < 13 || size > 18 * 1024 * 1024 || !String(body.name || '').toLowerCase().endsWith('.mp4')) return reply(400, { error: 'Envie um MP4 de até 18 MB.' });
      const uploadId = crypto.randomUUID(); const chunkCount = Math.ceil(size / CHUNK_SIZE);
      await db.set(`uploads/${uploadId}/meta`, JSON.stringify({ uploadId, ownerId: user.id, size, name: String(body.name).slice(0, 120), chunkCount, createdAt: Date.now() }));
      return reply(200, { uploadId, chunkCount, chunkSize: CHUNK_SIZE });
    }
    if (action === 'chunk') {
      const { fields, file } = parseMultipart(event); const uploadId = String(fields.uploadId || ''); const index = Number(fields.index);
      const meta = uploadId && await db.get(`uploads/${uploadId}/meta`);
      if (!meta) return reply(404, { error: 'Envio não encontrado. Inicie novamente.' });
      const state = JSON.parse(meta);
      if (state.ownerId !== user.id || Date.now() - state.createdAt > 30 * 60 * 1000) return reply(403, { error: 'Este envio expirou ou pertence a outro usuário.' });
      if (!file || !Number.isInteger(index) || index < 0 || index >= state.chunkCount || file.data.length > CHUNK_SIZE) return reply(400, { error: 'Parte do vídeo inválida.' });
      await db.set(`uploads/${uploadId}/chunk-${index}`, file.data.toString('base64'));
      return reply(200, { ok: true, index });
    }
    if (action === 'finish') {
      const body = await readBody(event); const uploadId = String(body.uploadId || '');
      const rawMeta = uploadId && await db.get(`uploads/${uploadId}/meta`);
      if (!rawMeta) return reply(404, { error: 'Envio não encontrado. Inicie novamente.' });
      const meta = JSON.parse(rawMeta);
      if (meta.ownerId !== user.id || Date.now() - meta.createdAt > 30 * 60 * 1000) return reply(403, { error: 'Este envio expirou ou pertence a outro usuário.' });
      const parts = [];
      for (let i = 0; i < meta.chunkCount; i++) { const chunk = await db.get(`uploads/${uploadId}/chunk-${i}`); if (!chunk) return reply(400, { error: `Falta a parte ${i + 1} do vídeo.` }); parts.push(Buffer.from(chunk, 'base64')); }
      const video = Buffer.concat(parts);
      if (video.length !== meta.size) return reply(400, { error: 'O tamanho enviado não confere. Tente novamente.' });
      await db.set('media/cinematic', JSON.stringify({ name: meta.name, type: 'video/mp4', size: video.length, data: video.toString('base64') }));
      await db.delete(`uploads/${uploadId}/meta`); for (let i = 0; i < meta.chunkCount; i++) await db.delete(`uploads/${uploadId}/chunk-${i}`);
      return reply(200, { url: '/.netlify/functions/media?asset=cinematic', fileName: meta.name });
    }
    return reply(400, { error: 'Ação de envio inválida.' });
  } catch (error) { return errorReply(error); }
};
