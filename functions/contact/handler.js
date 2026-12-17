'use strict';

const { createChallenge, verifySolution, pbkdf2 } = require('altcha/lib');

const ALTCHA = { algorithm: 'PBKDF2/SHA-256', cost: 5000, ttl: 300 };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LIMITS = { name: 100, email: 200, message: 5000 };

const env = (key) => {
  const value = process.env[key];
  if (!value) throw new Error(`Missing ${key}`);
  return value;
};

function cors(origin) {
  const allowed = (process.env.ALLOWED_ORIGINS || '').split(',').map((o) => o.trim());
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0] || '',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function reply(statusCode, headers, body) {
  return { statusCode, headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

function parse(event) {
  const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body || '';
  try {
    const data = JSON.parse(raw);
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

const field = (data, key) => (typeof data[key] === 'string' ? data[key].trim() : '');

function challenge() {
  return createChallenge({
    algorithm: ALTCHA.algorithm,
    cost: ALTCHA.cost,
    deriveKey: pbkdf2.deriveKey,
    hmacSignatureSecret: env('ALTCHA_HMAC_KEY'),
    expiresAt: Math.floor(Date.now() / 1000) + ALTCHA.ttl,
  });
}

async function verifyAltcha(payload) {
  try {
    const { challenge, solution } = JSON.parse(Buffer.from(payload, 'base64').toString('utf8'));
    if (challenge?.parameters?.algorithm !== ALTCHA.algorithm || !solution) return false;
    const result = await verifySolution({ challenge, solution, deriveKey: pbkdf2.deriveKey, hmacSignatureSecret: env('ALTCHA_HMAC_KEY') });
    return result.verified;
  } catch {
    return false;
  }
}

async function send({ name, email, message }) {
  const region = process.env.TEM_REGION || 'fr-par';
  const res = await fetch(`https://api.scaleway.com/transactional-email/v1alpha1/regions/${region}/emails`, {
    method: 'POST',
    headers: { 'X-Auth-Token': env('TEM_SECRET_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      project_id: env('TEM_PROJECT_ID'),
      from: { email: env('MAIL_FROM'), name: 'Painted Polygons website' },
      to: [{ email: env('MAIL_TO') }],
      subject: `Contact: ${name}`,
      text: `From: ${name} <${email}>\n\n${message}`,
      additional_headers: [{ key: 'Reply-To', value: email }],
    }),
  });
  if (!res.ok) throw new Error(`TEM ${res.status}: ${await res.text()}`);
}

async function handle(event) {
  const headers = event.headers || {};
  const origin = headers.origin || headers.Origin || '';
  const head = cors(origin);

  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: head, body: '' };
  if (event.httpMethod === 'GET') {
    try {
      return reply(200, { ...head, 'Cache-Control': 'no-store' }, await challenge());
    } catch (err) {
      console.error(err);
      return reply(500, head, { error: 'Unavailable' });
    }
  }
  if (event.httpMethod !== 'POST') return reply(405, head, { error: 'Method not allowed' });

  const data = parse(event);
  if (!data) return reply(400, head, { error: 'Invalid request' });

  if (field(data, 'website')) return reply(200, head, { ok: true });

  const name = field(data, 'name').replace(/\s+/g, ' ');
  const email = field(data, 'email');
  const message = field(data, 'message');
  const proof = field(data, 'altcha');

  if (!name || name.length > LIMITS.name) return reply(400, head, { error: 'Please add your name.' });
  if (!EMAIL.test(email) || email.length > LIMITS.email) return reply(400, head, { error: 'Please check your email address.' });
  if (message.length < 10 || message.length > LIMITS.message) return reply(400, head, { error: 'Messages need between 10 and 5000 characters.' });
  if (!proof) return reply(400, head, { error: 'The spam check did not finish. Please try again.' });

  try {
    if (!(await verifyAltcha(proof))) return reply(403, head, { error: 'The spam check failed. Please try again.' });
    await send({ name, email, message });
    return reply(200, head, { ok: true });
  } catch (err) {
    console.error(err);
    return reply(502, head, { error: 'Your message could not be sent. Please try again later.' });
  }
}

module.exports = { handle };
