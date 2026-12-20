-- Applied to Mathside production on 2026-12-20.
begin;
create schema if not exists mathside_recovery_private;
revoke all on schema mathside_recovery_private from public,anon,authenticated;
grant usage on schema mathside_recovery_private to service_role;
create table if not exists mathside_recovery_private.attempts(
 bucket text primary key, window_start timestamptz not null, attempts integer not null default 1
);
alter table mathside_recovery_private.attempts enable row level security;
revoke all on table mathside_recovery_private.attempts from public,anon,authenticated;
grant select,insert,update,delete on table mathside_recovery_private.attempts to service_role;
create or replace function public.mathside_lrn_signin_attempt(p_bucket text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer; global_n integer; now_at timestamptz:=clock_timestamp();
begin
 if p_bucket is null or p_bucket !~ '^[0-9a-f]{64}$' then return false; end if;
 insert into mathside_recovery_private.attempts as a(bucket,window_start,attempts) values ('global',now_at,1)
 on conflict(bucket) do update set attempts=case when a.window_start<now_at-interval '1 minute' then 1 else least(a.attempts+1,301) end,
 window_start=case when a.window_start<now_at-interval '1 minute' then now_at else a.window_start end returning attempts into global_n;
 if global_n>300 then return false; end if;
 delete from mathside_recovery_private.attempts where bucket<>'global' and window_start<now_at-interval '1 day';
 insert into mathside_recovery_private.attempts as a(bucket,window_start,attempts) values (p_bucket,now_at,1)
 on conflict(bucket) do update set attempts=case when a.window_start<now_at-interval '10 minutes' then 1 else least(a.attempts+1,6) end,
 window_start=case when a.window_start<now_at-interval '10 minutes' then now_at else a.window_start end returning attempts into n;
 return n<=5;
end $$;
revoke all on function public.mathside_lrn_signin_attempt(text) from public,anon,authenticated;
grant execute on function public.mathside_lrn_signin_attempt(text) to service_role;
commit;
