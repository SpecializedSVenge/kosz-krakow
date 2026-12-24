import { lookup, scheduleQuery } from '@/modules/schedule/lookup';
export async function GET(request: Request) {
  const query = scheduleQuery.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!query.success) return new Response(null, { status: 400 });
  try {
    return Response.json(await lookup(query.data), {
      headers: { 'Cache-Control': 'private, max-age=120' },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
