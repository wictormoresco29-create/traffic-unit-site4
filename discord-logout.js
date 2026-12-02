exports.handler = async () => {
  const siteUrl = (process.env.SITE_URL || '').replace(/\/+$/, '');
  return {
    statusCode: 302,
    headers: {
      Location: `${siteUrl}/`,
      'Set-Cookie': 'te_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0',
      'Cache-Control': 'no-store'
    },
    body: ''
  };
};
