'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Mail } from 'lucide-react';

export default function EmailAction({
  action,
}: {
  action: 'confirm' | 'stop';
}) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const confirm = action === 'confirm';
  async function submit() {
    setBusy(true);
    try {
      const response = await fetch('/api/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, token: location.hash.slice(1) }),
      });
      if (response.ok) {
        history.replaceState(null, '', location.pathname);
        setMessage(
          confirm
            ? 'Почта подтверждена. Напомним с 20:00 до 20:59 накануне вывоза.'
            : 'Рассылка на почту отключена.',
        );
      } else
        setMessage(
          response.status === 503
            ? 'Сервис временно недоступен. Повторите попытку позже.'
            : 'Ссылка недействительна или уже использована.',
        );
    } catch {
      setMessage('Нет соединения. Обновите страницу.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mail-page panel">
      <Mail size={32} />
      <h1>{confirm ? 'Подтвердить почту' : 'Отключить письма'}</h1>
      {message ? (
        <p role="status">{message}</p>
      ) : (
        <button className="btn primary" onClick={submit} disabled={busy}>
          {confirm ? 'Включить напоминания' : 'Отписаться'}
        </button>
      )}
      <Link href="/">Перейти к календарю Kosz</Link>
    </main>
  );
}
