import { z } from 'zod';
import { getStore } from '@/db/store';
import { requestEmail } from '@/modules/reminders/email';
import { lookup, scheduleQuery } from '@/modules/schedule/lookup';
import { mailMode } from '@/shared/settings';

const action = z.discriminatedUnion('action', [
  scheduleQuery
    .required()
    .extend({ action: z.literal('signup'), email: z.email().max(254) }),
  z.object({
    action: z.literal('confirm'),
    token: z.string().regex(/^[\w-]{43}$/),
  }),
  z.object({
    action: z.literal('stop'),
    token: z.string().regex(/^[\w-]{43}$/),
  }),
]);

export async function POST(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json')
    return new Response(null, { status: 415 });
  const input = action.safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });
  const data = input.data;
  try {
    if (data.action === 'signup') {
      const mode = mailMode();
      if (mode === 'off') return new Response(null, { status: 503 });
      const { address } = await lookup(data, mode === 'preview');
      const sent = await requestEmail(
        await getStore(),
        data.email.toLowerCase(),
        address,
      );
      if (!sent) return new Response(null, { status: 429 });
      return Response.json({ mode });
    }
    const store = await getStore();
    const ok = await (data.action === 'confirm'
      ? store.confirm(data.token)
      : store.unsubscribe(data.token));
    return new Response(null, { status: ok ? 204 : 410 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
