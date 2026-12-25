import assert from 'node:assert/strict';
import { busyTimes } from './ics.ts';

const cal = (...e: string[]) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:x\r\n${e.map((x, i) => `BEGIN:VEVENT\r\nUID:${i}\r\n${x}\r\nEND:VEVENT\r\n`).join('')}END:VCALENDAR`;
const now = Date.parse('2027-02-01T12:00:00Z');
assert.deepEqual(busyTimes(cal('DTSTART;TZID=America/Halifax:20270202T100000\r\nDTEND;TZID=America/Halifax:20270202T110000\r\nSUMMARY:Secret'), now), [['2027-02-02T14:00:00.000Z', '2027-02-02T15:00:00.000Z']]);
assert.equal(busyTimes(cal('DTSTART:20260907T130000Z\r\nDTEND:20260907T140000Z\r\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE'), now).length, 4); // classes that began in September
assert.equal(busyTimes(cal('DTSTART;VALUE=DATE:20270203\r\nDTEND;VALUE=DATE:20270204'), now).length, 0); // birthdays are not busy
assert.equal(busyTimes(cal('DTSTART:20270203T130000Z\r\nDTEND:20270203T140000Z\r\nTRANSP:TRANSPARENT'), now).length, 0);
const t = Date.now();
assert.ok(busyTimes(cal('DTSTART:20270201T130000Z\r\nDTEND:20270201T130001Z\r\nRRULE:FREQ=SECONDLY', 'DTSTART:19700101T130000Z\r\nDTEND:19700101T130001Z\r\nRRULE:FREQ=SECONDLY'), now).length <= 500);
assert.ok(Date.now() - t < 5000, 'a calendar bomb stops early');
assert.throws(() => busyTimes('hello'));
console.log('Calendars: ok');
