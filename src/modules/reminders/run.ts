import type { Store, Subscriber } from '@/db/store';
import { appUrl } from '@/shared/settings';
import { hashOpaqueToken } from '@/shared/opaque-token';
import { addressKey, getSchedule } from '@/modules/schedule/mpo';
import {
  binNames,
  displayDate,
  reminder,
  shiftDay,
  warsaw,
  type Pickup,
  type Schedule,
} from '@/modules/schedule/model';
import { BotApiTelegramClient } from '@/modules/telegram/client';
import { sendEmail } from './email';

async function deliver(sub: Subscriber, pickup: Pickup, key: string) {
  const text = reminder(sub.address, pickup);
  if (sub.channel === 'email') {
    return sendEmail({
      to: sub.destination,
      key,
      subject: `Завтра, ${displayDate(pickup.date)} · ${binNames(pickup)}`,
      text:
        text +
        '\n\nКалендарь · ' +
        appUrl() +
        '/?id=' +
        sub.address.id +
        '&key=' +
        addressKey(sub.address) +
        '\nОтключить письма · ' +
        appUrl() +
        '/email/stop#' +
        sub.unsubscribe,
    });
  }
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error('Telegram not configured');
  return new BotApiTelegramClient(token).sendMessage(
    sub.destination,
    text + '\n\n/stop — отписаться',
  );
}

export async function runReminders(
  store: Store,
  now = new Date(),
  load = getSchedule,
  send = deliver,
) {
  const result = { sent: 0, failed: 0, skipped: 0 };
  const { date, hour } = warsaw(now);
  if (hour < 20 || hour >= 23) return result;
  await store.cleanup();
  const tomorrow = shiftDay(date, 1);
  const byAddress = new Map<string, Subscriber[]>();
  for (const sub of await store.list()) {
    const key = sub.address.id + '_' + addressKey(sub.address);
    if (!byAddress.has(key)) byAddress.set(key, []);
    byAddress.get(key)!.push(sub);
  }
  const groups = [...byAddress.values()];
  async function processGroups() {
    for (let people = groups.pop(); people; people = groups.pop()) {
      const address = people[0].address;
      let schedule: Schedule | null | undefined;
      for (const sub of people) {
        const key =
          'pickup-' +
          hashOpaqueToken(
            [sub.channel, sub.destination, tomorrow, addressKey(address)].join(
              '|',
            ),
          );
        const lease = await store.claim(key, 120000);
        if (!lease) {
          result.skipped++;
          continue;
        }
        // Avoid refreshing the same schedule for every retry of an evening job.
        if (schedule === undefined) {
          schedule = await load(address.id, addressKey(address)).catch(
            () => null,
          );
        }
        if (!schedule) {
          await lease.release();
          result.failed++;
          continue;
        }
        const pickup = schedule.pickups.find((p) => p.date === tomorrow);
        if (!pickup) {
          await lease.finish(60 * 60_000);
          result.skipped++;
          continue;
        }
        if (!(await store.isActive(sub))) {
          await lease.release();
          result.skipped++;
          continue;
        }
        try {
          await send(sub, pickup, key);
        } catch {
          await lease.release();
          result.failed++;
          continue;
        }
        await lease.finish(3 * 86400000);
        result.sent++;
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(3, groups.length) }, processGroups),
  );
  return result;
}
