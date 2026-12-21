-- Pair submissions: a single transaction reserves two available learners and records one output.
create or replace function public.mathside_pair_candidates(p_assignment_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.mathside_assignments; u uuid := auth.uid(); peers jsonb;
begin
 select * into a from public.mathside_assignments where id=p_assignment_id and status='published' and work_type='performance_task' and collaboration_mode='pair' and grouping_creator='students';
 if a.id is null or u is null or not mathside_private.is_student(u) or not mathside_private.student_in_section(a.section_id,u) then raise exception 'Pair task unavailable.'; end if;
 if exists(select 1 from public.mathside_performance_group_members where assignment_id=a.id and student_id=u) or mathside_private.has_saved_work(a.id,u) or exists(select 1 from public.mathside_submissions where assignment_id=a.id and student_id=u) then return '[]'::jsonb; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'display_name',p.display_name) order by p.display_name,p.id),'[]'::jsonb) into peers
 from public.mathside_section_members m join public.mathside_profiles p on p.id=m.student_id
 where m.section_id=a.section_id and m.student_id<>u and p.role='student'
 and not exists(select 1 from public.mathside_performance_group_members x where x.assignment_id=a.id and x.student_id=m.student_id)
 and not exists(select 1 from public.mathside_submissions x where x.assignment_id=a.id and x.student_id=m.student_id)
 and not mathside_private.has_saved_work(a.id,m.student_id);
 return peers;
end $$;
revoke all on function public.mathside_pair_candidates(uuid) from public, anon;
grant execute on function public.mathside_pair_candidates(uuid) to authenticated;

