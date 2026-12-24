import { setTimeout as sleep } from 'node:timers/promises';
import { getStore } from '../src/db/store';
import { BotApiTelegramClient } from '../src/modules/telegram/client';
import { handleUpdate, updateSchema } from '../src/modules/telegram/service';
import { runReminders } from '../src/modules/reminders/run';
import { mailMode } from '../src/shared/settings';

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token && mailMode() === 'off')
  throw new Error('Configure TELEGRAM_BOT_TOKEN or email first.');
const store = await getStore();
async function tick() {
  try {
    const stats = await runReminders(store);
    if (stats.sent || stats.failed) console.log('Reminders', stats);
  } catch {
    console.error('Reminder run failed. Will retry.');
  }
}
await tick();
setInterval(() => {
  if (new Date().getUTCMinutes() % 15 === 0) void tick();
}, 60000);
if (token) {
  const client = new BotApiTelegramClient(token);
  let offset = 0;
  let attempts = 0;
  console.log(
    'Polling Telegram. Use only one worker per bot, without a webhook.',
  );
  while (true) {
    try {
      const updates = (await client.call('getUpdates', {
        offset,
        timeout: 25,
        allowed_updates: ['message', 'callback_query'],
      })) as unknown[];
      for (const raw of updates) {
        const update = updateSchema.safeParse(raw);
        if (update.success) {
          try {
            await handleUpdate(store, client, update.data);
          } catch (error) {
            if (++attempts < 3) throw error;
            console.error(
              'Skipping one failed Telegram update after 3 attempts.',
            );
          }
        }
        attempts = 0;
        offset = (raw as { update_id: number }).update_id + 1;
      }
    } catch {
      console.error(
        'Telegram polling failed. Check token, network and webhook settings.',
      );
      await sleep(10000);
    }
  }
}
