const crypto = require('crypto');

exports.handler = async () => {
  const clientId = process.env.DISCORD_CLIENT_ID || process.env.DISCORD_CLIENTE_ID;
  const siteUrl = (process.env.SITE_URL || '').replace(/\/+$/, '');
  const redirectUri = process.env.DISCORD_REDIRECT_URI || `${siteUrl}/.netlify/functions/discord-callback`;

  if (!clientId || !redirectUri) {
    return { statusCode: 500, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      body: 'Configuração ausente: defina DISCORD_CLIENT_ID e SITE_URL (ou DISCORD_REDIRECT_URI) no Netlify.' };
  }

  const state = crypto.randomBytes(16).toString('hex');
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'identify',
    state
  });

  return {
    statusCode: 302,
    headers: {
      Location: `https://discord.com/oauth2/authorize?${params.toString()}`,
      'Set-Cookie': `te_oauth_state=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
      'Cache-Control': 'no-store'
    },
    body: ''
  };
};
