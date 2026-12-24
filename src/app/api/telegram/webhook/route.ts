import { getStore } from '@/db/store';
import { matchesSecret } from '@/shared/settings';
import { BotApiTelegramClient } from '@/modules/telegram/client';
import { handleUpdate, updateSchema } from '@/modules/telegram/service';

export async function POST(request: Request) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret } =
    process.env;
  if (!token || !secret) return new Response(null, { status: 503 });
  if (
    !matchesSecret(
      request.headers.get('x-telegram-bot-api-secret-token'),
      secret,
    )
  )
    return new Response(null, { status: 401 });
  const update = updateSchema.safeParse(await request.json().catch(() => null));
  if (!update.success) return new Response(null, { status: 400 });
  try {
    await handleUpdate(
      await getStore(),
      new BotApiTelegramClient(token),
      update.data,
    );
    return Response.json({ ok: true });
  } catch {
    return new Response(null, { status: 503 });
  }
}
