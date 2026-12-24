import { z } from 'zod';
import { makeCalendar } from '@/modules/schedule/calendar';
import { lookup, scheduleQuery } from '@/modules/schedule/lookup';

export async function GET(request: Request) {
  const query = scheduleQuery
    .extend({
      day: z.iso.date().optional(),
      download: z.literal('1').optional(),
    })
    .safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return new Response(null, { status: 400 });
  const { day, download } = query.data;
  try {
    const schedule = await lookup(query.data, !!download);
    if (day && !schedule.pickups.some((p) => p.date === day))
      return new Response(null, { status: 404 });
    const body = makeCalendar(schedule, new Date(), day);
    return new Response(body, {
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition':
          (download ? 'attachment' : 'inline') +
          '; filename="Kosz-' +
          (day || schedule.address.id) +
          '.ics"',
        'Cache-Control': 'private, max-age=300',
      },
    });
  } catch {
    return new Response('График MPO временно недоступен', { status: 503 });
  }
}
