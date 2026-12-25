import { older, pickGate, pickState } from './pickState';

const q = (data: unknown, error: unknown = null, isPending = false) => ({ data, error, isPending });
const on = { online: true, empty: 'noChats' as const };

test('an error never looks empty', () => expect(pickState(q(undefined, new Error()), on)).toBe('error'));
test('offline wins over error', () => expect(pickState(q(undefined, new Error()), { ...on, online: false })).toBe('offline'));
test('still loading', () => expect(pickState(q(undefined, null, true), on)).toBe('loading'));
test('an empty list', () => expect(pickState(q([]), on)).toBe('noChats'));
test('old data stays when a refresh fails', () => expect(pickState(q([1], new Error()), { ...on, online: false })).toBe('ready'));
test('data that is not a list', () => expect(pickState(q({ total: 0 }), { ...on, isEmpty: true })).toBe('noChats'));
test('versions', () => { expect(older('1.2.9', '1.10.0')).toBe(true); expect(older('2.0.0', '1.9.9')).toBe(false); expect(older('1.0', '1.0.0')).toBe(false); });
test('repairs come first', () => expect(pickGate({ closedMessage: 'x', appVersion: '1.0.0', minVersion: '2.0.0' })).toBe('repairs'));
test('banned', () => expect(pickGate({ appVersion: '1.0.0', minVersion: '1.0.0', status: 'banned' })).toBe('removed'));
test('all fine', () => expect(pickGate({ appVersion: '1.0.0', minVersion: '1.0.0', status: 'active' })).toBe(null));
