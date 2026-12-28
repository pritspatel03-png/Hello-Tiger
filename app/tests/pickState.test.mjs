import assert from 'node:assert/strict';
import { test } from 'node:test';
import { older, pickGate, pickState } from '../src/empty/pickState.ts';

const q = (data, error = null, isPending = false) => ({ data, error, isPending });
const on = { online: true, empty: 'noChats' };

test('an error never looks empty', () => assert.equal(pickState(q(undefined, new Error()), on), 'error'));
test('offline wins over error', () => assert.equal(pickState(q(undefined, new Error()), { ...on, online: false }), 'offline'));
test('still loading', () => assert.equal(pickState(q(undefined, null, true), on), 'loading'));
test('an empty list', () => assert.equal(pickState(q([]), on), 'noChats'));
test('old data stays when a refresh fails', () => assert.equal(pickState(q([1], new Error()), { ...on, online: false }), 'ready'));
test('data that is not a list', () => assert.equal(pickState(q({ total: 0 }), { ...on, isEmpty: true }), 'noChats'));
test('versions', () => { assert.equal(older('1.2.9', '1.10.0'), true); assert.equal(older('2.0.0', '1.9.9'), false); assert.equal(older('1.0', '1.0.0'), false); });
test('repairs come first', () => assert.equal(pickGate({ closedMessage: 'x', appVersion: '1.0.0', minVersion: '2.0.0' }), 'repairs'));
test('suspended', () => assert.equal(pickGate({ appVersion: '1.0.0', minVersion: '1.0.0', status: 'suspended' }), 'suspended'));
test('banned', () => assert.equal(pickGate({ appVersion: '1.0.0', minVersion: '1.0.0', status: 'banned' }), 'removed'));
test('all fine', () => assert.equal(pickGate({ appVersion: '1.0.0', minVersion: '1.0.0', status: 'active' }), null));
