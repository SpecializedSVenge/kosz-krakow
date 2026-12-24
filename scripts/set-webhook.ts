import { appUrl } from '../src/shared/settings';
import { BotApiTelegramClient } from '../src/modules/telegram/client';
import { commands } from '../src/modules/telegram/service';

const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret } =
  process.env;
if (
  !token ||
  !secret ||
  !/^[\w-]{1,256}$/.test(secret) ||
  !appUrl().startsWith('https://')
)
  throw new Error(
    'Set a token, a valid webhook secret and HTTPS APP_BASE_URL.',
  );
const client = new BotApiTelegramClient(token);
await client.call('setWebhook', {
  url: appUrl() + '/api/telegram/webhook',
  secret_token: secret,
  allowed_updates: ['message', 'callback_query'],
  max_connections: 1,
});
await client.call('setMyCommands', {
  commands,
  scope: { type: 'all_private_chats' },
});
console.log('Telegram webhook registered for', appUrl());
