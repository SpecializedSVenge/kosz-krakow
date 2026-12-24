import { mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { neon } from '@neondatabase/serverless';
import type { Address } from '@/modules/schedule/model';
import { generateOpaqueToken, hashOpaqueToken } from '@/shared/opaque-token';

type Channel = 'telegram' | 'email';
export type Subscriber = {
  channel: Channel;
  destination: string;
  address: Address;
  unsubscribe: string;
};
type Row = {
  channel: Channel;
  destination: string;
  address: string;
  unsubscribe: string;
};
type Query = (
  text: string,
  ...values: (string | number)[]
) => Promise<Record<string, unknown>[]>;
const schema = [
  `CREATE TABLE IF NOT EXISTS kosz_subscribers (
    channel TEXT NOT NULL, destination TEXT NOT NULL, address TEXT NOT NULL,
    unsubscribe TEXT UNIQUE NOT NULL, PRIMARY KEY (channel,destination)
  )`,
  `CREATE TABLE IF NOT EXISTS kosz_confirmations (
    token TEXT PRIMARY KEY, destination TEXT NOT NULL, address TEXT NOT NULL,
    expires BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS kosz_claims (
    key TEXT PRIMARY KEY, owner TEXT NOT NULL, expires BIGINT NOT NULL
  )`,
];

function sqlite(path: string): Query {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
  return async (text, ...values) => db.prepare(text).all(...values);
}

function postgres(url: string): Query {
  const sql = neon(url);
  return async (text, ...values) => {
    let n = 0;
    return sql.query(
      text.replace(/\?/g, () => '$' + ++n),
      values,
    );
  };
}

export class Store {
  constructor(private readonly query: Query) {}
  async init() {
    for (const statement of schema) await this.query(statement);
    return this;
  }
  async subscribe(channel: Channel, destination: string, address: Address) {
    await this.query(
      `INSERT INTO kosz_subscribers(channel,destination,address,unsubscribe)
    VALUES(?,?,?,?) ON CONFLICT(channel,destination) DO UPDATE SET
    address=excluded.address, unsubscribe=excluded.unsubscribe`,
      channel,
      destination,
      JSON.stringify(address),
      generateOpaqueToken(),
    );
  }
  async current(chatId: string) {
    const [row] = await this.query(
      "SELECT address FROM kosz_subscribers WHERE channel='telegram' AND destination=?",
      chatId,
    );
    return row ? (JSON.parse(String(row.address)) as Address) : null;
  }
  async stop(chatId: string) {
    await this.query(
      "DELETE FROM kosz_subscribers WHERE channel='telegram' AND destination=?",
      chatId,
    );
  }
  async isActive(sub: Subscriber) {
    const [row] = await this.query(
      'SELECT 1 FROM kosz_subscribers WHERE unsubscribe=?',
      sub.unsubscribe,
    );
    return !!row;
  }
  async list() {
    const rows = (await this.query(
      'SELECT channel,destination,address,unsubscribe FROM kosz_subscribers',
    )) as Row[];
    return rows.map(({ address, ...row }): Subscriber => ({
      ...row,
      address: JSON.parse(address) as Address,
    }));
  }
  async challenge(destination: string, address: Address) {
    const token = generateOpaqueToken();
    await this.query(
      'INSERT INTO kosz_confirmations(token,destination,address,expires) VALUES (?,?,?,?)',
      hashOpaqueToken(token),
      destination,
      JSON.stringify(address),
      Date.now() + 86400000,
    );
    return token;
  }
  async confirm(token: string) {
    const [row] = await this.query(
      'DELETE FROM kosz_confirmations WHERE token=? AND expires>? RETURNING destination,address',
      hashOpaqueToken(token),
      Date.now(),
    );
    if (!row) return false;
    await this.subscribe(
      'email',
      String(row.destination),
      JSON.parse(String(row.address)) as Address,
    );
    await this.query(
      'DELETE FROM kosz_confirmations WHERE destination=?',
      String(row.destination),
    );
    return true;
  }
  async unsubscribe(token: string) {
    const removed = await this.query(
      "DELETE FROM kosz_subscribers WHERE channel='email' AND unsubscribe=? RETURNING destination",
      token,
    );
    return !!removed.length;
  }

  // A single atomic statement arbitrates workers, overlapping crons and webhook retries.
  async claim(key: string, ttlMs: number) {
    const owner = generateOpaqueToken();
    const now = Date.now();
    const rows = await this.query(
      `INSERT INTO kosz_claims(key,owner,expires) VALUES(?,?,?)
      ON CONFLICT(key) DO UPDATE SET expires=excluded.expires, owner=excluded.owner
      WHERE kosz_claims.expires<=? RETURNING owner`,
      key,
      owner,
      now + ttlMs,
      now,
    );
    if (!rows.length) return null;
    return {
      release: () =>
        this.query(
          'DELETE FROM kosz_claims WHERE key=? AND owner=?',
          key,
          owner,
        ),
      finish: (ttl: number) =>
        this.query(
          'UPDATE kosz_claims SET expires=? WHERE key=? AND owner=?',
          Date.now() + ttl,
          key,
          owner,
        ),
    };
  }
  async cleanup() {
    await this.query(
      'DELETE FROM kosz_confirmations WHERE expires<=?',
      Date.now(),
    );
    await this.query('DELETE FROM kosz_claims WHERE expires<=?', Date.now());
  }
}

export function memoryStore() {
  return new Store(sqlite(':memory:')).init();
}
let active: Promise<Store> | undefined;
export function getStore() {
  if (!active) {
    const url = process.env.DATABASE_URL;
    if (!url && process.env.VERCEL)
      throw new Error('Neon DATABASE_URL required on Vercel');
    if (!url) mkdirSync('.data', { recursive: true, mode: 0o700 });
    active = new Store(url ? postgres(url) : sqlite('.data/kosz.sqlite'))
      .init()
      .catch((error) => {
        active = undefined;
        throw error;
      });
  }
  return active;
}
