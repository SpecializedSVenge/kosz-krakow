import { memoryStore } from '../src/db/store';
import { runReminders } from '../src/modules/reminders/run';
import {
  getSchedule,
  searchAddress,
  addressKey,
} from '../src/modules/schedule/mpo';
import {
  futurePickups,
  reminder,
  shiftDay,
  warsaw,
} from '../src/modules/schedule/model';

const query = process.argv.slice(2).join(' ').trim() || 'Podluzna 38b/2';
const results = await searchAddress(query);
if (results.length !== 1) {
  console.log(
    results.length
      ? 'Уточните адрес по списку MPO.'
      : 'MPO не нашло этот адрес.',
  );
  for (const item of results) console.log(item.label, item.type);
} else {
  const [address] = results;
  const schedule = await getSchedule(address.id, addressKey(address));
  const pending = futurePickups(schedule.pickups, warsaw());
  console.log(address.label, '· будущих дат', pending.length);
  const next = pending[0];
  if (next) {
    const evening = new Date(shiftDay(next.date, -1) + 'T18:00Z');
    evening.setUTCHours(evening.getUTCHours() + 20 - warsaw(evening).hour);
    console.log('Предпросмотр на', warsaw(evening).date, 'в 20:00 по Кракову');
    const store = await memoryStore();
    await store.subscribe('telegram', 'preview', address);
    await store.subscribe('email', 'preview@example.com', address);
    const preview = () =>
      runReminders(
        store,
        evening,
        async () => schedule,
        async (sub, pickup) => {
          if (sub.channel === 'telegram')
            console.log(reminder(address, pickup));
        },
      );
    if ((await preview()).sent !== 2 || (await preview()).sent !== 0)
      throw new Error('Unexpected delivery count.');
    console.log('Два тестовых канала · без отправки · повторов нет');
  }
}
