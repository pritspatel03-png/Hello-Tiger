-- 20,000 made-up students, 40,000 matches, 2 million messages. TEST project only, never the real one.
-- psql "<test project connection string>" -f seed.sql   (after schema.sql, scale.sql and login.sql)
set statement_timeout = 0;
create function pg_temp.u(i bigint) returns uuid language sql immutable as $$ select md5('s'||i)::uuid $$;
insert into login.accounts (id, email) select pg_temp.u(i), 'zz' || lpad(i::text, 6, '0') || '@dal.ca' from generate_series(1,20000) i;
insert into profiles (id,first_name,faculty,year,verified) select pg_temp.u(i),'Student',(array['Arts','Science','Computer Science','Engineering','Health'])[1+i%5],'2nd',true from generate_series(1,20000) i;
insert into private_details (user_id,adult_confirmed_at) select id,now() from profiles;
insert into prompts select pg_temp.u(i),s,'Question','An answer about donairs and rain' from generate_series(1,20000) i, generate_series(1,3) s;
insert into answers select pg_temp.u(i),q,(random()*9)::int,1 from generate_series(1,20000) i, generate_series(1,20) q;
insert into matches (a,b,reasons,released_at,expires_at,a_yes,b_yes,mutual_at)
 select least(x,y),greatest(x,y),'{You both like skating}',now()-interval '5 days',now()+interval '1 day',true,case when m then true end,case when m then now()-interval '4 days' end from (select pg_temp.u(i) x, pg_temp.u(1+(i+d*131)%20000) y, random()<.33 m from generate_series(1,20000) i, unnest(array[1,2]) d) t on conflict do nothing;
create temp table mm as select row_number() over () n,id,a,b from matches where mutual_at is not null;
create index on mm(n);analyze mm;
insert into messages (match_id,sender,kind,body,created_at) select m.id,case when random()<.5 then m.a else m.b end,'text','So. Extra sauce or are we done here',now()-interval '4 days'+g*interval '0.17 second' from generate_series(1,2000000) g join mm m on m.n=1+(g*7919::bigint)%(select count(*) from mm);
insert into busy_times (user_id,starts_at,ends_at,label) select pg_temp.u(i),now()+g*interval '9 hours',now()+g*interval '9 hours'+interval '1 hour','Class' from generate_series(1,20000) i, generate_series(1,20) g;
insert into events (title,place,starts_at,approved_at) select 'Trivia '||g,'Grawood',now()+(g-200)*interval '6 hours',now() from generate_series(1,600) g;
insert into blocks select pg_temp.u(i),pg_temp.u(i+500) from generate_series(1,2000) i;
insert into game_answers select m.id,'flags',r,m.a,'green' from mm m, generate_series(1,8) r;
insert into push_tokens select 'ExponentPushToken['||i||']',pg_temp.u(i) from generate_series(1,20000) i;
insert into crushes select pg_temp.u(i),md5('t'||(random()*20000)::int) from generate_series(1,6000) i;
insert into calendar_shares select a,b,'free_times',now()+interval '3 days' from (select distinct on (a) a,b from mm) q;
vacuum analyze;
select (select count(*) from matches) matches,(select count(*) from mm) mutual,(select count(*) from messages) messages,pg_size_pretty(pg_database_size(current_database())) size;
