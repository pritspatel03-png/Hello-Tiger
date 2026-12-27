import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { email, type Kind } from './emails.ts';

const fill = { site: 'https://x.test', name: '<b>Al&x', link: 'https://x.test/#confirm=k', code: '012345' };
for (const kind of ['confirm', 'signup', 'known', 'login', 'reset', 'delete', 'changed', 'matches'] as Kind[]) {
  const e = email(kind, fill), all = e.subject + e.html + e.text;
  assert.ok(!all.includes('{{'), kind + ': a blank was left empty');
  assert.ok(!e.html.includes('<b>Al&x'), kind + ': the name must be made safe');
  for (const body of [e.html, e.text]) assert.ok(body.includes('Not affiliated with'), kind + ': the disclaimer is missing');
  assert.equal(all.includes('012345'), ['signup', 'known', 'login', 'reset', 'delete'].includes(kind), kind + ': code');
  for (const [, file] of e.html.matchAll(/https:\/\/x\.test(\/email\/[^"]+)/g)) assert.ok(existsSync(new URL('../public' + file, import.meta.url)), file + ' is missing');
}
assert.throws(() => email('login', { site: 'x' }));
console.log('Emails: ok');
