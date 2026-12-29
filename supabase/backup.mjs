// Backups, and bringing things back. How to use it: kit/BACKUPS.md. Needs Docker and a logged-in Supabase CLI.
//   node supabase/backup.mjs save    <project> <folder>
//   node supabase/backup.mjs restore <project> <folder>              everything, into an empty project that has the migrations
//   node supabase/backup.mjs missing <project> <folder> [--tables=public.matches,public.messages] [--person=email] [--yes]
// <project> is the project's ref, or "local". Everything in the folder is locked with supabase/backup-key: without that key it can't be read.
import { execFileSync, spawnSync } from 'node:child_process';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const HERE = fileURLToPath(new URL('.', import.meta.url)), KEEP = 3 * 86400_000, KEY = join(HERE, 'backup-key');
const [what, project, dir, ...more] = process.argv.slice(2), opt = (n) => more.find((x) => x.startsWith(`--${n}=`))?.slice(n.length + 3), yes = more.includes('--yes');
const stop = (say) => { console.error('STOPPED: ' + say); process.exit(1); };
if (!['save', 'restore', 'missing'].includes(what) || !/^(local|[a-z]{20})$/.test(project ?? '') || !dir) stop('Use: node supabase/backup.mjs save|restore|missing <project ref or local> <folder>');
const folder = resolve(dir), files = join(folder, 'files'), local = project === 'local';

// ---------- the lock ----------
if (!existsSync(KEY)) { if (what !== 'save') stop('supabase/backup-key is missing. Put your saved copy back first.'); writeFileSync(KEY, randomBytes(32).toString('hex'), { mode: 0o600 }); console.log('Made supabase/backup-key. Copy it to your password manager now: without it no backup can be opened.'); }
const key = Buffer.from(readFileSync(KEY, 'utf8').trim(), 'hex'); if (key.length !== 32) stop('supabase/backup-key is damaged.');
const lock = (b) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv), body = Buffer.concat([c.update(b), c.final()]); return Buffer.concat([iv, c.getAuthTag(), body]); };
const open = (b) => { const d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]); };
const put = (path, b) => { writeFileSync(path + '.part', lock(b)); renameSync(path + '.part', path); }; // a half-written file never looks finished

