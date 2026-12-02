export async function runLambdaCompat(request, core) {
  const url = new URL(request.url);
  const queryStringParameters = {};
  for (const [key, value] of url.searchParams) queryStringParameters[key] = value;
  const hasBody = !['GET', 'HEAD'].includes(request.method.toUpperCase());
  const bytes = hasBody ? Buffer.from(await request.arrayBuffer()) : null;
  const event = {
    httpMethod: request.method.toUpperCase(),
    headers: Object.fromEntries(request.headers.entries()),
    queryStringParameters,
    body: bytes?.length ? bytes.toString('base64') : null,
    isBase64Encoded: !!bytes?.length,
    rawUrl: request.url
  };
  const result = await core.handler(event);
  const headers = new Headers(result.headers || {});
  for (const [name, values] of Object.entries(result.multiValueHeaders || {})) {
    headers.delete(name);
    for (const value of values) headers.append(name, value);
  }
  const body = result.isBase64Encoded
    ? Buffer.from(result.body || '', 'base64')
    : (result.body ?? '');
  return new Response(body, { status: result.statusCode || 200, headers });
}
