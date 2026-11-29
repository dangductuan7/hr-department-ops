// Dữ liệu ứng dụng: nạp toàn bộ vào bộ nhớ khi mở, mỗi thay đổi ghi lại vào nơi lưu trên máy (chờ 400 ms để gom thay đổi).
// Setter giữ đúng chữ ký useState nên các phân hệ không phải sửa.
import { useCallback, useState } from 'react';
import { Backend, TABLES } from './storage';
import { toast } from './runtime';

type Any = any;
type SetState<T> = (u: T | ((p: T) => T)) => void;

let backend: Backend | null = null;
const cache: Record<string, Any> = {};
const timers: Record<string, Any> = {};
let chain: Promise<Any> = Promise.resolve();
let lastError = 0;

const key = (path: string) => path.replace(/\//g, '_');

export async function initStore(b: Backend) {
  backend = b;
  for (const t of TABLES) cache[t] = await b.read(t);
}
export const currentBackend = () => backend;
export const snapshot = () => Object.fromEntries(TABLES.map((t) => [t, cache[t]]));

function persist(name: string) {
  clearTimeout(timers[name]);
  timers[name] = setTimeout(() => {
    const b = backend;
    if (!b) return;
    const data = cache[name];
    chain = chain.then(() => b.write(name, data)).catch((e: Any) => {
      if (Date.now() - lastError > 5000) toast('Không ghi được dữ liệu vào nơi lưu: ' + (e?.message || e));
      lastError = Date.now();
    });
  }, 400);
}

// Ghi ngay mọi thay đổi đang chờ (dùng trước khi đổi nơi lưu)
export async function flush() {
  for (const t of Object.keys(timers)) {
    clearTimeout(timers[t]);
    if (backend) await backend.write(t, cache[t]);
  }
  await chain;
}

export function useCollection<T extends { id: string }>(
  name: string,
  opts: { toModel?: (d: Any) => T; fromModel?: (t: T) => Any; order?: (a: T, b: T) => number; limit?: number } = {}
): [T[], SetState<T[]>, boolean] {
  const [items, setItems] = useState<T[]>(() => {
    let list: T[] = (cache[name] || []).map((d: Any) => (opts.toModel ? opts.toModel(d) : d));
    if (opts.order) list = [...list].sort(opts.order);
    return list;
  });
  const set: SetState<T[]> = useCallback(
    (u) => {
      setItems((prev) => {
        let next = typeof u === 'function' ? (u as Any)(prev) : u;
        if (opts.limit) next = next.slice(0, opts.limit);
        cache[name] = next.map((x: T) => (opts.fromModel ? opts.fromModel(x) : x));
        persist(name);
        return next;
      });
    },
    [name]
  );
  return [items, set, true];
}

export function useDoc<T>(path: string, initial: T, merge?: (stored: Any, init: T) => T): [T, SetState<T>, boolean] {
  const k = key(path);
  const [val, setVal] = useState<T>(() => {
    const s = cache[k];
    if (s === undefined) return initial;
    return merge ? merge(s, initial) : ({ ...initial, ...s } as T);
  });
  const set: SetState<T> = useCallback(
    (u) => {
      setVal((prev) => {
        const next = typeof u === 'function' ? (u as Any)(prev) : u;
        cache[k] = JSON.parse(JSON.stringify(next));
        persist(k);
        return next;
      });
    },
    [k]
  );
  return [val, set, true];
}
