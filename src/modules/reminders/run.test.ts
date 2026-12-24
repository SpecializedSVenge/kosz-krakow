import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryStore } from '@/db/store';
import { GET as cron } from '@/app/api/cron/reminders/route';
import { GET as summerCron } from '@/app/api/cron/reminders/summer/route';
import { POST as webhook } from '@/app/api/telegram/webhook/route';
import { requestEmail } from './email';
import { runReminders } from './run';
import example from '@/modules/schedule/example.json';
import type { Schedule } from '@/modules/schedule/model';

const load = async () => example as Schedule;
const now = new Date('2026-12-18T19:00:00Z');
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('Evening notifications', () => {
  it('loads one schedule per address and sends one message per channel for all four fractions', async () => {
    const store = await memoryStore();
    await store.subscribe('telegram', '111', example.address);
    await store.subscribe('email', 'user@example.com', example.address);
    const fetcher = vi.fn(load);
    const send = vi.fn().mockResolvedValue(undefined);
    const stats = await runReminders(
      store,
      new Date('2026-12-30T19:00:00Z'),
      fetcher,
      send,
    );
    expect(stats.sent).toBe(2);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(send.mock.calls[0][1].bins).toEqual([
      'brown',
      'blue',
      'yellow',
      'green',
    ]);
    expect(send.mock.calls[0][2]).not.toBe(send.mock.calls[1][2]);
  });
  it('deduplicates parallel jobs and subsequent ticks', async () => {
    const store = await memoryStore();
    await store.subscribe('telegram', '1', example.address);
    const send = vi.fn().mockResolvedValue(undefined);
    const fetcher = vi.fn(load);
    const run = () => runReminders(store, now, fetcher, send);
    await Promise.all([run(), run(), run()]);
    await run();
    expect(fetcher).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0][1]).toEqual({
      date: '2026-12-19',
      bins: ['brown'],
    });
  });
  it('respects a cancellation during an MPO lookup', async () => {
    const store = await memoryStore();
    await store.subscribe('telegram', '1', example.address);
    const send = vi.fn();
    await runReminders(
      store,
      now,
      async () => {
        await store.stop('1');
        return load();
      },
      send,
    );
    expect(send).not.toHaveBeenCalled();
  });
  it('retries failed channels without resending the successful ones', async () => {
    const store = await memoryStore();
    await store.subscribe('telegram', '1', example.address);
    await store.subscribe('email', 'qa@example.com', example.address);
    const send = vi
      .fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValue(undefined);
    expect(await runReminders(store, now, load, send)).toEqual({
      sent: 1,
      failed: 1,
      skipped: 0,
    });
    expect(await runReminders(store, now, load, send)).toEqual({
      sent: 1,
      failed: 0,
      skipped: 1,
    });
    expect(send.mock.calls[2][2]).toBe(send.mock.calls[0][2]);
  });
  it('does not send on a missing or failed MPO response', async () => {
    const store = await memoryStore();
    await store.subscribe('telegram', '1', example.address);
    const send = vi.fn();
    const res = await runReminders(
      store,
      now,
      vi.fn().mockRejectedValue(new Error('MPO')),
      send,
    );
    expect(res.failed).toBe(1);
    await runReminders(store, new Date('2026-12-19T19:30:00Z'), load, send);
    expect(send).not.toHaveBeenCalled();
  });
  it.each([
    ['2026-12-18T18:59Z', 0],
    ['2026-12-18T19:00Z', 1],
    ['2026-12-18T22:00Z', 0],
    ['2027-06-29T17:59Z', 0],
    ['2027-06-29T18:00Z', 1],
  ])('runs at the local evening hour for %s', async (timestamp, sent) => {
    const store = await memoryStore();
    await store.subscribe('telegram', '2', example.address);
    expect(
      (await runReminders(store, new Date(timestamp), load, vi.fn())).sent,
    ).toBe(sent);
  });
  it('keeps seasonal jobs authenticated and idle until a channel is configured', async () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('CRON_SECRET', 'test');
    for (const key of ['TELEGRAM_BOT_TOKEN', 'RESEND_API_KEY', 'DATABASE_URL'])
      vi.stubEnv(key, undefined);
    for (const handler of [cron, summerCron]) {
      const url = 'https://kosz.test/api/cron/reminders';
      expect((await handler(new Request(url))).status).toBe(401);
      const response = await handler(
        new Request(url, { headers: { Authorization: 'Bearer test' } }),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        configured: false,
        sent: 0,
      });
    }
  });
  it('locks webhook and cron even when unconfigured', async () => {
    vi.stubEnv('CRON_SECRET', '');
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '');
    const req = new Request('https://kosz.test/');
    expect((await cron(req)).status).toBe(401);
    expect((await webhook(req)).status).toBe(503);
    vi.stubEnv('CRON_SECRET', 'test');
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'test');
    vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', 'test');
    expect((await cron(req)).status).toBe(401);
    expect((await webhook(req)).status).toBe(401);
  });
});

describe('Email opt-in', () => {
  it('requires confirmation, rate-limits resends, prevents replay, supports opt-out', async () => {
    const store = await memoryStore();
    const send = vi.fn().mockResolvedValue(undefined);
    const signup = () =>
      requestEmail(store, 'qa@example.com', example.address, send);
    expect(await signup()).toBe(true);
    expect(await signup()).toBe(false);
    expect(await store.list()).toEqual([]);
    const token = send.mock.calls[0][0].text.match(/confirm#([\w-]{43})/)[1];
    const results = await Promise.all([
      store.confirm(token),
      store.confirm(token),
    ]);
    expect(results.sort()).toEqual([false, true]);
    const [sub] = await store.list();
    expect(sub.destination).toBe('qa@example.com');
    expect(await store.unsubscribe(sub.unsubscribe)).toBe(true);
    expect(await store.list()).toEqual([]);
  });
  it('rejects links older than 24 hours', async () => {
    vi.useFakeTimers();
    const store = await memoryStore();
    const token = await store.challenge('qa@example.com', example.address);
    vi.advanceTimersByTime(86400001);
    expect(await store.confirm(token)).toBe(false);
  });
  it('formats the real providers’ payloads without sending network traffic', async () => {
    const store = await memoryStore();
    vi.stubEnv('RESEND_API_KEY', 'testing');
    vi.stubEnv('MAIL_FROM', 'test@example.org');
    vi.stubEnv('APP_BASE_URL', 'https://kosz.test');
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'testing');
    await store.subscribe('email', 'qa@example.org', example.address);
    await store.subscribe('telegram', '5', example.address);
    const fetcher = vi.fn(async (_url: string, init: RequestInit) =>
      Response.json({
        ok: true,
        id: JSON.parse(String(init.body)).chat_id || 'ok',
      }),
    );
    vi.stubGlobal('fetch', fetcher);
    expect((await runReminders(store, now, load)).sent).toBe(2);
    const calls = fetcher.mock.calls.map(([url, options]) => ({
      url,
      body: JSON.parse(String(options.body)),
    }));
    const email = calls.find((c) => c.url.includes('resend'))!;
    const chat = calls.find((c) => c.url.includes('telegram'))!;
    expect(email.body.text).toContain('/email/stop#');
    expect(email.body.to).toEqual(['qa@example.org']);
    expect(chat.body.text).toContain('коричневый бак');
    expect(chat.body.chat_id).toBe('5');
    expect(chat.body.text).toContain('06:00');
  });
});
