import crypto from 'node:crypto';

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

export function validEmail(email) {
  return typeof email === 'string' &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function validPhone(phone) {
  return typeof phone === 'string' &&
    /^[0-9+()\-\s]{8,20}$/.test(phone);
}

export function validDateTime(date, time) {
  if (
    typeof date !== 'string' ||
    typeof time !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^\d{2}:\d{2}$/.test(time)
  ) return false;

  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);

  const check = new Date(Date.UTC(year, month - 1, day));

  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59
  ) return false;

  const dateObj = new Date(`${date}T${time}:00+05:30`);
  return Number.isFinite(dateObj.getTime()) &&
    dateObj.getTime() > Date.now();
}

export function validPrice(value) {
  return Number.isFinite(Number(value)) &&
    Number(value) >= 0 &&
    Number(value) <= 1000000;
}

export function verifyHmac(body, signature, secret) {
  if (!body || !signature || !secret) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(body)
    .digest('hex');

  const a = Buffer.from(expected);
  const b = Buffer.from(signature);

  return a.length === b.length &&
    crypto.timingSafeEqual(a, b);
}
