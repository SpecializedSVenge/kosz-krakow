import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET as calendar } from '@/app/api/calendar.ics/route';
import { getSchedule, parseSchedule, searchAddress, addressKey } from './mpo';
import { makeCalendar } from './calendar';
import { lookup } from './lookup';
import { shiftDay, warsaw, type Schedule } from './model';
import example from './example.json';

const property = {
  id: 999,
  full_address: 'ul. Podłużna 38 b/2',
  property_type: 'DJ',
};
const row = {
  pickup_date: '2027-05-31',
  f_yellow: 0,
  f_blue: 0,
  f_green: '0',
  f_brown: 1,
  f_black: 0,
  f_garden: false,
  f_barrel: 0,
};
const now = new Date('2026-12-18T16:07:00Z');
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('MPO', () => {
  it('cleans the query and displays the official building, including suffix', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json([property]));
    vi.stubGlobal('fetch', fetcher);
    expect(await searchAddress('Kraków, ul. Podluzna 38b/2')).toEqual([
      { id: 999, label: 'Podłużna 38B/2', type: 'DJ' },
    ]);
    expect(fetcher.mock.calls[0][0].searchParams.get('q')).toBe(
      'Podluzna 38b/2',
    );
  });
  it('merges fractions and days, skips zero flags and sorts by date', () => {
    const pickups = [
      row,
      { ...row, f_black: '1', f_garden: 1 },
      { ...row, pickup_date: '2027-05-10', f_brown: '0', f_barrel: 1 },
      { ...row, pickup_date: '2027-01-01', f_brown: 0 },
    ];
    expect(parseSchedule({ property, pickups }).pickups).toEqual([
      { date: '2027-05-10', bins: ['barrel'] },
      { date: '2027-05-31', bins: ['brown', 'black', 'garden'] },
    ]);
  });
  it('fails closed on impossible dates and unexpected fraction values', () => {
    for (const bad of [
      { pickup_date: '2027-02-29' },
      { f_yellow: 2 },
      { f_green: null },
    ])
      expect(() =>
        parseSchedule({ property, pickups: [{ ...row, ...bad }] }),
      ).toThrow();
  });
  it('does not deliver another building’s schedule under a reassigned ID', async () => {
    vi.stubGlobal('fetch', async () =>
      Response.json({ property, pickups: [row] }),
    );
    await expect(getSchedule(998)).rejects.toThrow('address changed');
    await expect(
      getSchedule(
        999,
        addressKey({ ...example.address, label: 'Another house' }),
      ),
    ).rejects.toThrow('address changed');
  });
  it('only serves a dated snapshot to the example address, never to the live feed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const query = { id: example.address.id, key: addressKey(example.address) };
    expect((await lookup(query, true)).offline).toBe(true);
    await expect(lookup(query)).rejects.toThrow();
    await expect(lookup({ id: query.id + 1 }, true)).rejects.toThrow();
    await expect(lookup({ ...query, key: 'bad' }, true)).rejects.toThrow();
  });
});

describe('iCalendar', () => {
  it('creates exactly 92 future reminders, including Saturday, year end and June 30', () => {
    const file = makeCalendar(example as Schedule, now);
    expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(92);
    expect(file.match(/BEGIN:VALARM/g)).toHaveLength(92);
    expect(new Set(file.match(/UID:.+/g)).size).toBe(92);
    expect(file).toContain('DTSTART:20261219T050000Z');
    expect(file).toContain('DTSTART:20270630T040000Z');
    expect(file).not.toContain('DTSTART:20261217');
    expect(file).toContain('DTSTART:20271230T050000Z');
    expect(
      file.split('\r\n').every((line) => Buffer.byteLength(line) <= 75),
    ).toBe(true);
    const single = makeCalendar(example as Schedule, now, '2026-12-31').replace(
      /\r\n /g,
      '',
    );
    expect(single.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(single).toContain(
      'Биоотходы\\, Бумага\\, Пластик и металл\\, Стекло',
    );
    expect(single).not.toContain('Смешанные');
  });
  it.each([
    ['2027-03-28', '040000', '9'],
    ['2027-10-31', '050000', '11'],
    ['2027-06-02', '040000', '10'],
  ])(
    'anchors the alarm to 20:00 in Kraków on the eve of %s',
    (date, time, delta) => {
      const file = makeCalendar(
        { address: example.address, pickups: [{ date, bins: ['black'] }] },
        now,
      );
      expect(file).toContain(
        'DTSTART:' + date.replaceAll('-', '') + 'T' + time + 'Z',
      );
      expect(file).toContain('TRIGGER:-PT' + delta + 'H');
    },
  );
  it('shifts a civil date across years independently of server time', () => {
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(warsaw(new Date('2026-12-31T23:15:00Z'))).toEqual({
      date: '2027-01-01',
      hour: 0,
    });
  });
  it('serves a single requested date and rejects unknown days and bad IDs', async () => {
    vi.stubGlobal('fetch', async () =>
      Response.json({ property, pickups: [row] }),
    );
    const request = (suffix: string) =>
      calendar(new Request('https://kosz.test/api/calendar.ics?' + suffix));
    const result = await request('id=999&day=2027-05-31&download=1');
    expect(result.headers.get('content-type')).toContain('text/calendar');
    expect(result.headers.get('content-disposition')).toContain('attachment');
    expect(await result.text()).toContain('UID:mpo-999-2027-05-31');
    expect((await request('id=999&day=2027-02-01')).status).toBe(404);
    expect((await request('id=-1')).status).toBe(400);
  });
});
