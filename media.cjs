const { getStore } = require('@netlify/blobs');
exports.handler = async event => {
  try {
    const asset = String(event.queryStringParameters?.asset || '');
    if (!['music', 'cinematic'].includes(asset)) return { statusCode: 404, body: '' };
    const raw = await getStore('traffic-unit-data').get(`media/${asset}`);
    if (!raw) return { statusCode: 404, body: '' };
    const item = JSON.parse(raw); const data = Buffer.from(item.data, 'base64');
    const range = event.headers?.range || event.headers?.Range || '';
    const headers = { 'Content-Type': item.type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=3600' };
    if (range) {
      const match = range.match(/^bytes=(\d*)-(\d*)$/);
      if (!match) return { statusCode: 416, headers: { 'Content-Range': `bytes */${data.length}` }, body: '' };
      const start = match[1] ? Number(match[1]) : Math.max(0, data.length - Number(match[2]));
      const end = Math.min(data.length - 1, match[2] && match[1] ? Number(match[2]) : start + 2 * 1024 * 1024 - 1);
      if (start >= data.length || end < start) return { statusCode: 416, headers: { 'Content-Range': `bytes */${data.length}` }, body: '' };
      const chunk = data.subarray(start, Math.min(end + 1, start + 2 * 1024 * 1024));
      headers['Content-Range'] = `bytes ${start}-${start + chunk.length - 1}/${data.length}`;
      headers['Content-Length'] = String(chunk.length);
      return { statusCode: 206, isBase64Encoded: true, headers, body: chunk.toString('base64') };
    }
    if (data.length > 4 * 1024 * 1024) return { statusCode: 416, headers: { 'Content-Range': `bytes */${data.length}` }, body: '' };
    headers['Content-Length'] = String(data.length);
    return { statusCode: 200, isBase64Encoded: true, headers, body: item.data };
  } catch (error) { console.error('media:', error); return { statusCode: 500, body: '' }; }
};
