type Ask<T> = { key: string; yes: (x: T | undefined) => void; no: (e: unknown) => void };
/** Rows on a page that each ask for their own thing share one request. `load` gets every key asked for within 10 ms. */
export function batch<T>(load: (keys: string[]) => Promise<Map<string, T>>) {
  let asks: Ask<T>[] = [];
  const send = () => {
    const all = asks; asks = [];
    load([...new Set(all.map((a) => a.key))]).then((found) => all.forEach((a) => a.yes(found.get(a.key))), (e) => all.forEach((a) => a.no(e)));
  };
  return (key: string) => new Promise<T | undefined>((yes, no) => { if (asks.push({ key, yes, no }) === 1) setTimeout(send, 10); });
}
