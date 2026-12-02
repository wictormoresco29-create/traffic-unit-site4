const crypto = require('crypto');

function getCookie(header, name) {
  const match = (header || '').split(';').map(c => c.trim()).find(c => c.startsWith(name + '='));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : '';
}

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

function sign(payload, secret) {
  const body = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function redirectHome(siteUrl, extraCookie, errorCode) {
  const home = `${siteUrl}/${errorCode ? `?login_error=${encodeURIComponent(errorCode)}` : ''}`;
  const headers = { Location: home, 'Cache-Control': 'no-store' };
  if (extraCookie) headers['Set-Cookie'] = extraCookie;
  return { statusCode: 302, headers, body: '' };
}

exports.handler = async (event) => {
  const siteUrl = (process.env.SITE_URL || '').replace(/\/+$/, '');
  const clientId = process.env.DISCORD_CLIENT_ID || process.env.DISCORD_CLIENTE_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  const redirectUri = process.env.DISCORD_REDIRECT_URI || `${siteUrl}/.netlify/functions/discord-callback`;
  const sessionSecret = process.env.SESSION_SECRET || clientSecret;
  const guildId = process.env.DISCORD_GUILD_ID;
  const botToken = process.env.DISCORD_BOT_TOKEN;
  const adminIds = (process.env.DISCORD_ADMIN_IDS || '').split(',').map(s => s.trim()).filter(Boolean);

  if (!clientId || !clientSecret || !siteUrl || !sessionSecret) {
    return { statusCode: 500, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      body: 'Configuração ausente: DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET e SITE_URL são obrigatórios.' };
  }

  const q = event.queryStringParameters || {};
  if (q.error) return redirectHome(siteUrl, '', 'discord_cancelled');
  if (!q.code || !q.state) return redirectHome(siteUrl, '', 'missing_code');

  const expectedState = getCookie(event.headers.cookie || event.headers.Cookie, 'te_oauth_state');
  if (!expectedState || expectedState !== q.state) return redirectHome(siteUrl, '', 'invalid_state');

  try {
    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'authorization_code',
        code: q.code,
        redirect_uri: redirectUri
      })
    });
    if (!tokenRes.ok) return redirectHome(siteUrl, '', 'token_error');
    const token = await tokenRes.json();

    const userRes = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${token.access_token}` }
    });
    if (!userRes.ok) return redirectHome(siteUrl, '', 'user_error');
    const user = await userRes.json();

    if (guildId && botToken && !adminIds.includes(user.id)) {
      const memberRes = await fetch(`https://discord.com/api/guilds/${guildId}/members/${user.id}`, {
        headers: { Authorization: `Bot ${botToken}` }
      });
      if (!memberRes.ok) return redirectHome(siteUrl, '', 'not_member');
    }

    const session = sign({
      id: user.id,
      username: user.username,
      name: user.global_name || user.username,
      avatar: user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png` : '',
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000
    }, sessionSecret);

    const sessionCookie = `te_session=${session}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800`;
    const clearState = 'te_oauth_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
    return {
      statusCode: 302,
      multiValueHeaders: { 'Set-Cookie': [sessionCookie, clearState], Location: [`${siteUrl}/`], 'Cache-Control': ['no-store'] },
      body: ''
    };
  } catch (err) {
    console.error('discord-callback:', err);
    return redirectHome(siteUrl, '', 'server_error');
  }
};
