import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  bins,
  kinds,
  displayDate,
  binNames,
  shiftDay,
  type Pickup,
  type Bin,
} from '@/modules/schedule/model';
import { BinGroup } from './common';

function stepMonth(month: string, step: number) {
  const d = new Date(month + '-01T12:00Z');
  d.setUTCMonth(d.getUTCMonth() + step);
  return d.toISOString().slice(0, 7);
}
function monthDays(month: string) {
  const first = month + '-01';
  const skip = (new Date(first + 'T12:00Z').getUTCDay() + 6) % 7;
  const length = Number(shiftDay(stepMonth(month, 1) + '-01', -1).slice(8));
  return Array.from({ length: Math.ceil((length + skip) / 7) * 7 }, (_, i) =>
    shiftDay(first, i - skip),
  );
}

export function Month({
  today,
  pickups,
  next,
  onPick,
}: {
  today: string;
  pickups: Pickup[];
  next?: Pickup;
  onPick: (p: Pickup) => void;
}) {
  const current = today.slice(0, 7);
  const [month, setMonth] = useState(current);
  const [selected, setSelected] = useState<Bin | null>(null);
  const first = pickups[0]?.date.slice(0, 7) ?? current;
  const last = pickups.at(-1)?.date.slice(0, 7) ?? current;
  const visible = pickups.filter((p) => !selected || p.bins.includes(selected));
  const map = new Map(visible.map((p) => [p.date, p]));
  const included = kinds.filter((bin) =>
    pickups.some((p) => p.bins.includes(bin)),
  );
  return (
    <section className="calendar panel" aria-label="Календарь вывоза">
      <div className="month-head">
        <h2 aria-live="polite">
          {displayDate(month + '-01', { month: 'long' })} {month.slice(0, 4)}
        </h2>
        <div className="nav-actions">
          <button
            className="btn quiet today"
            onClick={() => {
              setMonth(current);
              setSelected(null);
            }}
          >
            Сегодня
          </button>
          <button
            className="square"
            aria-label="Предыдущий месяц"
            disabled={month <= first && month <= current}
            onClick={() => setMonth(stepMonth(month, -1))}
          >
            <ChevronLeft size={19} />
          </button>
          <button
            className="square"
            aria-label="Следующий месяц"
            disabled={month >= last && month >= current}
            onClick={() => setMonth(stepMonth(month, 1))}
          >
            <ChevronRight size={19} />
          </button>
        </div>
      </div>
      <div className="weekdays" aria-hidden="true">
        {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="grid">
        {monthDays(month).map((date) => {
          const within = date.startsWith(month);
          const item = within ? map.get(date) : undefined;
          const day = Number(date.slice(8));
          const classes = [
            'day',
            !within ? 'other' : '',
            date === today ? 'current' : '',
            item?.date === next?.date && item ? 'nearest' : '',
          ].join(' ');
          const number = <span className="date">{day}</span>;
          if (!item)
            return (
              <div key={date} className={classes}>
                {number}
              </div>
            );
          const label = displayDate(date) + ' · ' + binNames(item);
          return (
            <button
              key={date}
              className={classes}
              aria-label={label}
              title={label}
              onClick={() => onPick(item)}
            >
              {number}
              <BinGroup pickup={item} />
            </button>
          );
        })}
      </div>
      {!visible.some((item) => item.date.startsWith(month)) && (
        <p className="empty-month">
          {selected
            ? 'Для выбранного вида дат нет.'
            : 'MPO пока не указало даты для этого месяца.'}
        </p>
      )}
      <div className="legend" aria-label="Фильтр по виду отходов">
        {included.map((kind) => (
          <button
            key={kind}
            aria-pressed={kind === selected}
            title={
              kind === selected
                ? 'Сбросить фильтр'
                : 'Показать дни вывоза · ' + bins[kind].name
            }
            onClick={() => setSelected(kind === selected ? null : kind)}
          >
            <span style={{ background: bins[kind].color }} />
            {bins[kind].name}
          </button>
        ))}
      </div>
    </section>
  );
}
