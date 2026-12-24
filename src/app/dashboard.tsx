'use client';
import { useState, useEffect } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarPlus,
  ChevronDown,
  Clock3,
  MapPin,
  RotateCw,
} from 'lucide-react';
import {
  MPO,
  displayDate,
  futurePickups,
  shiftDay,
  shortNames,
  warsaw,
  type Pickup,
} from '@/modules/schedule/model';
import type { CalendarData } from '@/modules/schedule/lookup';
import { BinGroup, BinIcon, Modal, PickupRow } from './common';
import {
  AddressForm,
  ExportForm,
  Reminders,
  SortGuide,
  type Channels,
} from './dialogs';
import { Month } from './month';

type Dialog = 'address' | 'reminders' | 'calendar' | 'guide' | 'all' | Pickup;
const titles = {
  address: 'Адрес в Кракове',
  reminders: 'Напоминания',
  calendar: 'Добавить в календарь',
  guide: 'Как сортировать',
  all: 'Все предстоящие вывозы',
};

function Hero({
  pickup,
  today,
  onPick,
}: {
  pickup?: Pickup;
  today: string;
  onPick: (p: Pickup) => void;
}) {
  const when =
    pickup?.date === today
      ? 'Сегодня, '
      : pickup?.date === shiftDay(today, 1)
        ? 'Завтра, '
        : '';
  return (
    <section className="hero">
      <div className="art" aria-hidden="true" />
      <div className="hero-content">
        <span className="eyebrow">
          <span />
          Ближайший вывоз
        </span>
        {pickup ? (
          <>
            <h1>
              {when}
              {displayDate(pickup.date)}
            </h1>
            <div className="hero-line">
              <button
                className="next-bin"
                aria-label={'Что выставлять · ' + shortNames(pickup)}
                onClick={() => onPick(pickup)}
              >
                <BinGroup pickup={pickup} />
                {shortNames(pickup)}
              </button>
              <span className="deadline">
                <Clock3 size={18} />
                Выставить до 06:00
              </span>
            </div>
          </>
        ) : (
          <>
            <h1>Пока нет дат</h1>
            <a
              className="text-link"
              href={MPO}
              target="_blank"
              rel="noreferrer"
            >
              Проверить график MPO <ArrowUpRight size={15} />
            </a>
          </>
        )}
      </div>
    </section>
  );
}

