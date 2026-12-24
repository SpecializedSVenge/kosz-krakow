import { cookies } from 'next/headers';
import { botName, mailMode } from '@/shared/settings';
import { lookup, scheduleQuery } from '@/modules/schedule/lookup';
import { addressKey } from '@/modules/schedule/mpo';
import { warsaw } from '@/modules/schedule/model';
import example from '@/modules/schedule/example.json';
import Dashboard from './dashboard';

export default async function Home({ searchParams }: PageProps<'/'>) {
  const [id, key] =
    (await cookies()).get('kosz_address')?.value.split('_') ?? [];
  const search = await searchParams;
  const parsed = scheduleQuery.safeParse(search.id ? search : { id, key });
  const query = parsed.success
    ? parsed.data
    : { id: example.address.id, key: addressKey(example.address) };
  const schedule = await lookup(query, true).catch(() => null);
  return (
    <Dashboard
      initial={schedule}
      clock={warsaw()}
      explicit={parsed.success}
      mail={mailMode()}
      bot={botName()}
    />
  );
}
