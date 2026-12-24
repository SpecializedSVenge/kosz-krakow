import { searchAddress } from '@/modules/schedule/mpo';

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  if (q.length < 2 || q.length > 100)
    return new Response(null, { status: 400 });
  try {
    return Response.json(await searchAddress(q), {
      headers: { 'Cache-Control': 'private, max-age=120' },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
