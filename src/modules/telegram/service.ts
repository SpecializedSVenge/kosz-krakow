import { z } from 'zod';
import type { Store } from '@/db/store';
import { appUrl, mailMode } from '@/shared/settings';
import { addressKey, getSchedule, searchAddress } from '@/modules/schedule/mpo';
import {
  binNames,
  buildingQuery,
  displayDate,
  futurePickups,
  warsaw,
  type Address,
  type Schedule,
} from '@/modules/schedule/model';
import { makeCalendar } from '@/modules/schedule/calendar';
import { requestEmail } from '@/modules/reminders/email';
import type { Keyboard, TelegramClient } from './client';

export const commands = [
  { command: 'start', description: 'Найти адрес в Кракове' },
  { command: 'next', description: 'Ближайшие вывозы' },
  { command: 'calendar', description: 'Скачать календарь .ics' },
  { command: 'email', description: 'Добавить напоминания на почту' },
  { command: 'stop', description: 'Отключить Telegram-напоминания' },
];
const message = z.object({
  chat: z.object({ id: z.number().int(), type: z.string() }),
  text: z.string().optional(),
});
export const updateSchema = z.object({
  update_id: z.number().int(),
  message: message.optional(),
  callback_query: z
    .object({
      id: z.string(),
      message: message.optional(),
      from: z.object({ id: z.number().int() }),
      data: z.string().optional(),
    })
    .optional(),
});
type Update = z.infer<typeof updateSchema>;

const help =
  'Пришлите улицу и номер дома в Кракове, например Podluzna 38B/2. Затем выберите адрес из списка.\n\n/next — ближайшие даты\n/calendar — файл для календаря\n/email — подключить почту\n/stop — отключить сообщения';
function button(address: Address) {
  return {
    text: address.label + ' · ' + address.type,
    callback_data: `pick_${address.id}_${addressKey(address)}`,
  };
}
function upcoming(schedule: Schedule) {
  const dates = futurePickups(schedule.pickups, warsaw()).slice(0, 5);
  return (
    dates.map((p) => displayDate(p.date) + ' — ' + binNames(p)).join('\n') ||
    'У MPO пока нет следующих дат.'
  );
}

async function reply(store: Store, client: TelegramClient, update: Update) {
  const callback = update.callback_query;
  const msg = callback?.message ?? update.message;
  if (
    !msg ||
    msg.chat.type !== 'private' ||
    (callback && callback.from.id !== msg.chat.id)
  )
    return;
  const id = String(msg.chat.id);
  const say = (text: string, buttons?: Keyboard) =>
    client.sendMessage(id, text, buttons);
  if (callback)
    await client.answerCallbackQuery(callback.id).catch(() => undefined);
  const text =
    (callback ? callback.data : msg.text)
      ?.trim()
      .replace(/^(\/\w+)@\w+/, '$1') || '';
  if (text === '/start' || text === '/help')
    return say(
      'Привет! Я Kosz. Напомню о вывозе мусора накануне с 20:00 до 20:59.\n\n' +
        help,
    );
  if (text === '/stop') {
    await store.stop(id);
    return say(
      'Напоминания в этом чате выключены. Почту можно отключить по ссылке в письме. Для нового адреса — /start.',
    );
  }
  const link = /^\/start p(\d{1,10})_([a-f0-9]{16})$/.exec(text);
  const choice = callback && /^pick_(\d{1,10})_([a-f0-9]{16})$/.exec(text);
  if (link || choice) {
    const [, addressId, key] = (choice || link)!;
    const schedule = await getSchedule(Number(addressId), key).catch(
      () => null,
    );
    if (!schedule)
      return say(
        'Не удалось сверить адрес с MPO. Повторите поиск позже через /start.',
      );
    if (link)
      return say(
        `Включить напоминания для ${schedule.address.label}, Kraków? Предыдущий адрес в этом чате будет заменён.`,
        [[{ ...button(schedule.address), text: 'Подтвердить адрес' }]],
      );
    await store.subscribe('telegram', id, schedule.address);
    return say(
      `✅ ${schedule.address.label}, Kraków\nНапомню накануне с 20:00 до 20:59 по времени Кракова.\n\n${upcoming(schedule)}\n\n/calendar — календарь\n/email — на почту\n/stop — отписаться`,
      appUrl().startsWith('https:')
        ? [
            [
              {
                text: 'Открыть календарь',
                url: appUrl() + '/?id=' + schedule.address.id + '&key=' + key,
              },
            ],
          ]
        : undefined,
    );
  }
  if (callback) return;
  if (
    text === '/next' ||
    text === '/calendar' ||
    /^\/email(?:\s|$)/.test(text)
  ) {
    const address = await store.current(id);
    if (!address) return say(help);
    if (text.startsWith('/email')) {
      if (mailMode() !== 'resend')
        return say(
          'Отправка почты пока не настроена. Напоминания в этом чате продолжают работать.',
        );
      const email = z
        .email()
        .max(254)
        .safeParse(text.slice(6).trim().toLowerCase());
      if (!email.success)
        return say(
          'Пришлите команду с почтой, например /email name@example.com',
        );
      const sent = await requestEmail(store, email.data, address);
      return say(
        sent
          ? 'Подтвердите адрес по ссылке в письме.'
          : 'Подождите 5 минут перед повторным запросом.',
      );
    }
    const schedule = await getSchedule(address.id, addressKey(address)).catch(
      () => null,
    );
    if (!schedule)
      return say(
        'График MPO недоступен. Попробуйте позже или выберите адрес заново через /start.',
      );
    if (text === '/calendar') {
      const file = makeCalendar(schedule);
      return file.includes('BEGIN:VEVENT')
        ? client.sendCalendar(id, file)
        : say('В MPO пока нет будущих дат.');
    }
    return say('📍 ' + address.label + '\n\n' + upcoming(schedule));
  }
  if (text.startsWith('/') || text.length < 2 || text.length > 100)
    return say(help);
  let matches = await searchAddress(text).catch(() => null);
  const broader = buildingQuery(text);
  const nearby = matches?.length === 0 && broader !== text;
  if (nearby) matches = await searchAddress(broader).catch(() => null);
  if (!matches) return say('MPO не отвечает. Повторите запрос чуть позже.');
  if (!matches.length)
    return say(
      'MPO не нашло этот адрес. Проверьте номер или введите только улицу и часть номера. Другой дом автоматически не выбирается.',
    );
  return say(
    (nearby
      ? 'Точного совпадения нет. У соседних домов график может отличаться.\n\n'
      : '') +
      'Выберите дом для напоминаний с 20:00 до 20:59. Он заменит предыдущий адрес в этом чате.' +
      (matches.length > 8 ? ' Если дома нет, уточните запрос.' : ''),
    matches.slice(0, 8).map((a) => [button(a)]),
  );
}

export async function handleUpdate(
  store: Store,
  client: TelegramClient,
  update: Update,
) {
  const lease = await store.claim('telegram:' + update.update_id, 90000);
  if (!lease) return;
  try {
    await reply(store, client, update);
    await lease.finish(2 * 86400000);
  } catch (error) {
    await lease.release();
    throw error;
  }
}
