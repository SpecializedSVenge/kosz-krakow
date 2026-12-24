import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  CalendarPlus,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  Download,
  Mail,
  MapPin,
  Search,
  Send,
  X,
} from 'lucide-react';
import {
  MPO,
  bins,
  buildingQuery,
  reminder,
  kinds,
  type Address,
  type Pickup,
} from '@/modules/schedule/model';
import type { CalendarData } from '@/modules/schedule/lookup';
import { BinIcon } from './common';

export function AddressForm({
  onSelect,
}: {
  onSelect: (data: CalendarData) => void;
}) {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState<{
    query: string;
    matches: Address[] | null;
  }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const term = query.trim();
  useEffect(() => {
    if (term.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          '/api/addresses?q=' + encodeURIComponent(term),
          { signal: controller.signal },
        );
        if (!response.ok) throw Error();
        const matches = (await response.json()) as Address[];
        if (!controller.signal.aborted) setSearch({ query: term, matches });
      } catch {
        if (!controller.signal.aborted)
          setSearch({ query: term, matches: null });
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term]);

  async function select(address: Address) {
    setPending(true);
    setError('');
    try {
      const result = await fetch('/api/schedule?id=' + address.id);
      if (!result.ok) throw Error();
      const data = (await result.json()) as CalendarData;
      if (
        data.address.label !== address.label ||
        data.address.type !== address.type
      )
        throw Error();
      onSelect(data);
    } catch {
      setError(
        'Не удалось получить график для этого дома. Попробуйте ещё раз.',
      );
    } finally {
      setPending(false);
    }
  }
  const broader = buildingQuery(term);
  return (
    <>
      <p>Введите улицу и номер дома в Кракове. Можно без польских букв.</p>
      <div className="input-wrap">
        <Search size={19} />
        <input
          autoFocus
          aria-label="Улица и номер дома"
          placeholder="Например, Podluzna 38"
          value={query}
          maxLength={100}
          disabled={pending}
          onChange={(event) => {
            setQuery(event.target.value);
            setError('');
          }}
        />
        {query && (
          <button
            aria-label="Очистить"
            className="inline-icon"
            onClick={() => setQuery('')}
          >
            <X size={18} />
          </button>
        )}
      </div>
      <div className="result-list" aria-live="polite">
        {error && <p className="alert">{error}</p>}
        {term.length < 2 ? (
          <p className="hint">Для поиска нужно хотя бы два символа.</p>
        ) : pending || search?.query !== term ? (
          <p>{pending ? 'Загружаем график…' : 'Ищем в MPO…'}</p>
        ) : !search.matches ? (
          <p>Нет связи с MPO. Попробуйте ещё раз позже.</p>
        ) : !search.matches.length ? (
          <>
            <p>
              MPO не нашло этот дом. Проверьте номер или выберите другой адрес
              вручную.
            </p>
            {broader !== term && (
              <button className="btn quiet" onClick={() => setQuery(broader)}>
                Искать «{broader}»
              </button>
            )}
          </>
        ) : (
          search.matches.map((address) => (
            <button
              key={address.id}
              className="result"
              onClick={() => select(address)}
            >
              <MapPin size={17} />
              {address.label}
              <span>{address.type}</span>
              <ChevronRight size={16} />
            </button>
          ))
        )}
      </div>
      <p className="hint">
        Выбор сохраняется в этом браузере. Чтобы сменить адрес рассылки,
        подключите напоминания для нового дома.
      </p>
      <a className="text-link" href={MPO} target="_blank" rel="noreferrer">
        Проверить адрес в MPO <ArrowUpRight size={15} />
      </a>
    </>
  );
}

export function calendarPath(data: CalendarData) {
  return '/api/calendar.ics?id=' + data.address.id + '&key=' + data.key;
}
export function ExportForm({
  data,
  count,
}: {
  data: CalendarData;
  count: number;
}) {
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState('');
  async function copy() {
    const link = new URL(calendarPath(data), window.location.origin).href;
    setUrl(link);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <>
      <p>
        <b>{data.address.label}, Kraków</b> · Событий — {count}
      </p>
      <p>
        По одному событию в день вывоза. Напоминание накануне в 20:00 по времени
        Кракова.
      </p>
      <a
        className="btn primary wide"
        href={calendarPath(data) + '&download=1'}
        download
      >
        <Download size={18} />
        Скачать файл .ics
      </a>
      <p className="hint">
        Откройте файл на iPhone или импортируйте его в Google Календарь. Импорт
        сохранит текущие даты без обновлений.
      </p>
      {!data.offline && (
        <>
          <hr />
          <button className="btn quiet wide" onClick={copy}>
            {copied ? <Check size={18} /> : <Copy size={18} />}
            {copied ? 'Ссылка скопирована' : 'Скопировать ссылку для подписки'}
          </button>
          {url && (
            <input
              className="url"
              aria-label="Ссылка на календарь"
              readOnly
              value={url}
              onFocus={(e) => e.target.select()}
            />
          )}
          <p className="hint">
            Для обновления дат добавьте календарь по ссылке. Адрес дома доступен
            любому, у кого есть ссылка.
            {url && /\/\/(localhost|127\.0\.0\.1)/.test(url)
              ? ' Локальная ссылка работает только на этом устройстве. Для телефона скачайте файл.'
              : ''}
          </p>
        </>
      )}
    </>
  );
}

