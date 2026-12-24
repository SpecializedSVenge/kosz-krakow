import type { Store } from '@/db/store';
import { appUrl, mailMode } from '@/shared/settings';
import { hashOpaqueToken } from '@/shared/opaque-token';
import type { Address } from '@/modules/schedule/model';
import { mkdir, writeFile } from 'node:fs/promises';

type Email = { to: string; subject: string; text: string; key: string };
export async function sendEmail({ to, subject, text, key }: Email) {
  const mode = mailMode();
  if (mode === 'preview') {
    await mkdir('.data/outbox', { recursive: true, mode: 0o700 });
    await writeFile(
      '.data/outbox/' + hashOpaqueToken(key) + '.txt',
      [to, subject, '', text].join('\n'),
      { mode: 0o600 },
    );
    return;
  }
  if (mode !== 'resend') throw new Error('Email is not configured');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
      'Content-Type': 'application/json',
      'Idempotency-Key': key,
    },
    body: JSON.stringify({
      from: process.env.MAIL_FROM,
      to: [to],
      subject,
      text,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Email delivery failed');
}

export async function requestEmail(
  store: Store,
  to: string,
  address: Address,
  send = sendEmail,
) {
  const lock = await store.claim('confirm:' + hashOpaqueToken(to), 5 * 60_000);
  if (!lock) return false;
  try {
    const token = await store.challenge(to, address);
    await send({
      to,
      key: 'confirm-' + hashOpaqueToken(token),
      subject: 'Подтвердите напоминания Kosz',
      text: [
        `Нужны напоминания для ${address.label}, Kraków?`,
        'Накануне вывоза с 20:00 до 20:59 мы пришлём список отходов. Эта подписка заменит предыдущий адрес на этой почте.',
        '',
        appUrl() + '/email/confirm#' + token,
        '',
        'Ссылка действует 24 часа. Если вы не запрашивали напоминания, просто проигнорируйте это письмо.',
      ].join('\n'),
    });
    return true;
  } catch (error) {
    await lock.release();
    throw error;
  }
}