// ---------- the project ----------
const cli = (args) => execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['supabase', ...args, ...(local ? [] : [`--remote=${project}`])], { cwd: join(HERE, '..'), shell: process.platform === 'win32', encoding: 'utf8', maxBuffer: 2 ** 30, stdio: ['ignore', 'pipe', 'pipe'] });
const DUMP = ['db', 'dump', '--data-only', '--use-copy', '--schema', 'public,private,login', '--exclude', 'login.sessions,login.refresh,login.codes']; // old logins must not come back to life
function psql(sql) {
  // the CLI makes a short-lived login for its own dump. Borrow it, so nobody has to type the database password
  const env = local ? { PGHOST: 'host.docker.internal', PGPORT: process.env.LOCAL_DB_PORT ?? '54322', PGUSER: 'postgres', PGPASSWORD: 'postgres', PGDATABASE: 'postgres' }
    : Object.fromEntries([...cli([...DUMP, '--dry-run']).matchAll(/^export (PG\w+)="(.*)"\r?$/gm)].map((m) => [m[1], m[2]]));
  const r = spawnSync('docker', ['run', '--rm', '-i', ...Object.keys(env).flatMap((k) => ['-e', k]), 'postgres:17-alpine', 'psql', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '--single-transaction'], { input: 'set role postgres;\n' + sql, env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 2 ** 30 });
  if (r.status !== 0) stop('The database said no, and nothing was changed.\n' + (r.stderr || String(r.error)).split('\n').slice(0, 6).join('\n'));
  return r.stdout.trim();
}
function storage() {
  const o = local ? cli(['status', '--output', 'json']) : cli(['projects', 'api-keys', '--reveal', '--output', 'json']), j = JSON.parse(o.slice(o.search(/[[{]/)));
  const secret = local ? j.SECRET_KEY ?? j.SERVICE_ROLE_KEY : (j.find((k) => k.api_key?.startsWith('sb_secret_')) ?? j.find((k) => k.name === 'service_role')).api_key;
  return createRequire(join(HERE, 'tests/package.json'))('@supabase/supabase-js').createClient(local ? j.API_URL : `https://${project}.supabase.co`, secret, { auth: { persistSession: false } }).storage;
}
const some = async (list, work) => { const todo = [...list]; await Promise.all(Array.from({ length: 6 }, async () => { for (let x; (x = todo.shift());) await work(x); })); };

// ---------- reading a dump ----------
/** [{ table: 'public.matches', cols: '"id", ...', rows: [...] }] and the counters */
function read(sql) {
  const tables = []; let on; const counters = [];
  for (const line of sql.split('\n')) {
    if (on) { if (line === '\\.') on = undefined; else on.rows.push(line); continue; }
    const m = /^COPY "(\w+)"\."(\w+)" \((.*)\) FROM stdin;/.exec(line);
    if (m) tables.push(on = { table: `${m[1]}.${m[2]}`, cols: m[3], rows: [] }); else if (/^SELECT pg_catalog\.setval\(/.test(line)) counters.push(line);
  }
  if (on || !tables.length) stop('This backup is cut off. Use an older one.');
  return { tables, counters };
}
const days = () => (existsSync(folder) ? readdirSync(folder) : []).filter((d) => /^\d{4}-\d\d-\d\dT[\d-]+Z$/.test(d) && existsSync(join(folder, d, 'done'))).sort();
const load = (day) => { try { return { ...read(gunzipSync(open(readFileSync(join(folder, day, 'data')))).toString()), info: JSON.parse(open(readFileSync(join(folder, day, 'done')))) }; } catch { return stop('This backup can’t be opened: it is damaged, or supabase/backup-key is a different key.'); } };
/** Accounts in the fullest backup we keep. A much smaller one was taken after something went wrong */
const people = (day) => { try { return JSON.parse(open(readFileSync(join(folder, day, 'done')))).people; } catch { return 0; } }, most = () => Math.max(0, ...days().map(people));
const pick = () => { const all = days(), day = opt('from') ?? all.at(-1); if (!opt('from') && day && people(day) < most() / 2) stop(`The newest backup has ${people(day)} accounts, an older one has ${most()}. Choose one with --from=\n${all.map((d) => `${d}  ${people(d)} accounts`).join('\n')}`); if (!day || !all.includes(day)) stop(`No finished backup ${opt('from') ?? ''} in ${folder}. There are: ${all.join(', ') || 'none'}`); return day; };
const rowsIn = (tables, name) => tables.find((t) => t.table === name)?.rows.length ?? 0;
// rows that point at something that isn't there. Loading switches these checks off, so do them by hand, and undo everything if one fails
const WHOLE = `do $$ declare c record; n bigint; begin
  for c in select k.conname, k.conrelid::regclass a, k.confrelid::regclass b, string_agg(format('y.%I = x.%I', q.attname, p.attname), ' and ') j, string_agg(format('x.%I is not null', p.attname), ' and ') f
    from pg_constraint k cross join lateral unnest(k.conkey, k.confkey) u(x, y) join pg_attribute p on p.attrelid = k.conrelid and p.attnum = u.x join pg_attribute q on q.attrelid = k.confrelid and q.attnum = u.y
    where k.contype = 'f' and k.connamespace::regnamespace::text in ('public', 'private', 'login') group by 1, 2, 3 loop
    execute format('select count(*) from %s x where %s and not exists (select 1 from %s y where %s)', c.a, c.f, c.b, c.j) into n;
    if n > 0 then raise exception '% rows in % point at something missing in %. Bring that table back too.', n, c.a, c.b; end if;
  end loop; end $$;\n`;

// ---------- save ----------
async function save() {
  const day = new Date().toISOString().replace(/[:.]/g, '-'), to = join(folder, day), was = most(); mkdirSync(to, { recursive: true }); mkdirSync(files, { recursive: true });
  const sql = cli(DUMP), { tables } = read(sql), accounts = rowsIn(tables, 'login.accounts');
  // selfies and data copies are left out on purpose: we promise to erase them within days
  const list = JSON.parse(psql(`select coalesce(json_agg(json_build_array(bucket_id, name, updated_at, created_at)), '[]') from storage.objects where bucket_id not in ('selfies', 'exports')`)), s = list.length && storage(), lost = [];
  const names = list.map(([bucket, name, at, made]) => ({ bucket, name, made, as: createHash('sha256').update(`${bucket}/${name}/${at}`).digest('hex') })), now = new Date();
  await some(names, async (f) => {
    const path = join(files, f.as);
    if (!existsSync(path)) { const r = await s.from(f.bucket).download(f.name); if (r.error) return void lost.push(f); put(path, Buffer.from(await r.data.arrayBuffer())); }
    utimesSync(path, now, now); // still in use today
  });
  if (lost.length > list.length / 100) stop(`${lost.length} of ${list.length} files could not be copied. Try again.`); // a few can be deleted while this runs
  put(join(to, 'data'), gzipSync(sql)); put(join(to, 'done'), Buffer.from(JSON.stringify({ people: accounts, files: names.filter((f) => !lost.includes(f)) })));
  console.log(`Saved ${to}\n${accounts} accounts, ${tables.reduce((n, t) => n + t.rows.length, 0)} rows, ${list.length - lost.length} files`);
  if (accounts < was / 2) stop(`There were ${was} accounts in an earlier backup and ${accounts} now. The new backup is saved, and no old one was deleted. Look before you do anything else.`);
  // three days, then gone. The privacy page promises 30 at most
  for (const d of days()) if (d !== day && Date.now() - statSync(join(folder, d, 'done')).mtimeMs > KEEP) rmSync(join(folder, d), { recursive: true });
  for (const f of readdirSync(files)) if (Date.now() - statSync(join(files, f)).mtimeMs > KEEP) rmSync(join(files, f));
  psql(`do $$ begin if to_regclass('public.jobs') is not null then perform public.job_done('backup', ''); end if; end $$;`); // so the admin page can say how old the last one is
}

// ---------- restore everything ----------
async function putFiles(list) {
  const s = storage(), lost = [], sent = [], type = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', m4a: 'audio/mp4', mp4: 'audio/mp4', webm: 'audio/webm' };
  await some(list, async (f) => { try { const r = await s.from(f.bucket).upload(f.name, open(readFileSync(join(files, f.as))), { contentType: type[f.name.split('.').pop()] ?? 'application/octet-stream' }); if (!r.error) sent.push(f); else if (!/already exists/i.test(r.error.message)) throw r.error; } catch (e) { lost.push(`${f.bucket}: ${e.message}`); } });
  // a photo file newer than its okay stays hidden, in case someone swapped it. These are newer only because we just put them back, so okay them again, unless the file was already newer then
  const again = sent.filter((f) => f.bucket === 'photos' || f.bucket === 'blurs').map((f) => `('${f.name.replaceAll("'", "''")}', '${f.made}'::timestamptz)`);
  if (again.length) psql(`create temp table back (name text, made timestamptz); insert into back values ${again.join(', ')};
update public.photos p set okayed_at = now() where okayed_at is not null and exists (select 1 from back where name in (p.path, regexp_replace(p.path, '-l\\.jpg$', '-s.jpg'), p.blur_path)) and not exists (select 1 from back where name in (p.path, regexp_replace(p.path, '-l\\.jpg$', '-s.jpg'), p.blur_path) and made > p.okayed_at);`);
  console.log(`${list.length - lost.length} of ${list.length} files are back.${lost.length ? ' Run it again for the rest. First problem: ' + lost[0] : ''}`); if (lost.length) process.exitCode = 1;
}
async function restore() {
  const day = pick(), { tables, counters, info } = load(day);
  if (!more.includes('--files-only')) {
    if (psql(`select to_regclass('login.accounts') is not null`) !== 't') stop('This project has no tables yet. First: npx supabase db push --remote=<project>');
    if (Number(psql('select count(*) from login.accounts'))) stop('This project already has accounts in it, and restoring would replace them all. For a few deleted things use "missing". To start over, use a new, empty project.');
    psql(`set local session_replication_role = replica;
do $$ begin execute (select 'truncate ' || string_agg(format('%I.%I', schemaname, tablename), ', ') from pg_tables where schemaname in ('public', 'private', 'login')); end $$;
${tables.map((t) => `copy ${t.table} (${t.cols}) from stdin;\n${t.rows.map((r) => r + '\n').join('')}\\.\n`).join('')}${counters.join('\n')}
${WHOLE}do $$ declare n bigint; begin ${tables.map((t) => `select count(*) into n from ${t.table}; if n <> ${t.rows.length} then raise exception 'wrong number of rows in ${t.table}'; end if;`).join(' ')} end $$;`);
    console.log(`The database is back as it was at ${day}: ${info.people} accounts, every table counted and checked.`);
  }
  await putFiles(info.files);
}

// ---------- put back only what is missing ----------
async function missing() {
  const day = pick(), { tables, info } = load(day), only = opt('tables')?.split(','), person = opt('person')?.toLowerCase(), chosen = only || person;
  if (yes && !chosen) stop('Say which: --tables=... or --person=... Bringing back everything would also bring back people who deleted themselves.');
  if (only?.some((t) => !tables.some((x) => x.table === t))) stop('No such table in the backup. There are: ' + tables.map((t) => t.table).join(', '));
  let ids;
  if (person) { // their row, their matches, and everything that mentions either
    const find = (name, test) => { const t = tables.find((x) => x.table === name), at = t.cols.split(', ').indexOf('"id"'); return t.rows.filter(test).map((r) => r.split('\t')[at]); };
    const [me] = find('login.accounts', (r) => r.split('\t').includes(person)); if (!me) stop('Nobody with that email in this backup.');
    ids = [me, ...find('public.matches', (r) => r.includes(me))];
  }
  const use = tables.filter((t) => t.rows.length && (!only || only.includes(t.table))), at = (t) => `zz_back."${t.table}"`;
  const out = psql(`set local session_replication_role = replica;
create schema zz_back; create temp table said (t text, n bigint);
${use.map((t) => `create table ${at(t)} as select ${t.cols} from ${t.table} limit 0;\ncopy ${at(t)} (${t.cols}) from stdin;\n${t.rows.map((r) => r + '\n').join('')}\\.\n`).join('')}
${use.map((t) => `with x as (insert into ${t.table} (${t.cols}) overriding system value select ${t.cols} from ${at(t)} s ${ids ? `where s::text ~ '${ids.join('|')}'` : ''} on conflict do nothing returning 1) insert into said select '${t.table}', count(*) from x;`).join('\n')}
drop schema zz_back cascade;
${yes ? WHOLE : ''}select t || ': ' || n from said where n > 0;${yes ? '' : '\nrollback;'}`);
  console.log(`Backup ${day}. ${yes ? 'Put back' : 'In the backup but not in the database now'}:\n${out || 'nothing'}`);
  const account = ids?.[0], lost = info.files.filter((f) => (account ? f.name.startsWith(account + '/') : only?.includes('public.photos')));
  if (yes && lost.length) await putFiles(lost); else if (!yes) console.log('\nNothing was changed. Add --yes with --tables=... or --person=... to put those rows back.');
}
await { save, restore, missing }[what]();
