-- Mathside V88: apply only to verified production project after reviewing school approval.
-- No changes to current learner accounts or existing assessment tables.
begin;
create table if not exists public.mathside_privacy_configuration (
  id boolean primary key default true check(id),
  approved boolean not null default false,
  controller_name text,
  privacy_email text,
  policy_version text,
  effective_date date,
  check (not approved or (
    coalesce(length(trim(controller_name)),0)>0 and
    coalesce(privacy_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$',false) and
    coalesce(length(trim(policy_version)),0)>0 and effective_date is not null
  ))
);
alter table public.mathside_privacy_configuration enable row level security;
revoke all on public.mathside_privacy_configuration from public, anon, authenticated;
grant select on public.mathside_privacy_configuration to anon, authenticated;
drop policy if exists privacy_config_read on public.mathside_privacy_configuration;
create policy privacy_config_read on public.mathside_privacy_configuration for select to anon, authenticated using (approved);
insert into public.mathside_privacy_configuration(id) values(true) on conflict do nothing;

create table if not exists public.mathside_privacy_acknowledgments (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 policy_version text not null,
 notice_kind text not null check(notice_kind in ('teacher_agreement','student_notice')),
 acknowledged_at timestamptz not null default now(),
 unique(user_id,policy_version,notice_kind)
);
alter table public.mathside_privacy_acknowledgments enable row level security;
revoke all on public.mathside_privacy_acknowledgments from public, anon, authenticated;
grant select on public.mathside_privacy_acknowledgments to authenticated;
grant insert(policy_version,notice_kind) on public.mathside_privacy_acknowledgments to authenticated;
drop policy if exists own_ack_read on public.mathside_privacy_acknowledgments;
create policy own_ack_read on public.mathside_privacy_acknowledgments for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists own_ack_insert on public.mathside_privacy_acknowledgments;
create policy own_ack_insert on public.mathside_privacy_acknowledgments for insert to authenticated with check (
 user_id=(select auth.uid()) and exists(select 1 from public.mathside_privacy_configuration c where c.approved and c.policy_version=mathside_privacy_acknowledgments.policy_version)
 and exists(select 1 from public.mathside_profiles p where p.id=(select auth.uid()) and ((p.role='teacher' and notice_kind='teacher_agreement') or (p.role='student' and notice_kind='student_notice')))
);

create table if not exists public.mathside_privacy_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 request_type text not null check(request_type in ('access','correction','restriction','erasure','withdrawal','account_deletion')),
 status text not null default 'received' check(status in ('received','in_review','completed','declined','withdrawn')),
 created_at timestamptz not null default now()
);
create index if not exists mathside_privacy_request_user_created_idx on public.mathside_privacy_requests(user_id,created_at desc);
alter table public.mathside_privacy_requests enable row level security;
revoke all on public.mathside_privacy_requests from public, anon, authenticated;
grant select on public.mathside_privacy_requests to authenticated;
grant insert(request_type) on public.mathside_privacy_requests to authenticated;
drop policy if exists own_request_read on public.mathside_privacy_requests;
create policy own_request_read on public.mathside_privacy_requests for select to authenticated using(user_id=(select auth.uid()));
drop policy if exists own_request_insert on public.mathside_privacy_requests;
create policy own_request_insert on public.mathside_privacy_requests for insert to authenticated with check (
 user_id=(select auth.uid()) and status='received' and exists(select 1 from public.mathside_privacy_configuration where approved)
 and exists(select 1 from public.mathside_profiles p where p.id=(select auth.uid()))
);
-- Prevent duplicate open requests from double-clicks / retries.
create unique index if not exists mathside_privacy_open_request_once on public.mathside_privacy_requests(user_id,request_type) where status in ('received','in_review');
commit;

-- Administrator: review the school-approved contact, controller, policy wording,
-- retention, guardian procedure and request routing before changing approved to true.
-- Do not collect guardian documents in public storage or treat acknowledgment as consent.
-- Requests are deliberately self-visible only; the authorized privacy representative
-- must use approved administrative access to review the queue, verify identity, and update status.
