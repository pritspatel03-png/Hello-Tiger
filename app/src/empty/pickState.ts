import type { StateName } from './states';

type Query = { data: unknown; isPending: boolean; error: unknown };
type Extra = { online: boolean; empty: StateName; /** set when data is not a plain list */ isEmpty?: boolean };

/** What should this page show? Always asks in the same order, so an error never looks like "nothing here". */
export function pickState(q: Query, { online, empty, isEmpty }: Extra): 'loading' | 'ready' | StateName {
  const has = q.data !== undefined && q.data !== null;
  if (!has) return !online ? 'offline' : q.error ? 'error' : 'loading';
  // Old data beats an error page: keep showing it and try again quietly
  return (isEmpty ?? (Array.isArray(q.data) && q.data.length === 0)) ? empty : 'ready';
}

type Gate = { closedMessage?: string | null; appVersion: string; minVersion: string; status?: 'active' | 'paused' | 'suspended' | 'banned' };
/** Checks that cover the whole app. Run this in the root layout, before any page. */
export function pickGate(g: Gate): StateName | null {
  if (g.closedMessage) return 'repairs';
  if (older(g.appVersion, g.minVersion)) return 'update';
  if (g.status === 'suspended') return 'suspended';
  if (g.status === 'banned') return 'removed';
  return null;
}
export function older(a: string, b: string): boolean {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0; }
  return false;
}
