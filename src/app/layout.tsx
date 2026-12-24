import type { Metadata } from 'next';
import '@fontsource-variable/manrope';
import './globals.css';

export const metadata: Metadata = {
  title: 'Kosz · Вывоз мусора в Кракове',
  description:
    'Найдите свой адрес в календаре MPO Kraków и настройте напоминания о вывозе отходов.',
  referrer: 'no-referrer',
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
