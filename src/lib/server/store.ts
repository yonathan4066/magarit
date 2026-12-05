import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * Local persistence layer (JSON files under DATA_DIR, default ./.data).
 * MOCK/LOCAL: in production replace with a managed DB (Postgres/Supabase) behind the same functions.
 * Writes are serialised per-file and atomic (write temp → rename).
 */

export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), ".data"));

const locks = new Map<string, Promise<unknown>>();
async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(key, next.catch(() => undefined));
  return next;
}

export async function ensureDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

/**
 * Load a collection file as a NULL-PROTOTYPE map: ids such as "constructor" or "hasOwnProperty" (valid per ID_RE)
 * must never resolve to Object.prototype members, and no key can reach a prototype setter.
 */
async function readMap<T>(file: string): Promise<Record<string, T>> {
  const parsed = await readJson<unknown>(file, null);
  const map = Object.create(null) as Record<string, T>;
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) for (const [k, v] of Object.entries(parsed)) map[k] = v as T;
  return map;
}

const own = <T>(map: Record<string, T>, id: string): T | undefined => (Object.hasOwn(map, id) ? map[id] : undefined);

async function writeJsonAtomic(file: string, value: unknown): Promise<void> {
  await ensureDir(path.dirname(file));
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 1), "utf8");
  await fs.rename(tmp, file);
}

/** A keyed collection stored as one JSON object file: { [id]: record } */
export function collection<T extends { id: string }>(name: string) {
  const file = path.join(DATA_DIR, `${name}.json`);
  return {
    file,
    async all(): Promise<T[]> {
      const map = await readMap<T>(file);
      return Object.values(map);
    },
    async get(id: string): Promise<T | undefined> {
      const map = await readMap<T>(file);
      return own(map, id);
    },
    async put(record: T): Promise<T> {
      return withLock(file, async () => {
        const map = await readMap<T>(file);
        map[record.id] = record;
        await writeJsonAtomic(file, map);
        return record;
      });
    },
    async update(id: string, patch: (prev: T | undefined) => T): Promise<T> {
      return withLock(file, async () => {
        const map = await readMap<T>(file);
        const next = patch(own(map, id));
        map[id] = next;
        await writeJsonAtomic(file, map);
        return next;
      });
    },
    async remove(id: string): Promise<boolean> {
      return withLock(file, async () => {
        const map = await readMap<T>(file);
        if (!Object.hasOwn(map, id)) return false;
        delete map[id];
        await writeJsonAtomic(file, map);
        return true;
      });
    },
  };
}

/** Append-only JSON-lines log (events, audit, outbox) */
export function log<T extends object>(name: string) {
  const file = path.join(DATA_DIR, `${name}.jsonl`);
  return {
    file,
    async append(entry: T): Promise<void> {
      await withLock(file, async () => {
        await ensureDir(path.dirname(file));
        await fs.appendFile(file, JSON.stringify(entry) + "\n", "utf8");
      });
    },
    async readAll(limit = 5000): Promise<T[]> {
      try {
        const text = await fs.readFile(file, "utf8");
        const lines = text.split("\n").filter(Boolean);
        return lines.slice(-limit).map((l) => JSON.parse(l) as T);
      } catch {
        return [];
      }
    },
  };
}