export default function Dashboard({
  initial,
  clock,
  explicit,
  mail,
  bot,
}: {
  initial: CalendarData | null;
  clock: { date: string; hour: number };
  explicit: boolean;
} & Channels) {
  const [data, setData] = useState(initial);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [now, setNow] = useState(clock);
  const [example, setExample] = useState(!explicit);
  useEffect(() => {
    const update = () => {
      const next = warsaw();
      if (next.date !== clock.date) {
        window.location.reload();
        return;
      }
      setNow(next);
    };
    const timer = setInterval(update, 60000);
    window.addEventListener('focus', update);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, [clock.date]);
  const upcoming = futurePickups(data?.pickups ?? [], now);
  const next = upcoming[0];
  const rest = upcoming.slice(1, 5);
  function select(schedule: CalendarData) {
    document.cookie = `kosz_address=${schedule.address.id}_${schedule.key}; path=/; max-age=31536000; SameSite=Lax`;
    history.replaceState(null, '', '/');
    setData(schedule);
    setExample(false);
    setDialog(null);
  }

  return (
    <>
      <header className="top">
        <div className="wrap">
          <div className="identity">
            <div className="logo">
              <span aria-hidden="true" />
              Kosz
            </div>
            <button
              className="address"
              onClick={() => setDialog('address')}
              aria-label="Выбрать адрес"
            >
              <MapPin size={19} />
              <span>
                {data ? (
                  <>
                    {data.address.label}
                    <span className="city">, Kraków</span>
                  </>
                ) : (
                  'Выбрать адрес'
                )}
              </span>
              <ChevronDown size={16} />
            </button>
          </div>
          {data && (
            <div className="actions">
              <button
                className="btn quiet"
                aria-label="В календарь"
                onClick={() => setDialog('calendar')}
                disabled={!upcoming.length}
              >
                <CalendarPlus size={18} />
                <span>В календарь</span>
              </button>
              <button
                className="btn primary"
                aria-label="Напоминания"
                onClick={() => setDialog('reminders')}
              >
                <Bell size={18} />
                <span>Напоминания</span>
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="wrap main">
        {data ? (
          <>
            <Hero pickup={next} today={now.date} onPick={setDialog} />
            {data.offline && (
              <div className="offline" role="status">
                MPO недоступно. Показан график от 18 декабря 2026 года.
                <button className="text-link" onClick={() => location.reload()}>
                  <RotateCw size={15} />
                  Обновить
                </button>
              </div>
            )}
            <div className="columns">
              <Month
                key={data.key}
                today={now.date}
                pickups={data.pickups}
                next={next}
                onPick={setDialog}
              />
              <aside>
                <section className="panel upcoming">
                  <div className="side-head">
                    <h2>Дальше по графику</h2>
                  </div>
                  {rest.map((p) => (
                    <PickupRow
                      pickup={p}
                      onClick={() => setDialog(p)}
                      key={p.date}
                    />
                  ))}
                  {!rest.length && <p>Других дат в графике MPO пока нет.</p>}
                  {upcoming.length > 1 && (
                    <button
                      className="all text-link"
                      onClick={() => setDialog('all')}
                    >
                      Все даты <ArrowRight size={17} />
                    </button>
                  )}
                </section>
                <button className="sort" onClick={() => setDialog('guide')}>
                  <span>
                    <strong>Как сортировать?</strong>
                    <span>
                      Памятка по бакам <ArrowRight size={16} />
                    </span>
                  </span>
                  <span className="illustrated-bins" aria-hidden="true">
                    <BinIcon kind="blue" />
                    <BinIcon kind="green" />
                    <BinIcon kind="yellow" />
                  </span>
                </button>
              </aside>
            </div>
            <footer>
              <a href={MPO} target="_blank" rel="noreferrer">
                Источник · MPO Kraków <ArrowUpRight size={14} />
              </a>
              {example ? (
                <button onClick={() => setDialog('address')}>
                  Показан пример для {data.address.label} · Сменить адрес
                </button>
              ) : (
                <span>Время Кракова</span>
              )}
            </footer>
          </>
        ) : (
          <section className="panel missing">
            <h1>Не удалось загрузить график</h1>
            <p>Проверьте адрес в MPO или повторите попытку позже.</p>
            <button
              className="btn primary"
              onClick={() => setDialog('address')}
            >
              Выбрать адрес
            </button>
          </section>
        )}
      </main>
      {dialog && (
        <Modal
          key={typeof dialog === 'string' ? dialog : dialog.date}
          title={
            typeof dialog === 'string'
              ? titles[dialog]
              : displayDate(dialog.date, {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                  weekday: 'long',
                })
          }
          onClose={() => setDialog(null)}
        >
          {dialog === 'address' && <AddressForm onSelect={select} />}
          {data && (
            <>
              {dialog === 'calendar' && (
                <ExportForm data={data} count={upcoming.length} />
              )}
              {dialog === 'reminders' && (
                <Reminders data={data} mail={mail} bot={bot} next={next} />
              )}
              {dialog === 'guide' && <SortGuide data={data} />}
              {typeof dialog === 'object' && (
                <SortGuide data={data} pickup={dialog} />
              )}
              {dialog === 'all' && (
                <div className="dates">
                  {upcoming.map((p, i) => (
                    <div key={p.date}>
                      {p.date.slice(0, 7) !==
                        upcoming[i - 1]?.date.slice(0, 7) && (
                        <h3>
                          {displayDate(p.date, { month: 'long' })}{' '}
                          {p.date.slice(0, 4)}
                        </h3>
                      )}
                      <PickupRow pickup={p} onClick={() => setDialog(p)} />
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </Modal>
      )}
    </>
  );
}
