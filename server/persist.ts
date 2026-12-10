import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { RoomSnapshot } from './game.js';

/**
 * Best-effort persistence so a server restart does not wipe a running game.
 * - DATABASE_URL set  → PostgreSQL table `game_rooms` (one JSONB row per room).
 * - otherwise         → a JSON file on local disk (DATA_FILE, default ./data/rooms.json).
 */
export interface Store {
  kind: string;
  loadAll(): Promise<RoomSnapshot[]>;
  save(rooms: RoomSnapshot[]): Promise<void>;
}

class FileStore implements Store {
  kind = 'file';
  constructor(private file: string) {}
  async loadAll() {
    try {
      return JSON.parse(readFileSync(this.file, 'utf8')) as RoomSnapshot[];
    } catch {
      return [];
    }
  }
  async save(rooms: RoomSnapshot[]) {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    writeFileSync(tmp, JSON.stringify(rooms));
    renameSync(tmp, this.file);
  }
}

class PgStore implements Store {
  kind = 'postgres';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private pool: any;
  private ready: Promise<void>;
  constructor(url: string) {
    this.ready = (async () => {
      const pg = await import('pg');
      this.pool = new pg.default.Pool({
        connectionString: url,
        max: 3,
        ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false },
      });
      await this.pool.query(`
        create table if not exists game_rooms (
          code text primary key,
          state jsonb not null,
          updated_at timestamptz not null default now()
        )`);
    })();
  }
  async loadAll() {
    await this.ready;
    const r = await this.pool.query(`select state from game_rooms where updated_at > now() - interval '7 days'`);
    return r.rows.map((x: { state: RoomSnapshot }) => x.state);
  }
  async save(rooms: RoomSnapshot[]) {
    await this.ready;
    for (const s of rooms) {
      await this.pool.query(
        `insert into game_rooms (code, state, updated_at) values ($1, $2, now())
         on conflict (code) do update set state = excluded.state, updated_at = now()`,
        [s.code, JSON.stringify(s)],
      );
    }
  }
}

export function createStore(): Store {
  const url = process.env.DATABASE_URL;
  if (url) return new PgStore(url);
  return new FileStore(process.env.DATA_FILE ?? './data/rooms.json');
}
