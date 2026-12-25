import ICAL from 'ical.js';

type Slot = [string, string];
const ZONE = 'America/Halifax', DAYS = 14, MAX_EVENTS = 500, MAX_STEPS = 20_000;
const parts = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
/** A clock time with no zone means Halifax time. */
function halifax(t: ICAL.Time) {
  const wall = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
  const seen = (ms: number) => { const p = Object.fromEntries(parts.formatToParts(ms).map((x) => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms; };
  return wall - seen(wall - seen(wall));
}
const ms = (t: ICAL.Time) => (t.zone === ICAL.Timezone.localTimezone ? halifax(t) : t.toJSDate().getTime());

/** Only when, never what. Reads two weeks ahead and stops early, because a calendar can repeat forever on purpose. */
export function busyTimes(text: string, now = Date.now()): Slot[] {
  const cal = new ICAL.Component(ICAL.parse(text)), end = now + DAYS * 86400_000, out: Slot[] = [];
  for (const z of cal.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(new ICAL.Timezone(z));
  let steps = 0;
  const add = (a: ICAL.Time, b: ICAL.Time) => { const s = ms(a), e = ms(b); if (e > now && s < end && e > s && !a.isDate) out.push([new Date(s).toISOString(), new Date(e).toISOString()]); };
  const events = cal.getAllSubcomponents('vevent').slice(0, 5000).filter((e) => e.getFirstPropertyValue('status') !== 'CANCELLED' && e.getFirstPropertyValue('transp') !== 'TRANSPARENT').map((e) => new ICAL.Event(e, { strictExceptions: true }));
  const moved = events.filter((e) => e.isRecurrenceException());
  for (const e of events) {
    if (out.length >= MAX_EVENTS || steps >= MAX_STEPS) break;
    if (!e.startDate || e.isRecurrenceException()) continue;
    if (!e.isRecurring()) { add(e.startDate, e.endDate); continue; }
    for (const x of moved) if (x.uid === e.uid) e.relateException(x);
    const next = e.iterator();
    for (let t = next.next(); t && ms(t) < end && out.length < MAX_EVENTS && steps++ < MAX_STEPS; t = next.next()) { const o = e.getOccurrenceDetails(t); add(o.startDate, o.endDate); }
  }
  return out;
}
