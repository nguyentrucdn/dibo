/**
 * Caches worked out once per map (road graph, spawn spots, …). The endless map grows during a run, so it calls
 * forgetCaches(map) and each is rebuilt from the bigger map on next use.
 */
const all: WeakMap<object, unknown>[] = [];

export function mapCache<K extends object, V>(): WeakMap<K, V> {
  const m = new WeakMap<K, V>();
  all.push(m as WeakMap<object, unknown>);
  return m;
}

export function forgetCaches(key: object): void {
  for (const m of all) m.delete(key);
}
