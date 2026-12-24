import { z } from 'zod';
import { hashOpaqueToken } from '@/shared/opaque-token';
import { MPO, kinds, type Address, type Bin, type Schedule } from './model';

const property = z
  .object({
    id: z.coerce.number().int().positive(),
    full_address: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .regex(/^[^\n\r]+$/),
    property_type: z.string().trim().max(20),
  })
  .transform(({ id, full_address, property_type }): Address => ({
    id,
    type: property_type,
    label: full_address
      .replace(/^ul\.\s*/i, '')
      .replace(
        /(\d)\s*([a-z])(?=\/|$)/gi,
        (_, n, letter) => n + letter.toUpperCase(),
      )
      .trim(),
  }));

const flag = z
  .union([
    z.literal(1),
    z.literal(0),
    z.literal('0'),
    z.literal('1'),
    z.boolean(),
  ])
  .transform((v) => Number(v) === 1);
const record = z.object({
  pickup_date: z.iso.date(),
  f_black: flag,
  f_brown: flag,
  f_blue: flag,
  f_green: flag,
  f_yellow: flag,
  f_garden: flag,
  f_barrel: flag,
});

export function parseSchedule(data: unknown): Schedule {
  const { property: address, pickups } = z
    .object({ property, pickups: z.array(record) })
    .parse(data);
  const days = new Map<string, Set<Bin>>();
  for (const row of pickups) {
    const collected = days.get(row.pickup_date) ?? new Set<Bin>();
    for (const key of kinds) if (row[`f_${key}`]) collected.add(key);
    if (collected.size) days.set(row.pickup_date, collected);
  }
  return {
    address,
    pickups: [...days.keys()].sort().map((date) => ({
      date,
      bins: kinds.filter((key) => days.get(date)!.has(key)),
    })),
  };
}

// The public lookup returns numeric row IDs. Keep a second identifier so that
// a reimport by MPO cannot silently redirect an existing reminder to another home.
export function addressKey(address: Address) {
  return hashOpaqueToken(address.label + '|' + address.type).slice(0, 16);
}

async function request(params: Record<string, string>) {
  const url = new URL('api.php', MPO);
  url.search = new URLSearchParams(params).toString();
  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
  });
  if (!response.ok) throw new Error('MPO unavailable');
  return response.json() as Promise<unknown>;
}

export async function searchAddress(input: string) {
  const q = input
    .trim()
    .replace(/^(?:krak[oó]w[ ,]+)?(?:ul\.?(?:ica)?\s+)?/i, '')
    .replace(/,?\s+krak[oó]w$/i, '')
    .trim();
  if (q.length < 2 || q.length > 100) return [];
  return z.array(property).parse(await request({ action: 'search', q }));
}

export async function getSchedule(
  id: number,
  expectedKey?: string,
): Promise<Schedule> {
  const schedule = parseSchedule(
    await request({ action: 'schedule', property_id: String(id) }),
  );
  if (
    schedule.address.id !== id ||
    (expectedKey && expectedKey !== addressKey(schedule.address))
  )
    throw new Error('MPO address changed');
  return schedule;
}
