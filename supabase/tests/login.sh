#!/usr/bin/env bash
# Runs login.test.mjs and interest.test.mjs on a throwaway copy of the LOCAL database, so your own local accounts stay. Needs: npx supabase start
set -euo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")"
db=supabase_db_Hello-Tiger rest=supabase_rest_Hello-Tiger
setting() { docker inspect "$rest" --format '{{range .Config.Env}}{{println .}}{{end}}' | grep "^$1=" | cut -d= -f2-; }
done_() { docker stop ht_login_test >/dev/null 2>&1 || true; docker exec "$db" dropdb -U postgres --if-exists --force ht_login_test; }
trap done_ EXIT
docker exec "$db" createdb -U postgres ht_login_test
docker exec "$db" bash -c 'pg_dump -U postgres -Fc postgres | pg_restore -U postgres -d ht_login_test 2>/dev/null' || true # Supabase's own extras can't be copied. The test doesn't need them
docker exec "$db" psql -U postgres -d ht_login_test -qc 'delete from login.accounts; truncate login.codes; truncate public.interest; delete from public.not_interested'
docker run -d --rm --name ht_login_test --network supabase_network_Hello-Tiger -p 127.0.0.1:3999:3000 \
  -e PGRST_DB_URI="$(setting PGRST_DB_URI | sed 's#/postgres$#/ht_login_test#')" -e PGRST_JWT_SECRET="$(setting PGRST_JWT_SECRET)" \
  -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon "$(docker inspect "$rest" --format '{{.Config.Image}}')" >/dev/null
sleep 5
export SIGNING_KEY="$(node -p "JSON.stringify([JSON.parse(require('fs').readFileSync('../signing_keys.json', 'utf8'))].flat()[0])")"
export DB_KEY="$(node -e "const {createPrivateKey, sign} = require('crypto'), k = JSON.parse(process.env.SIGNING_KEY), b = (x) => Buffer.from(JSON.stringify(x)).toString('base64url'), t = b({ alg: 'ES256', typ: 'JWT', kid: k.kid }) + '.' + b({ role: 'service_role', exp: Math.floor(Date.now() / 1000) + 3600 }); console.log(t + '.' + sign('sha256', Buffer.from(t), { key: createPrivateKey({ key: k, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }).toString('base64url'))")"
export DB_URL=http://127.0.0.1:3999 PSQL="docker exec $db psql -U postgres -d ht_login_test -tA"
node --experimental-transform-types --no-warnings login.test.mjs
node --experimental-transform-types --no-warnings interest.test.mjs
