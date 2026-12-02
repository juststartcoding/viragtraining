import crypto from 'crypto';

/**
 * Encrypts small secrets (payment gateway keys) before they are stored in MongoDB.
 * AES-256-GCM with a key derived from CONFIG_SECRET (or JWT_SECRET).
 * If that server secret ever changes, stored values can no longer be read and
 * simply have to be entered again in the admin panel.
 */
const key = () => crypto.createHash('sha256').update(`virag-config:${process.env.CONFIG_SECRET || process.env.JWT_SECRET || ''}`).digest();

export function seal(plain) {
  if (!plain) return '';
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), data.toString('base64')].join('.');
}

/** Returns '' when empty or when it cannot be decrypted (wrong/changed server secret) */
export function open(sealed) {
  if (!sealed) return '';
  try {
    const [v, iv, tag, data] = sealed.split('.');
    if (v !== 'v1') return '';
    const d = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8');
  } catch {
    return '';
  }
}
