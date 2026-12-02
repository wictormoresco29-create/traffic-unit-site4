function parseMultipart(event) {
  const type = event.headers?.['content-type'] || event.headers?.['Content-Type'] || '';
  const boundary = type.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  if (!boundary) throw Object.assign(new Error('Envio multipart inválido.'), { statusCode: 400 });
  const marker = Buffer.from(`--${(boundary[1] || boundary[2]).trim()}`);
  const raw = Buffer.from(event.body || '', event.isBase64Encoded ? 'base64' : 'utf8');
  const fields = {};
  let file = null;
  let cursor = 0;
  while (true) {
    const mark = raw.indexOf(marker, cursor);
    if (mark < 0) break;
    let start = mark + marker.length;
    if (raw.slice(start, start + 2).toString() === '--') break;
    if (raw.slice(start, start + 2).toString() === '\r\n') start += 2;
    const headerEnd = raw.indexOf(Buffer.from('\r\n\r\n'), start);
    if (headerEnd < 0) break;
    const headers = raw.slice(start, headerEnd).toString('utf8');
    const next = raw.indexOf(marker, headerEnd + 4);
    if (next < 0) break;
    let end = next;
    if (raw.slice(end - 2, end).toString() === '\r\n') end -= 2;
    const content = raw.slice(headerEnd + 4, end);
    const field = headers.match(/name="([^"]+)"/i)?.[1];
    const filename = headers.match(/filename="([^"]*)"/i)?.[1];
    const mime = headers.match(/Content-Type:\s*([^\r\n]+)/i)?.[1]?.trim().toLowerCase() || 'application/octet-stream';
    if (field) {
      if (filename !== undefined) file = { field, filename, mime, data: content };
      else fields[field] = content.toString('utf8');
    }
    cursor = next;
  }
  return { fields, file };
}
module.exports = { parseMultipart };
