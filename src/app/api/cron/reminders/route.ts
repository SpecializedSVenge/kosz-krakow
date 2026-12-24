import { getStore } from '@/db/store';
import { mailMode, matchesSecret } from '@/shared/settings';
import { runReminders } from '@/modules/reminders/run';

export const maxDuration = 120;
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (
    !secret ||
    !matchesSecret(request.headers.get('authorization'), 'Bearer ' + secret)
  )
    return new Response(null, { status: 401 });
  if (!process.env.TELEGRAM_BOT_TOKEN && mailMode() === 'off')
    return Response.json(
      { configured: false, sent: 0, skipped: 0, failed: 0 },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  const result = await runReminders(await getStore());
  return Response.json(result, {
    status: result.failed ? 503 : 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
