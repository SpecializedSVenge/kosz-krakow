import { timingSafeEqual } from 'node:crypto';

export function matchesSecret(actual: string | null, expected?: string) {
  if (!actual || !expected) return false;
  const bytes = Buffer.from(actual),
    target = Buffer.from(expected);
  return bytes.length === target.length && timingSafeEqual(bytes, target);
}

export function appUrl() {
  const base = process.env.APP_BASE_URL || 'http://localhost:3077';
  const url = new URL(base);
  if (!['https:', 'http:'].includes(url.protocol))
    throw new Error('Invalid APP_BASE_URL');
  return url.origin;
}
export function mailMode() {
  if (
    process.env.RESEND_API_KEY &&
    process.env.MAIL_FROM &&
    process.env.APP_BASE_URL
  )
    return 'resend';
  if (
    process.env.NODE_ENV === 'development' &&
    !process.env.VERCEL &&
    !process.env.RESEND_API_KEY
  )
    return 'preview';
  return 'off';
}
export function botName() {
  const name = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, '');
  return process.env.TELEGRAM_BOT_TOKEN && name && /^\w{5,32}$/i.test(name)
    ? name
    : null;
}
