-- What someone can do who talks to the database directly with the public key, logged in or not. The website itself
-- never does. This looks at every table and function, so it also finds one that a later migration forgets to close.
begin;
select plan(4);

select results_eq(
  $$select r || ' ' || p || ' ' || c.relname::text collate "C" from pg_class c, unnest(array['anon', 'authenticated']) r, unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
      and (has_table_privilege(r, c.oid, p) or (p in ('SELECT', 'INSERT', 'UPDATE') and has_any_column_privilege(r, c.oid, p))) order by 1$$,
  $$values ('anon SELECT courts' collate "C"), ('authenticated SELECT courts')$$, 'they can read the courts, and no other table');
select is_empty(
  $$select r || ' ' || f.oid::regprocedure from pg_proc f, unnest(array['anon', 'authenticated']) r
    where f.pronamespace = 'public'::regnamespace and has_function_privilege(r, f.oid, 'execute')
      -- Functions of extensions, and triggers, which nobody can call
      and f.prorettype <> 'trigger'::regtype and not exists (select 1 from pg_depend d where d.objid = f.oid and d.deptype = 'e')$$,
  'they can run no function');
select is_empty(
  $$select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity$$,
  'row security is on for every table');
select results_eq(
  $$select (tablename || ' ' || cmd || ' ' || qual) collate "C" from pg_policies where schemaname = 'public'$$,
  $$values ('courts SELECT (NOT is_hidden)' collate "C")$$, 'and the only rule lets them read courts that are not hidden');

select * from finish();
rollback;
