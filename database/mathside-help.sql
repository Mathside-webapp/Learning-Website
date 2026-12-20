-- Run as postgres. Only the Edge Function may call these RPCs.
begin;
create schema if not exists mathside_help;
revoke all on schema mathside_help from public, anon, authenticated;

-- Populate from the authoritative registration service, never from public input.
create table if not exists mathside_help.learners (
  student_id uuid primary key references public.mathside_profiles(id) on delete cascade,
  lrn_mac text unique not null check (lrn_mac ~ '^[a-f0-9]{64}$')
);
create table if not exists mathside_help.schools (
  section_id uuid primary key references public.mathside_sections(id) on delete cascade,
  school text not null check (btrim(school) <> '')
);
create table if not exists mathside_help.limits (
  bucket text primary key, expires timestamptz not null, attempts integer not null
);
create or replace function public.mathside_help_allow(bucket_name text, ceiling_count integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from mathside_help.limits where expires <= now();
  insert into mathside_help.limits as l values (bucket_name, now()+interval '10 minutes', 1)
  on conflict (bucket) do update set attempts = l.attempts+1
  returning attempts into n;
  return n <= ceiling_count;
end $$;

create or replace function mathside_help.clean(v text) returns text
language sql immutable set search_path = '' as $$
  select lower(btrim(regexp_replace(v, '[[:space:]]+', ' ', 'g')))
$$;

create or replace function public.mathside_help_username(
  full_name text, grade text, section_name text, learner_mac text, school_name text
) returns text language sql stable security definer set search_path = '' as $$
  select case when count(distinct p.id)=1 then min(p.username::text) end
  from mathside_help.learners l
  join public.mathside_profiles p on p.id=l.student_id
  join public.mathside_section_members m on m.student_id=p.id
  join public.mathside_sections s on s.id=m.section_id
  join mathside_help.schools h on h.section_id=s.id
  where p.role='student' and l.lrn_mac=learner_mac
    and s.grade_level::text=grade
    and mathside_help.clean(p.display_name)=mathside_help.clean(full_name)
    and mathside_help.clean(s.name)=mathside_help.clean(section_name)
    and mathside_help.clean(h.school)=mathside_help.clean(school_name)
$$;
revoke all on function public.mathside_help_allow(text,integer), public.mathside_help_username(text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.mathside_help_allow(text,integer), public.mathside_help_username(text,text,text,text,text) to service_role;
commit;