export function SortGuide({
  pickup,
  data,
}: {
  pickup?: Pickup;
  data: CalendarData;
}) {
  return (
    <>
      {pickup && <p>{data.address.label} · Выставить до 06:00</p>}
      <div className="guide">
        {(pickup?.bins ?? kinds).map((key) => (
          <div key={key} className="guide-item">
            <span className={'bin-tile ' + key}>
              <BinIcon kind={key} />
            </span>
            <div>
              <strong>{bins[key].name}</strong>
              <small>
                {bins[key].detail} · {bins[key].pl}
              </small>
              <p>{bins[key].example}</p>
            </div>
          </div>
        ))}
      </div>
      {pickup ? (
        <a
          className="btn quiet wide"
          href={calendarPath(data) + '&day=' + pickup.date + '&download=1'}
          download
        >
          <CalendarPlus size={18} />
          Добавить этот день в календарь
        </a>
      ) : (
        <a
          className="text-link"
          target="_blank"
          rel="noreferrer"
          href="https://mpo.krakow.pl/wyszukiwarka-odpadow/"
        >
          Проверить предмет в MPO <ArrowUpRight size={16} />
        </a>
      )}
    </>
  );
}

export type Channels = {
  mail: 'resend' | 'preview' | 'off';
  bot: string | null;
};
export function Reminders({
  data,
  bot,
  mail,
  next,
}: { data: CalendarData; next?: Pickup } & Channels) {
  const [status, setStatus] = useState<
    'ready' | 'busy' | 'preview' | 'resend' | 'later' | 'error'
  >('ready');
  async function email(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setStatus('busy');
    try {
      const response = await fetch('/api/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'signup',
          email: form.get('email'),
          id: data.address.id,
          key: data.key,
        }),
      });
      if (!response.ok)
        return setStatus(response.status === 429 ? 'later' : 'error');
      const result = await response.json();
      setStatus(result.mode);
    } catch {
      setStatus('error');
    }
  }
  return (
    <>
      <p>
        <b>{data.address.label}, Kraków</b>
      </p>
      <div className="note">
        <Clock3 size={19} />
        Накануне вывоза с 20:00 до 20:59 по времени Кракова
      </div>
      {next && (
        <details className="preview">
          <summary>Как выглядит напоминание</summary>
          <p>{reminder(data.address, next)}</p>
        </details>
      )}
      <h3>
        <Send size={19} />
        Telegram
      </h3>
      {bot ? (
        <>
          <p>
            Откройте бота, нажмите «Старт» и подтвердите адрес. Для отключения
            отправьте /stop.
          </p>
          <a
            href={`https://t.me/${bot}?start=p${data.address.id}_${data.key}`}
            target="_blank"
            rel="noreferrer"
            className="btn primary wide"
          >
            Открыть Telegram <ArrowUpRight size={17} />
          </a>
        </>
      ) : (
        <p>
          Бот пока не подключён. После подключения здесь появится ссылка на чат
          с выбранным адресом.
        </p>
      )}
      <hr />
      <h3>
        <Mail size={19} />
        Электронная почта
      </h3>
      {mail === 'off' ? (
        <p>Почтовая рассылка пока не подключена.</p>
      ) : status === 'resend' || status === 'preview' ? (
        <p className="note" role="status">
          {status === 'preview'
            ? 'Письмо сохранено локально в .data/outbox. Отправки на почту не было.'
            : 'Проверьте почту и подтвердите подписку по ссылке в письме. Ссылка действует сутки.'}
        </p>
      ) : (
        <form onSubmit={email}>
          <input
            type="email"
            name="email"
            required
            maxLength={254}
            aria-label="Электронная почта"
            placeholder="name@example.com"
            autoComplete="email"
          />
          <p className="hint">
            {mail === 'preview'
              ? 'Локальный режим. Письмо сохранится в папке проекта без отправки.'
              : 'Пришлём ссылку для подтверждения. Отписаться можно из любого напоминания.'}
          </p>
          <button className="btn primary wide" disabled={status === 'busy'}>
            {status === 'busy'
              ? 'Готовим письмо…'
              : mail === 'preview'
                ? 'Создать тестовое письмо'
                : 'Получить ссылку'}
          </button>
          {status === 'later' && (
            <p role="status">Повторите запрос через 5 минут.</p>
          )}
          {status === 'error' && (
            <p className="alert" role="status">
              Не удалось подключить почту. Повторите позже.
            </p>
          )}
        </form>
      )}
      {mail !== 'resend' && !bot && (
        <p className="hint">
          Пока можно скачать .ics с напоминаниями через «В календарь».
        </p>
      )}
    </>
  );
}
