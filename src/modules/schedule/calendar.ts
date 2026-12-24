import { binNames, bins, shiftDay, warsaw, ZONE, type Schedule } from './model';

function escapeText(text: string) {
  return text
    .replaceAll('\\', '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/[,;]/g, '\\$&');
}

// iCalendar lines are limited to 75 UTF-8 bytes, including continuation spaces.
function fold(line: string) {
  const encoder = new TextEncoder();
  let length = 0,
    out = '';
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (length + size > 75) {
      out += '\r\n ';
      length = 1;
    }
    out += char;
    length += size;
  }
  return out;
}

function utcStamp(date: Date) {
  return date.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
}
// 06:00 and 20:00 are both outside Poland's DST transition window.
function localHour(date: string, hour: number) {
  const reference = new Date(date + 'T12:00:00Z');
  reference.setUTCHours(12 + hour - warsaw(reference).hour);
  return reference;
}

export function makeCalendar(
  schedule: Schedule,
  now = new Date(),
  singleDay?: string,
) {
  const { address, pickups } = schedule;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kosz//Krakow//RU',
    'CALSCALE:GREGORIAN',
    'X-WR-TIMEZONE:' + ZONE,
    'X-WR-CALNAME:' + escapeText('Вывоз мусора · ' + address.label),
  ];
  for (const pickup of pickups) {
    const start = localHour(pickup.date, 6);
    if (singleDay ? pickup.date !== singleDay : start < now) continue;
    const alarm = localHour(shiftDay(pickup.date, -1), 20);
    const title = 'Вывоз мусора · ' + binNames(pickup);
    lines.push(
      'BEGIN:VEVENT',
      `UID:mpo-${address.id}-${pickup.date}@kosz.krakow`,
      'DTSTAMP:' + utcStamp(now),
      'DTSTART:' + utcStamp(start),
      'DTEND:' + utcStamp(new Date(start.getTime() + 15 * 60 * 1000)),
      'SUMMARY:' + escapeText(title),
      'LOCATION:' + escapeText(address.label + ', Kraków'),
      'DESCRIPTION:' +
        escapeText(
          'Выставьте до 06:00.\n' +
            pickup.bins
              .map((k) => bins[k].detail + ' — ' + bins[k].name)
              .join('\n'),
        ),
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `TRIGGER:-PT${(start.getTime() - alarm.getTime()) / 3600000}H`,
      'DESCRIPTION:' + escapeText('Завтра · ' + binNames(pickup)),
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
