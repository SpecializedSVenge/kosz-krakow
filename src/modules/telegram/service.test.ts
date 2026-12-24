import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { memoryStore } from '@/db/store';
import { handleUpdate } from './service';
import { BotApiTelegramClient, type Keyboard } from './client';
import { addressKey } from '@/modules/schedule/mpo';

const property = {
  id: 123,
  full_address: 'ul. Testowa 45',
  property_type: 'DJ',
};
const address = { id: 123, label: 'Testowa 45', type: 'DJ' };
const mockCall = async (input: URL | string | Request) => {
  const url = new URL(String(input));
  if (url.hostname !== 'harmonogram.mpo.krakow.pl')
    throw new Error('unexpected network request');
  if (url.searchParams.get('action') === 'search')
    return Response.json(
      ['missing', 'Testowa 45A/1'].includes(url.searchParams.get('q') ?? '')
        ? []
        : [property],
    );
  return Response.json({
    property,
    pickups: [
      {
        pickup_date: '2026-12-19',
        f_yellow: 0,
        f_blue: 0,
        f_green: 0,
        f_brown: 1,
        f_black: 0,
        f_garden: 0,
        f_barrel: 0,
      },
    ],
  });
};
const chat = { id: 789, type: 'private' };
const message = (update_id: number, text: string) => ({
  update_id,
  message: { chat, text },
});
function client() {
  return {
    sendMessage: vi
      .fn<(_: string, text: string, buttons?: Keyboard) => Promise<void>>()
      .mockResolvedValue(undefined),
    answerCallbackQuery: vi.fn().mockResolvedValue(undefined),
    sendCalendar: vi.fn().mockResolvedValue(undefined),
  };
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-18T18:00Z'));
  vi.stubGlobal('fetch', vi.fn(mockCall));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
describe('Telegram', () => {
  it('searches by text, confirms with a button, deduplicates updates, sends a calendar and unsubscribes', async () => {
    const store = await memoryStore(),
      bot = client();
    const update = (id: number, text: string) =>
      handleUpdate(store, bot, message(id, text));
    await update(1, '/start');
    expect(bot.sendMessage.mock.calls[0][1]).toContain('20:00');
    await update(2, 'Testowa 45');
    const option = bot.sendMessage.mock.calls[1][2]![0][0];
    expect(option.text).toContain('Testowa 45');
    expect(await store.list()).toHaveLength(0);
    if (!('callback_data' in option)) throw new Error('missing callback');
    const click = {
      update_id: 3,
      callback_query: {
        id: 'abc',
        from: { id: 789 },
        message: { chat },
        data: option.callback_data,
      },
    };
    await handleUpdate(store, bot, click);
    await handleUpdate(store, bot, click);
    expect(bot.answerCallbackQuery).toHaveBeenCalledOnce();
    expect(await store.current('789')).toEqual(address);
    await update(4, '/next');
    expect(bot.sendMessage.mock.lastCall![1]).toContain(
      '19 декабря — Биоотходы',
    );
    await update(5, '/calendar');
    expect(bot.sendCalendar).toHaveBeenCalledWith(
      '789',
      expect.stringContaining('DTSTART:20261219T050000Z'),
    );
    await update(6, '/stop');
    expect(await store.current('789')).toBeNull();
  });
  it('asks before enabling reminders from a website link and never selects a neighbor automatically', async () => {
    const store = await memoryStore(),
      bot = client();
    await handleUpdate(
      store,
      bot,
      message(1, '/start p123_' + addressKey(address)),
    );
    expect(bot.sendMessage.mock.calls[0][2]?.[0][0].text).toBe(
      'Подтвердить адрес',
    );
    await handleUpdate(store, bot, message(2, 'missing'));
    expect(bot.sendMessage.mock.lastCall![1]).toContain('не нашло');
    await handleUpdate(store, bot, message(3, 'Testowa 45A/1'));
    expect(bot.sendMessage.mock.lastCall![1]).toContain(
      'Точного совпадения нет',
    );
    expect(bot.sendMessage.mock.lastCall![2]![0][0].text).toContain(
      'Testowa 45',
    );
    expect(await store.list()).toHaveLength(0);
  });
  it('does not expose home addresses to a group or process another user’s callback', async () => {
    const store = await memoryStore(),
      bot = client();
    await handleUpdate(store, bot, {
      update_id: 1,
      message: { text: 'Testowa', chat: { id: 789, type: 'group' } },
    });
    await handleUpdate(store, bot, {
      update_id: 2,
      callback_query: {
        id: 'abc',
        from: { id: 111 },
        message: { chat },
        data: 'pick_123_' + addressKey(address),
      },
    });
    expect(bot.sendMessage).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(await store.list()).toHaveLength(0);
  });
  it('uses multipart documents and checks the Telegram response envelope', async () => {
    const api = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockResolvedValueOnce(Response.json({ ok: false }));
    const bot = new BotApiTelegramClient('test', api);
    await bot.sendCalendar('789', 'BEGIN:VCALENDAR');
    const data = api.mock.calls[0][1]?.body as FormData;
    expect(data.get('chat_id')).toBe('789');
    expect((data.get('document') as File).name).toBe('Kosz.ics');
    await expect(bot.sendMessage('789', 'test')).rejects.toThrow(
      'Telegram rejected',
    );
  });
});
