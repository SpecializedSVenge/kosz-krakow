type Button =
  { text: string; callback_data: string } | { text: string; url: string };
export type Keyboard = Button[][];
export type TelegramClient = {
  sendMessage(chatId: string, text: string, keyboard?: Keyboard): Promise<void>;
  answerCallbackQuery(id: string): Promise<void>;
  sendCalendar(chatId: string, calendar: string): Promise<void>;
};

export class BotApiTelegramClient implements TelegramClient {
  constructor(
    private readonly botToken: string,
    private readonly request: typeof fetch = fetch,
  ) {}
  async call(
    method: string,
    body: Record<string, unknown> | FormData,
  ): Promise<unknown> {
    const options =
      body instanceof FormData
        ? { body }
        : {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          };
    const response = await this.request(
      `https://api.telegram.org/bot${this.botToken}/${method}`,
      {
        method: 'POST',
        ...options,
        signal: AbortSignal.timeout(method === 'getUpdates' ? 35000 : 12000),
      },
    );
    const data = (await response.json()) as { ok?: boolean; result?: unknown };
    if (!response.ok || !data.ok)
      throw new Error('Telegram rejected ' + method);
    return data.result;
  }
  async sendMessage(chatId: string, text: string, keyboard?: Keyboard) {
    await this.call('sendMessage', {
      chat_id: chatId,
      text,
      link_preview_options: { is_disabled: true },
      ...(keyboard?.length
        ? { reply_markup: { inline_keyboard: keyboard } }
        : {}),
    });
  }
  async answerCallbackQuery(id: string) {
    await this.call('answerCallbackQuery', { callback_query_id: id });
  }
  async sendCalendar(chatId: string, calendar: string) {
    const body = new FormData();
    body.set('chat_id', chatId);
    body.set(
      'document',
      new Blob([calendar], { type: 'text/calendar' }),
      'Kosz.ics',
    );
    body.set(
      'caption',
      'Добавьте файл в календарь. Сигнал накануне в 20:00 по времени Кракова.',
    );
    await this.call('sendDocument', body);
  }
}
