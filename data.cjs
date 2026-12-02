const crypto = require('crypto');
const { getStore } = require('@netlify/blobs');

const store = () => getStore('traffic-unit-data');
const roles = [
  'Chief of Traffic Enforcement', '(TRAFFIC) Assistant Chief', '(TRAFFIC) Coordinator',
  '(TRAFFIC) Senior', '(TRAFFIC) Officer Veteran', '(TRAFFIC) Officer', '(TRAFFIC) Probationary'
];
const collections = new Set([
  'members', 'blitz', 'reports', 'boletins', 'notices', 'aduanaReports', 'logs',
  'quinzenalHistory'
]);
const defaultSettings = {
  title: 'TE', kicker: 'TRAFFIC ENFORCEMENT', subtitle: 'TRAFFIC ENFORCEMENT (T.E)',
  slogan: 'Ordem • Disciplina • Segurança', logo: '', video: '', cinematic: '1',
  music: '', volume: '0.30', musicEnabled: '0', rules: ''
};

function response(statusCode, payload) {
  return { statusCode, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, body: JSON.stringify(payload) };
}
function fail(statusCode, message) { const e = new Error(message); e.statusCode = statusCode; throw e; }
function cookieValue(header, name) {
  const pair = (header || '').split(';').map(x => x.trim()).find(x => x.startsWith(`${name}=`));
  if (!pair) return '';
  try { return decodeURIComponent(pair.slice(name.length + 1)); } catch { return ''; }
}
function verifySession(event) {
  const secret = process.env.SESSION_SECRET || process.env.DISCORD_CLIENT_SECRET;
  if (!secret) fail(500, 'SESSION_SECRET (ou DISCORD_CLIENT_SECRET) não está configurado no Netlify.');
  const token = cookieValue(event.headers?.cookie || event.headers?.Cookie, 'te_session');
  const [body, signature, extra] = token.split('.');
  if (!body || !signature || extra) fail(401, 'Sessão ausente. Entre novamente com o Discord.');
  const expected = crypto.createHmac('sha256', secret).update(body).digest();
  let supplied;
  try { supplied = Buffer.from(signature, 'base64url'); } catch { fail(401, 'Sessão inválida. Entre novamente com o Discord.'); }
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) fail(401, 'Assinatura da sessão inválida. Entre novamente com o Discord.');
  let session;
  try { session = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { fail(401, 'Sessão inválida. Entre novamente com o Discord.'); }
  if (!/^\d{5,25}$/.test(String(session.id || '')) || Number(session.exp) <= Date.now()) fail(401, 'Sessão expirada. Entre novamente com o Discord.');
  return session;
}
function adminIds() { return new Set((process.env.DISCORD_ADMIN_IDS || '').split(',').map(x => x.trim()).filter(Boolean)); }
function normalizeRole(value) {
  const aliases = {
    'CBP Commander': roles[0], 'CBP Deputy Commander': roles[1], 'CBP Customs Coordinator': roles[2],
    'CBP Defense Agent III': roles[3], 'CBP Defense Agent II': roles[4],
    'CBP Defense Agent I': roles[5], 'CBP Probationary Agent': roles[6],
    'Chief of T.E': roles[0], 'Assistant Chief': roles[1], Coordinator: roles[2],
    Senior: roles[3], 'Officer Veteran': roles[4], Officer: roles[5], Probationary: roles[6]
  };
  const role = aliases[String(value || '')] || String(value || '');
  return roles.includes(role) ? role : roles[6];
}
function canAdmin(user) { return !!user?.admin; }
function canDeactivate(user) { return !!user?.canDeactivate; }
function profileKey(id) { return `profiles/${id}`; }
function recordKey(collection, id) { return `${collection}/${id}`; }
async function readJson(key, fallback = null) {
  const value = await store().get(key);
  if (value == null) return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
}
async function writeJson(key, value) { await store().set(key, JSON.stringify(value)); return value; }
async function listJson(prefix) {
  const { blobs } = await store().list({ prefix: `${prefix}/` });
  const rows = await Promise.all(blobs.map(async item => readJson(item.key)));
  return rows.filter(Boolean);
}
async function logAction(user, action, collection, recordId) {
  const row = { id: crypto.randomUUID(), action, collection, recordId, actorId: user.id, actorName: user.name || user.username, createdAt: new Date().toISOString() };
  await writeJson(recordKey('logs', row.id), row);
}
async function userContext(session) {
  const db = store();
  const profile = await readJson(profileKey(session.id), {});
  const members = await listJson('members');
  const member = members.find(x => String(x.discordId || x.id) === String(session.id)) || {};
  const moderators = await listJson('moderators');
  const banned = (await listJson('bans')).find(x => String(x.discordId || x.id) === String(session.id) && x.active);
  if (banned || profile.disabled) fail(403, 'Esta conta está desativada no site. Procure a administração.');
  const isConfiguredAdmin = adminIds().has(String(session.id));
  const role = normalizeRole(member.role || profile.role || roles[6]);
  const isRoleAdmin = roles.indexOf(role) <= 2;
  const isModerator = moderators.some(x => String(x.discordId || x.id) === String(session.id));
  const admin = isConfiguredAdmin || isRoleAdmin || isModerator;
  const registrationComplete = !!(profile.name && profile.badge && profile.patente);
  const approvalStatus = isConfiguredAdmin ? 'approved' : (profile.approvalStatus || 'pending');
  return {
    id: String(session.id), discordId: String(session.id), username: session.username || '',
    accountName: session.username || '', name: profile.name || member.name || session.name || session.username || '',
    characterName: profile.name || member.name || session.name || session.username || '',
    avatarUrl: session.avatar || '', customAvatar: profile.customAvatar || '',
    badge: profile.badge || member.badge || '', patente: profile.patente || member.patente || '',
    role, status: 'Online', registrationComplete, approvalStatus,
    approved: approvalStatus === 'approved', disabled: !!profile.disabled,
    admin, moderator: admin, canEditHierarchy: admin,
    canDeactivate: isConfiguredAdmin || roles.indexOf(role) <= 1
  };
}
async function ensureApproved(user) {
  if (!user.approved || !user.registrationComplete) fail(403, 'Seu cadastro ainda precisa ser preenchido e aprovado pela administração.');
}
async function syncMember(profile) {
  const items = await listJson('members');
  const old = items.find(x => String(x.discordId || x.id) === String(profile.discordId));
  const member = {
    ...(old || {}), id: old?.id || profile.discordId, discordId: profile.discordId,
    name: profile.name, badge: profile.badge, patente: profile.patente,
    role: normalizeRole(profile.role), status: old?.status || 'Online'
  };
  await writeJson(recordKey('members', member.id), member);
}
async function calcFortnightlyReport() {
  const now = new Date();
  const periodStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() >= 16 ? 16 : 1);
  const periodEnd = now;
  const inPeriod = row => { const d = new Date(row.createdAt || row.date || row.dateTime || 0); return d >= periodStart && d <= new Date(periodEnd.getTime() + 86400000); };
  const seizures = (await listJson('boletins')).filter(inPeriod);
  const frontiers = (await listJson('blitz')).filter(inPeriod);
  const tally = (rows, field) => {
    const map = new Map();
    for (const row of rows) { const key = String(row[field] || 'Não informado'); map.set(key, (map.get(key) || 0) + 1); }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  };
  return {
    periodStart: periodStart.toLocaleDateString('pt-BR'), periodEnd: periodEnd.toLocaleDateString('pt-BR'), generatedAt: new Date().toISOString(),
    seizures: { total: seizures.length, byQru: tally(seizures, 'qru'), byOfficer: tally(seizures, 'officer') },
    frontiers: { total: frontiers.length, byLocation: tally(frontiers, 'location'), byOfficer: tally(frontiers, 'responsible') }
  };
}
async function getCollection(name, user) {
  if (name === 'me') return user;
  if (name === 'public-members') return (await listJson('members')).filter(x => x.name).map(x => ({ name: x.name, badge: x.badge || '', patente: x.patente || '', role: x.role || roles[6], status: x.status || 'Offline' }));
  if (name === 'public-settings') {
    const s = { ...defaultSettings, ...(await readJson('settings/main', {})) };
    return { title: s.title, kicker: s.kicker, subtitle: s.subtitle, slogan: s.slogan, logo: s.logo, video: s.video, cinematic: s.cinematic, music: s.music, volume: s.volume, musicEnabled: s.musicEnabled };
  }
  if (name === 'settings') return { ...defaultSettings, ...(await readJson('settings/main', {})) };
  if (name === 'profile') return await readJson(profileKey(user.id), {});
  if (name === 'applications') { if (!canAdmin(user)) fail(403, 'Somente a administração pode consultar cadastros.'); return (await listJson('profiles')).filter(x => x.registrationComplete || x.approvalStatus); }
  if (name === 'moderators' || name === 'bans') { if (!canAdmin(user)) fail(403, 'Somente a administração pode consultar esta lista.'); return await listJson(name); }
  if (name === 'export') { if (!canDeactivate(user)) fail(403, 'Somente Commander ou Assistant Chief podem exportar.'); const out = {}; for (const c of collections) out[c] = await listJson(c); out.profiles = await listJson('profiles'); out.settings = await readJson('settings/main', defaultSettings); return out; }
  if (name === 'storage-test') return await readJson('meta/storage-test');
  if (name === 'fortnightlyReport') { if (!canAdmin(user)) fail(403, 'Acesso administrativo restrito.'); return await calcFortnightlyReport(); }
  if (name === 'quinzenalHistory') { if (!canAdmin(user)) fail(403, 'Acesso administrativo restrito.'); return await listJson('quinzenalHistory'); }
  if (!collections.has(name)) fail(404, `Coleção desconhecida: ${name}`);
  await ensureApproved(user);
  if (name === 'logs' && !canAdmin(user)) fail(403, 'Acesso administrativo restrito.');
  return await listJson(name);
}
async function handleWrite(name, event, user) {
  const method = event.httpMethod;
  const id = String(event.queryStringParameters?.id || '').slice(0, 100);
  let body = {};
  try { body = event.body ? JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body) : {}; }
  catch { fail(400, 'Corpo JSON inválido.'); }

  if (name === 'profile' && method === 'PUT') {
    if (typeof body.name !== 'string' || body.name.trim().length < 2 || !body.badge || !body.patente) fail(400, 'Informe nome, badge e patente válidos.');
    const old = await readJson(profileKey(user.id), {});
    const profile = {
      ...old, discordId: user.id, name: body.name.trim().slice(0, 80), badge: String(body.badge).trim().slice(0, 40),
      patente: String(body.patente).trim().slice(0, 40), role: old.role || roles[6],
      approvalStatus: old.approvalStatus === 'approved' ? 'approved' : (user.admin ? 'approved' : 'pending'),
      registrationComplete: true, disabled: false, updatedAt: new Date().toISOString()
    };
    await writeJson(profileKey(user.id), profile);
    if (profile.approvalStatus === 'approved') await syncMember(profile);
    return { ...profile, registrationDiscordNotification: 'not_configured' };
  }
  if (name === 'heartbeat' && method === 'POST') {
    await writeJson(`activity/${user.id}`, { discordId: user.id, lastSeenAt: new Date().toISOString() }); return { ok: true };
  }
  if (name === 'settings') {
    if (!canAdmin(user)) fail(403, 'Somente a administração pode alterar as configurações.');
    if (method !== 'PUT') fail(405, 'Método não permitido.');
    const current = { ...defaultSettings, ...(await readJson('settings/main', {})) };
    const next = {};
    for (const key of Object.keys(defaultSettings)) next[key] = typeof body[key] === 'string' ? body[key].slice(0, key === 'rules' ? 20000 : 2000) : current[key];
    await writeJson('settings/main', next); await logAction(user, 'update', name); return next;
  }
  if (name === 'storage-test') {
    if (!canAdmin(user)) fail(403, 'Somente a administração pode testar o storage.');
    if (method === 'POST') return await writeJson('meta/storage-test', { testedAt: new Date().toISOString() });
    if (method === 'DELETE') { await store().delete('meta/storage-test'); return { ok: true }; }
  }
  if (name === 'moderators') {
    if (!canAdmin(user)) fail(403, 'Somente a administração pode gerenciar moderadores.');
    if (method === 'POST') { if (!/^\d{5,25}$/.test(String(body.discordId || ''))) fail(400, 'ID Discord inválido.'); const row = { id: String(body.discordId), discordId: String(body.discordId), name: String(body.name || '').slice(0, 80), createdAt: new Date().toISOString() }; await writeJson(recordKey(name, row.id), row); return row; }
    if (method === 'DELETE' && id) { await store().delete(recordKey(name, id)); return { ok: true }; }
    fail(405, 'Método não permitido.');
  }
  if (name === 'bans') {
    if (!canAdmin(user)) fail(403, 'Somente a administração pode gerenciar banimentos.');
    if (method === 'POST') { const discordId = String(body.discordId || ''); if (!/^\d{5,25}$/.test(discordId) || !body.reason) fail(400, 'Informe ID Discord e motivo.'); const row = { id: discordId, discordId, name: String(body.name || '').slice(0, 80), reason: String(body.reason).slice(0, 500), active: true, createdAt: new Date().toISOString(), createdBy: user.id, createdByName: user.name }; await writeJson(recordKey(name, discordId), row); return row; }
    if (method === 'DELETE' && id) { const old = await readJson(recordKey(name, id)); if (old) await writeJson(recordKey(name, id), { ...old, active: false, unbannedAt: new Date().toISOString(), unbannedBy: user.id }); return { ok: true }; }
    fail(405, 'Método não permitido.');
  }
  if (name === 'applications') {
    if (!canAdmin(user)) fail(403, 'Somente a administração pode revisar cadastros.');
    if (method !== 'POST' || !id) fail(400, 'Solicitação de cadastro inválida.');
    const profile = await readJson(profileKey(id)); if (!profile) fail(404, 'Cadastro não encontrado.');
    const action = String(body.action || '');
    if (action === 'approve') profile.approvalStatus = 'approved';
    else if (action === 'reject') profile.approvalStatus = 'rejected';
    else if (action === 'deactivate') { if (!canDeactivate(user)) fail(403, 'Somente Commander e Assistant Chief podem desativar contas.'); profile.disabled = true; profile.approvalStatus = 'disabled'; }
    else if (action === 'reactivate') { if (!canDeactivate(user)) fail(403, 'Somente Commander e Assistant Chief podem reativar contas.'); profile.disabled = false; profile.approvalStatus = 'approved'; }
    else fail(400, 'Ação inválida.');
    profile.reviewedAt = new Date().toISOString(); profile.reviewedBy = user.id;
    await writeJson(profileKey(id), profile);
    if (profile.approvalStatus === 'approved' && !profile.disabled) await syncMember(profile);
    return profile;
  }

  if (!collections.has(name)) fail(404, `Coleção desconhecida: ${name}`);
  await ensureApproved(user);
  const hierarchyOnly = ['members'].includes(name);
  if (hierarchyOnly && !user.canEditHierarchy) fail(403, 'Somente a administração pode editar a hierarquia.');
  if (['notices', 'quinzenalHistory'].includes(name) && !canAdmin(user)) fail(403, 'Somente a administração pode alterar esta coleção.');
  if (name === 'logs') fail(403, 'Os registros de auditoria são somente leitura.');
  if (method === 'GET') return id ? await readJson(recordKey(name, id)) : await listJson(name);
  if (method === 'POST') {
    const recordId = String(body.id || crypto.randomUUID()).slice(0, 100);
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(recordId)) fail(400, 'ID do registro inválido.');
    const row = { ...body, id: recordId, createdAt: body.createdAt || new Date().toISOString(), authorId: body.authorId || user.id, authorName: body.authorName || user.name };
    await writeJson(recordKey(name, recordId), row); await logAction(user, 'create', name, recordId); return row;
  }
  if (method === 'PUT') {
    const recordId = id || String(body.id || ''); if (!recordId) fail(400, 'ID do registro obrigatório.');
    const old = await readJson(recordKey(name, recordId)); if (!old && name !== 'members') fail(404, 'Registro não encontrado.');
    if (old && !user.canEditHierarchy && String(old.authorId || '') !== user.id) fail(403, 'Você não pode alterar este registro.');
    const row = { ...(old || {}), ...body, id: recordId, updatedAt: new Date().toISOString() };
    await writeJson(recordKey(name, recordId), row); await logAction(user, 'update', name, recordId); return row;
  }
  if (method === 'DELETE') {
    if (!id) fail(400, 'ID do registro obrigatório.');
    const old = await readJson(recordKey(name, id));
    if (old && !user.canEditHierarchy && String(old.authorId || '') !== user.id) fail(403, 'Você não pode excluir este registro.');
    await store().delete(recordKey(name, id)); await logAction(user, 'delete', name, id); return { ok: true };
  }
  fail(405, 'Método não permitido.');
}

exports.handler = async event => {
  try {
    const name = String(event.queryStringParameters?.collection || '');
    if (['public-settings', 'public-members'].includes(name) && event.httpMethod === 'GET') return response(200, await getCollection(name, null));
    const session = verifySession(event);
    const user = await userContext(session);
    if (event.httpMethod === 'GET') return response(200, await getCollection(name, user));
    return response(200, await handleWrite(name, event, user));
  } catch (error) {
    console.error('data function:', error);
    return response(error.statusCode || 500, { error: error.message || 'Erro interno ao acessar os dados.' });
  }
};
exports.resolveUser = async event => {
  const user = await userContext(verifySession(event));
  await ensureApproved(user);
  return user;
};
