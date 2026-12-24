export const MPO = 'https://harmonogram.mpo.krakow.pl/';
export const ZONE = 'Europe/Warsaw';
export const bins = {
  brown: {
    name: 'Биоотходы',
    pl: 'BIO',
    color: '#a9663d',
    mark: '🟤',
    detail: 'Коричневый бак или мешок',
    example: 'Овощные и фруктовые очистки, кофейная гуща, чайные листья.',
  },
  black: {
    name: 'Смешанные',
    pl: 'Zmieszane',
    color: '#344143',
    mark: '⚫',
    detail: 'Чёрный или серый бак',
    example: 'Использованные салфетки, губки, средства гигиены.',
  },
  blue: {
    name: 'Бумага',
    pl: 'Papier',
    color: '#3885de',
    mark: '🔵',
    detail: 'Синий бак или мешок',
    example: 'Чистая сухая бумага, газеты и сложенные картонные коробки.',
  },
  yellow: {
    name: 'Пластик и металл',
    pl: 'Tworzywa sztuczne i metale',
    color: '#efb228',
    mark: '🟡',
    detail: 'Жёлтый бак или мешок',
    example: 'Пластиковая упаковка, металлические банки, пакеты Tetra Pak.',
  },
  green: {
    name: 'Стекло',
    pl: 'Szkło',
    color: '#289967',
    mark: '🟢',
    detail: 'Зелёный бак или мешок',
    example: 'Пустые стеклянные бутылки и банки без крышек.',
  },
  garden: {
    name: 'Садовые отходы',
    pl: 'Zielone',
    color: '#81aa3b',
    mark: '🌿',
    detail: 'Коричневый мешок с зелёной полосой',
    example: 'Скошенная трава, листья, мелкие ветки и цветы.',
  },
  barrel: {
    name: 'Кухонные отходы',
    pl: 'Odpady kuchenne',
    color: '#995037',
    mark: '🛢️',
    detail: 'Бочка для кухонных отходов',
    example: 'Отдельный сбор пищевых отходов в бочках по графику MPO.',
  },
} as const;
export type Bin = keyof typeof bins;
export const kinds = Object.keys(bins) as Bin[];
export type Address = { id: number; label: string; type: string };
export type Pickup = { date: string; bins: Bin[] };
export type Schedule = { address: Address; pickups: Pickup[] };

export function binNames(pickup: Pickup) {
  return pickup.bins.map((bin) => bins[bin].name).join(', ');
}
export function shortNames(pickup: Pickup) {
  if (
    !(['blue', 'yellow', 'green'] as Bin[]).every((bin) =>
      pickup.bins.includes(bin),
    )
  )
    return binNames(pickup);
  return [
    ...pickup.bins
      .filter((bin) => !['blue', 'yellow', 'green'].includes(bin))
      .map((bin) => bins[bin].name),
    'Вторсырьё',
  ].join(' + ');
}

const clock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function warsaw(now = new Date()) {
  const { year, month, day, hour } = Object.fromEntries(
    clock.formatToParts(now).map((part) => [part.type, part.value]),
  );
  return { date: [year, month, day].join('-'), hour: Number(hour) };
}
export function futurePickups(
  pickups: Pickup[],
  clock: ReturnType<typeof warsaw>,
) {
  return pickups.filter(
    (p) => p.date > clock.date || (p.date === clock.date && clock.hour < 6),
  );
}
export function buildingQuery(term: string) {
  return term
    .trim()
    .replace(/(\d)\s*[a-z]?(?:\s*\/\s*\d+)?$/i, '$1')
    .trim();
}
export function shiftDay(day: string, by: number) {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}
export function displayDate(
  day: string,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' },
) {
  return new Date(day + 'T12:00:00Z').toLocaleDateString('ru-RU', {
    ...options,
    timeZone: 'UTC',
  });
}

export function reminder(address: Address, pickup: Pickup) {
  return [
    'Завтра, ' + displayDate(pickup.date) + ' · ' + address.label + ', Kraków',
    '',
    ...pickup.bins.map((key) => {
      const bin = bins[key];
      return bin.mark + ' ' + bin.name + ' — ' + bin.detail.toLowerCase();
    }),
    '',
    'Выставьте отходы сегодня вечером или завтра до 06:00.',
  ].join('\n');
}
