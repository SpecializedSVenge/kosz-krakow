import { z } from 'zod';
import { getSchedule, addressKey } from './mpo';
import type { Schedule } from './model';
import snapshot from './example.json';

export const scheduleQuery = z.object({
  id: z.coerce.number().int().positive().max(9999999999),
  key: z
    .string()
    .regex(/^[0-9a-f]{16}$/)
    .optional(),
});

export async function lookup(
  { id, key }: z.infer<typeof scheduleQuery>,
  allowExample = false,
) {
  try {
    const schedule = await getSchedule(id, key);
    return { ...schedule, key: addressKey(schedule.address), offline: false };
  } catch (error) {
    if (
      !allowExample ||
      id !== snapshot.address.id ||
      (key && key !== addressKey(snapshot.address))
    )
      throw error;
    return {
      ...(snapshot as Schedule),
      key: addressKey(snapshot.address),
      offline: true,
    };
  }
}
export type CalendarData = Awaited<ReturnType<typeof lookup>>;
