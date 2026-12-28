import assert from 'node:assert/strict';
import { event } from './dates.ts';

const now = Date.parse('2027-02-12T12:00:00Z'), plan = (x: object) => JSON.stringify({ at: '2027-02-16T23:00:00Z', idea: 'Ferry ride', place: 'Alderney', ...x });
const e = event('me', 7, plan({}), now)!;
assert.deepEqual([e.summary, e.location, e.start.dateTime, e.end.dateTime], ['Date: Ferry ride', 'Alderney', '2027-02-16T23:00:00.000Z', '2027-02-17T01:00:00.000Z']);
assert.match(e.id, /^[a-v0-9]{5,1024}$/); // the only letters Google takes
assert.equal(e.id, event('me', 7, plan({}), now)!.id); assert.notEqual(e.id, event('them', 7, plan({}), now)!.id);
for (const bad of ['no', 'null', '[]', plan({ at: 5 }), plan({ at: 'soon' }), plan({ at: '2027-02-01T00:00:00Z' }), plan({ at: '9999-01-01T00:00:00Z' }), plan({ idea: null })]) assert.equal(event('me', 7, bad, now), null);
assert.equal(event('me', 7, plan({ idea: 'x'.repeat(500) }), now)!.summary.length, 86);
