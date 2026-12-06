#!/usr/bin/env node
// One-time auth setup. Prompts for your password (nothing is echoed or saved) and prints
// the env values to paste into .env / Vercel:
//   AUTH_SECRET, AUTH_PASSWORD_HASH, AUTH_TOTP_SECRET (+ an otpauth:// link for your authenticator app)
//
//   node scripts/setup-auth.mjs                 # everything
//   node scripts/setup-auth.mjs --password-only # rotate just the password
//   node scripts/setup-auth.mjs --totp-only     # re-enrol the authenticator (new secret)
//   node scripts/setup-auth.mjs --qr            # show a QR for the AUTH_TOTP_SECRET already in .env
//
// Hash parameters mirror app/lib/auth/password.ts — keep them in sync.
import { randomBytes, scryptSync } from 'node:crypto';
import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';
import QRCode from 'qrcode';

const EMAIL = 'studio@krisaziabor.com';
const args = new Set(process.argv.slice(2));

const otpauthFor = (secret) =>
  `otpauth://totp/Library:${encodeURIComponent(EMAIL)}?secret=${secret}&issuer=Library&algorithm=SHA1&digits=6&period=30`;

async function printQr(uri) {
  // Small mode packs two rows per line so it fits a normal terminal; scan it with your authenticator app.
  console.log(await QRCode.toString(uri, { type: 'terminal', small: true, errorCorrectionLevel: 'M' }));
}

if (args.has('--qr')) {
  let secret = process.env.AUTH_TOTP_SECRET;
  if (!secret) {
    try {
      const env = readFileSync(new URL('../.env', import.meta.url), 'utf8');
      secret = env.match(/^AUTH_TOTP_SECRET=(.+)$/m)?.[1]?.trim().replace(/^["']|["']$/g, '');
    } catch {}
  }
  if (!secret) { console.error('No AUTH_TOTP_SECRET found in the environment or nextjs-app/.env.'); process.exit(1); }
  console.log('\nScan with your authenticator app (Library — ' + EMAIL + '):\n');
  await printQr(otpauthFor(secret));
  console.log('Clear your terminal afterwards (cmd+K) — this code is your second factor.');
  process.exit(0);
}
const doPassword = !args.has('--totp-only');
const doTotp = !args.has('--password-only');
const doSecret = !args.has('--totp-only') && !args.has('--password-only');

function prompt(question) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.startsWith(question)) process.stdout.write(s); };
    rl.question(question, (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer); });
  });
}

function base32(buf) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += alphabet[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += alphabet[(value << (5 - bits)) & 31];
  return out;
}

const lines = [];
if (doSecret) lines.push(`AUTH_SECRET=${randomBytes(48).toString('base64url')}`);
if (doSecret) lines.push(`AUTH_EMAIL=${EMAIL}`);

if (doPassword) {
  const pw = await prompt('Password: ');
  const confirm = await prompt('Confirm:  ');
  if (!pw || pw !== confirm) { console.error('Passwords empty or do not match.'); process.exit(1); }
  if (pw.length < 14) console.warn('Warning: use at least 14 characters (a passphrase is ideal).');
  const N = 2 ** 15, r = 8, p = 1;
  const salt = randomBytes(16);
  const hash = scryptSync(pw.normalize('NFKC'), salt, 64, { N, r, p, maxmem: 128 * N * r * 2 });
  lines.push(`AUTH_PASSWORD_HASH=${['scrypt', N, r, p, salt.toString('base64url'), hash.toString('base64url')].join(':')}`);
}

let otpauth = null;
if (doTotp) {
  const secret = base32(randomBytes(20));
  lines.push(`AUTH_TOTP_SECRET=${secret}`);
  otpauth = otpauthFor(secret);
}

console.log('\n# Paste into nextjs-app/.env (and Vercel project env):\n');
console.log(lines.join('\n'));
if (otpauth) {
  console.log('\n# Scan with your authenticator app (or enter AUTH_TOTP_SECRET manually: time-based, 6 digits, 30s):\n');
  await printQr(otpauth);
  console.log(otpauth);
}
console.log('\n# Treat these like passwords: don\'t commit them or paste them anywhere else.');
