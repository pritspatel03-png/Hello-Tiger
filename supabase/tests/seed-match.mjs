// LOCAL ONLY. Two made-up students, zz000001@dal.ca and zz000002@dal.ca, who matched each other, to click through the app.
// Password for both: a long made up sentence. Safe to run again.
import { execSync } from 'node:child_process';
import { randomBytes, scryptSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { createRequire } from 'node:module';
const sharp = createRequire(new URL('../../web/package.json', import.meta.url))('sharp');

const env = Object.fromEntries(execSync('npx -y supabase status -o env', { cwd: new URL('../..', import.meta.url), encoding: 'utf8' })
  .split('\n').map((l) => l.match(/^(\w+)="?(.*?)"?\s*$/)).filter(Boolean).map((m) => [m[1], m[2]]));
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(env.API_URL)) throw new Error('local only');
const root = createClient(env.API_URL, env.SECRET_KEY, { auth: { persistSession: false } });
const sql = (q) => execSync('docker exec -i supabase_db_Hello-Tiger psql -U postgres -v ON_ERROR_STOP=1 -tA', { input: q, encoding: 'utf8' }).trim();

// the same shape as hashPassword in web/lib/login.ts
const salt = randomBytes(16), hash = `scrypt$${salt.toString('base64')}$${scryptSync('a long made up sentence', salt, 32, { N: 2 ** 16, r: 8, p: 2, maxmem: 256 * 1024 * 1024 }).toString('base64')}`;
const account = (email) => sql(`insert into login.accounts (email, pass_hash) values ('${email}', '${hash}') on conflict (email) do update set pass_hash = excluded.pass_hash, wrong_tries = 0, paused_until = null; select id from login.accounts where email = '${email}'`).split('\n').at(-1);
const me = account('zz000001@dal.ca'), her = account('zz000002@dal.ca');
if (sql(`select count(*) from matches where '${me}' in (a, b)`) !== '0') { console.log('passwords set, match already there'); process.exit(); }
const photo = readFileSync(new URL('../../kit/home-page/campus-phone.jpg', import.meta.url));
for (const who of [me, her]) for (const [bucket, width] of [['photos', 800], ['blurs', 20]]) {
  const up = await root.storage.from(bucket).upload(`${who}/a.jpg`, await sharp(photo).resize(width).jpeg().toBuffer(), { contentType: 'image/jpeg', upsert: true });
  if (up.error) throw up.error;
}
const student = (id, name, faculty, year, gender) => `
insert into profiles (id, first_name, faculty, year, verified) values ('${id}', '${name}', '${faculty}', '${year}', true) on conflict (id) do update set verified = true;
insert into private_details (user_id, birth_date, adult_confirmed_at, gender, wants, hoping_for, free_slots, contact) values ('${id}', '2003-01-01', now(), '${gender}', '{Everyone}', 'Something real', '{1,2}', '@made.up') on conflict (user_id) do nothing;
insert into photos (user_id, slot, path, blur_path, okayed_at) values ('${id}', 1, '${id}/a.jpg', '${id}/a.jpg', now()) on conflict do nothing;
insert into prompts (user_id, slot, question, answer) values ('${id}', 1, 'My 2 AM donair order is', 'Extra sauce. Always.'), ('${id}', 2, 'Green flag: you bring', 'Snacks to the library'), ('${id}', 3, 'Teach me to skate and I’ll teach you', 'How to fold a fitted sheet') on conflict do nothing;`;
sql(`${student(me, 'Sam', 'Arts', '2nd', 'Man')}${student(her, 'Robin', 'Science', '3rd', 'Woman')}
insert into matches (a, b, reasons, released_at, expires_at) values (least('${me}', '${her}')::uuid, greatest('${me}', '${her}')::uuid, '{You''re both looking for something real}', now(), now() + interval '48 hours');
update matches set ${me < her ? 'b_yes' : 'a_yes'} = true where '${me}' in (a, b);
`);
console.log('ready');
