/**
 * Data the app keeps in the browser: one store for each kind of record, made
 * with its starting data and kept between visits. Every screen that reads a
 * store shows a change the moment it is made. (When the app has a database,
 * its records live there; use a store for what stays in the browser.)
 *
 *   // src/lib/data.ts: the starting data is part of the store, so it is
 *   // always there. Give it 8 to 15 realistic rows, written out as fixed
 *   // values: no random ids and no "now" dates.
 *   import { createStore } from "@/lib/store";
 *   export type Product = { id: string; name: string; stock: number };
 *   export const products = createStore<Product[]>("products", () => [
 *     { id: "p1", name: "Linen shirt", stock: 42 },
 *     { id: "p2", name: "Canvas tote", stock: 7 },
 *   ]);
 *
 *   // in a component: read it, and change it with set
 *   const list = products.use();
 *   products.set((all) => all.filter((p) => p.id !== id));
 *
 *   // outside a component (an agent, a timer, a simulated service)
 *   const current = products.get();
 *
 * Keep this data here, not in useState and not in localStorage directly: a
 * change made that way does not reach the other screens.
 */
import { useSyncExternalStore } from "react";

export interface Store<T> {
  /** The current value, for code outside components. */
  get(): T;
  /** Replace the value, or change the current one. Saved, and shown everywhere. */
  set(next: T | ((current: T) => T)): void;
  /** The current value inside a component, which redraws when it changes. */
  use(): T;
  /** Back to the starting data. */
  reset(): void;
}

/**
 * The field names a value's records have, to tell an old saved shape; null
 * when there is no record to compare (nothing signed in, an empty list).
 */
function shapeOf(value: unknown): string | null {
  const sample = Array.isArray(value) ? value[0] : value;
  return sample && typeof sample === "object"
    ? Object.keys(sample).sort().join(",")
    : null;
}

export function createStore<T>(name: string, startingData: () => T): Store<T> {
  const key = `app:${name}`;
  const listeners = new Set<() => void>();
  let value: T | undefined;
  // Made once and used for both the first render and the start.
  let start: { value: T } | undefined;
  const starting = () => (start ??= { value: startingData() }).value;

  const get = (): T => {
    if (value === undefined) {
      try {
        const saved = localStorage.getItem(key);
        const parsed = saved === null ? undefined : (JSON.parse(saved) as T);
        // Data saved before the starting data changed shape (a field added
        // or renamed) would break the screens that expect the new fields.
        // Only records can be compared: a store that starts empty or with
        // nothing (no one signed in) keeps whatever was saved.
        const expected = shapeOf(starting());
        value =
          parsed === undefined
            ? starting()
            : expected !== null && shapeOf(parsed) !== expected
              ? starting()
              : parsed;
      } catch {
        // No storage, or what was saved could not be read: start fresh.
        value = starting();
      }
    }
    return value;
  };

  const set = (next: T | ((current: T) => T)) => {
    const current = get();
    let updated =
      typeof next === "function" ? (next as (current: T) => T)(current) : next;
    // Changed in place and handed back: still a change, so it is copied and
    // every screen redraws.
    if (
      updated === current &&
      updated !== null &&
      typeof updated === "object"
    ) {
      updated = (Array.isArray(updated) ? [...updated] : { ...updated }) as T;
    }
    value = updated;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage full or unavailable: the change still shows on screen.
    }
    for (const listener of listeners) listener();
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  return {
    get,
    set,
    use: () => useSyncExternalStore(subscribe, get, starting),
    reset: () => set(startingData()),
  };
}