create or replace function public.mathside_submit_pair(p_assignment_id uuid,p_partner_id uuid,p_proof_paths jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.mathside_assignments; u uuid:=auth.uid(); g uuid; partner uuid; result jsonb; n integer;
begin
 select * into a from public.mathside_assignments where id=p_assignment_id for update;
 if a.id is null or a.status<>'published' or a.work_type<>'performance_task' or a.collaboration_mode<>'pair' or a.grouping_creator<>'students' or u is null or not mathside_private.is_student(u) or not mathside_private.student_in_section(a.section_id,u) then raise exception 'Pair task unavailable.'; end if;
 select gm.group_id into g from public.mathside_performance_group_members gm where gm.assignment_id=a.id and gm.student_id=u;
 if g is null then
   if p_partner_id is null or not exists(select 1 from jsonb_array_elements(public.mathside_pair_candidates(a.id)) x where x->>'id'=p_partner_id::text) then raise exception 'Your partner is no longer available. Reopen the task and choose another classmate.'; end if;
   select count(*)+1 into n from public.mathside_performance_groups where assignment_id=a.id;
   insert into public.mathside_performance_groups(assignment_id,section_id,name,leader_id,created_by) values(a.id,a.section_id,'Pair '||n,u,'students') returning id into g;
   insert into public.mathside_performance_group_members(group_id,assignment_id,student_id,role) values(g,a.id,u,'leader'),(g,a.id,p_partner_id,'member');
   partner:=p_partner_id;
 else
   if not exists(select 1 from public.mathside_performance_groups where id=g and leader_id=u and created_by='students') then raise exception 'This pair already has a submitter.'; end if;
   select student_id into partner from public.mathside_performance_group_members where group_id=g and student_id<>u;
   if partner is null or (p_partner_id is not null and p_partner_id<>partner) then raise exception 'Your existing pair cannot be changed.'; end if;
 end if;
 if not mathside_private.student_in_section(a.section_id,partner) then raise exception 'Your partner is no longer in this class.'; end if;
 -- Full shared grade; no participation deduction for self-selected pairs.
 insert into public.mathside_performance_participation_ratings(assignment_id,group_id,leader_id,member_id,rating) values(a.id,g,u,partner,5) on conflict do nothing;
 result:=public.mathside_submit_work(a.id,'[]'::jsonb,p_proof_paths);
 return result;
end $$;
revoke all on function public.mathside_submit_pair(uuid,uuid,jsonb) from public, anon;
grant execute on function public.mathside_submit_pair(uuid,uuid,jsonb) to authenticated;

-- Reuse the existing hidden shared-submission marker; do not copy private photo paths.
create or replace function mathside_private.sync_student_pair_submission()
returns trigger language plpgsql security definer set search_path='' as $$
declare partner uuid;
begin
 if new.is_class_mirror then return new; end if;
 select gm.student_id into partner from public.mathside_assignments a
 join public.mathside_performance_groups g on g.assignment_id=a.id and g.leader_id=new.student_id and g.created_by='students'
 join public.mathside_performance_group_members gm on gm.group_id=g.id and gm.student_id<>new.student_id
 where a.id=new.assignment_id and a.work_type='performance_task' and a.collaboration_mode='pair' and a.grouping_creator='students';
 if partner is null then return new; end if;
 insert into public.mathside_submissions(assignment_id,student_id,status,auto_score,teacher_score,feedback,attempt_count,submitted_at,graded_at,graded_by,resubmit_allowed,is_class_mirror)
 values(new.assignment_id,partner,new.status,new.auto_score,new.teacher_score,new.feedback,new.attempt_count,new.submitted_at,new.graded_at,new.graded_by,false,true)
 on conflict(assignment_id,student_id) do update set status=excluded.status,auto_score=excluded.auto_score,teacher_score=excluded.teacher_score,feedback=excluded.feedback,attempt_count=excluded.attempt_count,submitted_at=excluded.submitted_at,graded_at=excluded.graded_at,graded_by=excluded.graded_by,resubmit_allowed=false
 where public.mathside_submissions.is_class_mirror;
 if not found then raise exception 'Your partner already has a separate submission.'; end if;
 return new;
end $$;
revoke all on function mathside_private.sync_student_pair_submission() from public, anon, authenticated;
create trigger mathside_sync_student_pair_submission after insert or update of status,teacher_score,feedback,submitted_at,graded_at on public.mathside_submissions for each row execute function mathside_private.sync_student_pair_submission();

-- Only accounts created by this teacher and not enrolled in any other class are eligible.
create or replace function public.mathside_class_account_delete_candidates(p_section_id uuid)
returns uuid[] language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); ids uuid[];
begin
 if u is null or not exists(select 1 from public.mathside_sections where id=p_section_id and teacher_id=u) then raise exception 'Class not found.'; end if;
 select coalesce(array_agg(m.student_id),'{}'::uuid[]) into ids from public.mathside_section_members m join public.mathside_profiles p on p.id=m.student_id
 where m.section_id=p_section_id and p.role='student' and p.created_by_teacher=u
 and not exists(select 1 from public.mathside_section_members other where other.student_id=m.student_id and other.section_id<>p_section_id);
 return ids;
end $$;
revoke all on function public.mathside_class_account_delete_candidates(uuid) from public, anon;
grant execute on function public.mathside_class_account_delete_candidates(uuid) to authenticated;

-- When a teacher explicitly clears the pair output, clear the shared status too.
create or replace function mathside_private.clear_student_pair_mirror()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.is_class_mirror then return old; end if;
 if not exists(select 1 from public.mathside_submission_clears c where c.assignment_id=old.assignment_id and c.student_id=old.student_id and c.submission_id=old.id) then return old; end if;
 delete from public.mathside_submissions s using public.mathside_assignments a, public.mathside_performance_groups g, public.mathside_performance_group_members gm
 where a.id=old.assignment_id and a.collaboration_mode='pair' and a.grouping_creator='students' and a.status='published'
 and g.assignment_id=a.id and g.created_by='students' and g.leader_id=old.student_id
 and gm.group_id=g.id and gm.student_id<>old.student_id and s.assignment_id=a.id and s.student_id=gm.student_id and s.is_class_mirror;
 return old;
end $$;
revoke all on function mathside_private.clear_student_pair_mirror() from public, anon, authenticated;
create trigger mathside_clear_student_pair_mirror after delete on public.mathside_submissions for each row execute function mathside_private.clear_student_pair_mirror();
