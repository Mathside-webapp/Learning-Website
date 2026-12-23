alter table public.mathside_submissions add column if not exists written_output text check(char_length(written_output)<=500);
alter table public.mathside_performance_groups add column if not exists shared_grade boolean not null default false;
CREATE OR REPLACE FUNCTION mathside_private.clear_student_pair_mirror()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if old.is_class_mirror then return old; end if;
 if not exists(select 1 from public.mathside_submission_clears c where c.assignment_id=old.assignment_id and c.student_id=old.student_id and c.submission_id=old.id) then return old; end if;
 delete from public.mathside_submissions s using public.mathside_assignments a, public.mathside_performance_groups g, public.mathside_performance_group_members gm
 where a.id=old.assignment_id and (a.collaboration_mode='pair' or (a.collaboration_mode='group' and g.shared_grade)) and a.grouping_creator='students' and a.status='published'
 and g.assignment_id=a.id and g.created_by='students' and g.leader_id=old.student_id
 and gm.group_id=g.id and gm.student_id<>old.student_id and s.assignment_id=a.id and s.student_id=gm.student_id and s.is_class_mirror;
 return old;
end $function$
;
CREATE OR REPLACE FUNCTION public.mathside_get_available_groupmates(p_assignment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_assignment public.mathside_assignments;
  v_total integer := 0;
  v_max_members integer := 2;
  v_students jsonb := '[]'::jsonb;
begin
  if v_uid is null or not mathside_private.is_student(v_uid) then raise exception 'Student account required.'; end if;
  select * into v_assignment from public.mathside_assignments where id=p_assignment_id and status='published';
  if v_assignment.id is null then raise exception 'Performance task not found.'; end if;
  if coalesce(v_assignment.work_type,'written_work') <> 'performance_task'
     or coalesce(v_assignment.collaboration_mode,'individual') = 'individual'
     or coalesce(v_assignment.grouping_creator,'teacher') <> 'students' then
    raise exception 'Student-created teams are not enabled for this task.';
  end if;
  if not mathside_private.student_in_section(v_assignment.section_id,v_uid) then raise exception 'This task is not assigned to you.'; end if;
  if exists(select 1 from public.mathside_performance_group_members where assignment_id=p_assignment_id and student_id=v_uid) then
    return jsonb_build_object('students','[]'::jsonb,'max_members',2);
  end if;

  select count(*) into v_total from public.mathside_section_members where section_id=v_assignment.section_id;
  if v_assignment.collaboration_mode='pair' then
    v_max_members := 2;
  else
    v_max_members := greatest(2, ceil(v_total::numeric / greatest(1,coalesce(v_assignment.group_count,1)))::integer);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'display_name',p.display_name) order by p.display_name),'[]'::jsonb)
  into v_students
  from public.mathside_section_members sm
  join public.mathside_profiles p on p.id=sm.student_id
  where sm.section_id=v_assignment.section_id
    and sm.student_id<>v_uid and p.role='student' and not mathside_private.has_saved_work(p_assignment_id,sm.student_id) and not exists(select 1 from public.mathside_submissions s where s.assignment_id=p_assignment_id and s.student_id=sm.student_id)
    and not exists(
      select 1 from public.mathside_performance_group_members gm
      where gm.assignment_id=p_assignment_id and gm.student_id=sm.student_id
    );

  return jsonb_build_object('students',v_students,'max_members',v_max_members);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.mathside_get_performance_team(p_assignment_id uuid, p_student_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_assignment public.mathside_assignments;
  v_student_id uuid;
  v_group public.mathside_performance_groups;
  v_members jsonb := '[]'::jsonb;
begin
  if v_uid is null then raise exception 'You must be signed in.'; end if;
  select * into v_assignment from public.mathside_assignments where id = p_assignment_id;
  if v_assignment.id is null then raise exception 'Performance task not found.'; end if;

  if p_student_id is not null and p_student_id <> v_uid then
    if v_assignment.teacher_id <> v_uid then raise exception 'You cannot view this team.'; end if;
    v_student_id := p_student_id;
  else
    v_student_id := v_uid;
    if v_assignment.teacher_id <> v_uid and not mathside_private.student_in_section(v_assignment.section_id, v_uid) then
      raise exception 'This performance task is not assigned to you.';
    end if;
  end if;

  if coalesce(v_assignment.collaboration_mode,'individual') = 'individual' then
    return jsonb_build_object(
      'mode','individual','grouping_creator',coalesce(v_assignment.grouping_creator,'teacher'),
      'group_count',v_assignment.group_count,'group',null,'leader_id',null,
      'is_leader',false,'members','[]'::jsonb
    );
  end if;

  select g.* into v_group
  from public.mathside_performance_group_members gm
  join public.mathside_performance_groups g on g.id = gm.group_id
  where gm.assignment_id = p_assignment_id and gm.student_id = v_student_id
  limit 1;

  if v_group.id is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id,
      'display_name', p.display_name,
      'role', gm.role
    ) order by case when gm.role='leader' then 0 else 1 end, p.display_name), '[]'::jsonb)
    into v_members
    from public.mathside_performance_group_members gm
    join public.mathside_profiles p on p.id = gm.student_id
    where gm.group_id = v_group.id;
  end if;

  return jsonb_build_object(
    'mode',coalesce(v_assignment.collaboration_mode,'individual'),
    'grouping_creator',coalesce(v_assignment.grouping_creator,'teacher'),
    'group_count',v_assignment.group_count,
    'group',case when v_group.id is null then null else jsonb_build_object('id',v_group.id,'name',v_group.name,'shared_grade',v_group.shared_grade) end,
    'leader_id',v_group.leader_id,
    'is_leader',v_group.leader_id = v_uid,
    'members',v_members
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.mathside_r2_authorize(p_user_id uuid, p_bucket text, p_path text, p_operation text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  parts text[] := string_to_array(p_path, '/');
  owner_id uuid;
  context_id uuid;
  role_name text;
  a public.mathside_assignments%ROWTYPE;
BEGIN
  IF p_user_id IS NULL OR array_length(parts,1) IS DISTINCT FROM 3
     OR p_path !~ '^[0-9a-f-]+/[0-9a-f-]+/[a-zA-Z0-9._-]{1,160}$'
     OR parts[3] IN ('.','..') THEN RETURN false; END IF;
  owner_id := mathside_private.safe_uuid(parts[1]);
  context_id := mathside_private.safe_uuid(parts[2]);
  IF owner_id IS NULL OR context_id IS NULL
     OR parts[1] <> owner_id::text OR parts[2] <> context_id::text THEN
    RETURN false;
  END IF;
  SELECT role INTO role_name FROM public.mathside_profiles WHERE id=p_user_id;
  IF role_name IS NULL OR role_name NOT IN ('student','teacher') THEN RETURN false; END IF;
  IF p_operation NOT IN ('upload','read','remove') THEN RETURN false; END IF;

  IF p_bucket = 'mathside-avatars' THEN
    IF parts[3] NOT IN ('avatar.jpg','source.jpg') THEN RETURN false; END IF;
    IF owner_id = p_user_id THEN RETURN true; END IF;
    RETURN p_operation = 'read' AND role_name = 'teacher'
      AND parts[3] = 'avatar.jpg'
      AND EXISTS (SELECT 1 FROM public.mathside_profiles s
        WHERE s.id=owner_id AND s.role='student' AND s.avatar_path=p_path
        AND mathside_private.teacher_can_view_student(s.id,p_user_id));
  END IF;

  IF p_bucket NOT IN ('mathside-assignment-images','mathside-submission-proofs') THEN RETURN false; END IF;
  SELECT * INTO a FROM public.mathside_assignments WHERE id=context_id;

  IF p_bucket = 'mathside-assignment-images' THEN
    -- Owner may clean up an obsolete upload even after a failed assignment insert/delete.
    IF p_operation='remove' THEN RETURN role_name='teacher' AND owner_id=p_user_id; END IF;
    IF a.id IS NULL OR owner_id <> a.teacher_id THEN RETURN false; END IF;
    IF p_operation='upload' THEN RETURN role_name='teacher' AND owner_id=p_user_id; END IF;
    RETURN (role_name='teacher' AND owner_id=p_user_id)
      OR (role_name='student' AND a.status IN ('published','archived')
        AND mathside_private.student_in_section(a.section_id,p_user_id)
        AND (a.image_path=p_path OR a.rubric_path=p_path OR coalesce(a.image_paths,'[]'::jsonb) ? p_path));
  END IF;

  -- Proofs: ordinary client cleanup never deletes evidence, including drafts.
  IF p_operation='remove' THEN RETURN false; END IF;
  IF p_operation='upload' THEN
    RETURN a.id IS NOT NULL AND a.status='published' AND owner_id=p_user_id
      AND role_name='student' AND mathside_private.student_in_section(a.section_id,p_user_id)
      AND (coalesce(a.collaboration_mode,'individual')='individual'
        OR EXISTS (SELECT 1 FROM public.mathside_performance_groups g
          WHERE g.assignment_id=a.id AND g.leader_id=p_user_id)
        -- Student-selected pairs are created atomically at submission, not during staging.
        OR (a.work_type='performance_task' AND a.collaboration_mode in ('pair','group') AND a.grouping_creator='students'
          AND NOT EXISTS (SELECT 1 FROM public.mathside_performance_group_members m
            WHERE m.assignment_id=a.id AND m.student_id=p_user_id AND NOT EXISTS (SELECT 1 FROM public.mathside_performance_groups g WHERE g.id=m.group_id AND g.created_by='students' AND g.leader_id IS NULL AND a.collaboration_mode='group'))
          AND NOT mathside_private.has_saved_work(a.id,p_user_id)
          AND NOT EXISTS (SELECT 1 FROM public.mathside_submissions sub
            WHERE sub.assignment_id=a.id AND sub.student_id=p_user_id)));
  END IF;
  RETURN (role_name='student' AND owner_id=p_user_id)
    OR (role_name='teacher' AND a.teacher_id=p_user_id)
    OR (role_name='student' AND a.id IS NOT NULL
      AND mathside_private.can_read_class_submission_proof(a.id,owner_id,p_user_id));
END;
$function$
;
CREATE OR REPLACE FUNCTION public.mathside_save_participation_ratings(p_assignment_id uuid, p_group_id uuid, p_ratings jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_assignment public.mathside_assignments;
  v_item jsonb;
  v_member uuid;
  v_rating integer;
  v_seen uuid[] := '{}'::uuid[];
  v_expected integer;
  v_representative_score numeric(10,2);
begin
  if v_uid is null then raise exception 'You must be signed in.'; end if;
  select * into v_assignment from public.mathside_assignments
    where id = p_assignment_id for update;
  if v_assignment.id is null then raise exception 'Performance task not found.'; end if;
  if not exists (
    select 1 from public.mathside_performance_groups g
    where g.id = p_group_id and g.assignment_id = p_assignment_id
      and g.section_id = v_assignment.section_id and g.leader_id = v_uid
  ) then raise exception 'Only the selected team leader can rate members.'; end if;
  if exists(select 1 from public.mathside_performance_groups where id=p_group_id and shared_grade) then raise exception 'Shared grades have no peer ratings.'; end if;
  if jsonb_typeof(coalesce(p_ratings, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_ratings, '[]'::jsonb)) > 500 then
    raise exception 'Invalid participation rating list.';
  end if;

  if v_assignment.collaboration_mode = 'class' then
    if v_assignment.status <> 'published' or not mathside_private.is_student(v_uid)
       or not mathside_private.student_in_section(v_assignment.section_id, v_uid) then
      raise exception 'Class participation ratings cannot be changed for this task.';
    end if;
    select count(*) into v_expected
    from public.mathside_performance_group_members gm
    where gm.group_id = p_group_id and gm.student_id <> v_uid;
    if jsonb_array_length(coalesce(p_ratings, '[]'::jsonb)) <> v_expected then
      raise exception 'Rate every class member before saving.';
    end if;
  end if;

  for v_item in select value from jsonb_array_elements(coalesce(p_ratings, '[]'::jsonb)) loop
    begin
      v_member := (v_item->>'member_id')::uuid;
      v_rating := (v_item->>'rating')::integer;
    exception when others then raise exception 'Invalid member rating.'; end;
    if v_rating not between 1 and 5 then raise exception 'Ratings must be from 1 to 5.'; end if;
    if v_member is null or v_member = v_uid or v_member = any(v_seen) or
       not exists (select 1 from public.mathside_performance_group_members gm
                   where gm.group_id = p_group_id and gm.assignment_id = p_assignment_id
                     and gm.student_id = v_member) then
      raise exception 'Invalid or repeated team member rating.';
    end if;
    if v_assignment.collaboration_mode = 'class' and
       not mathside_private.student_in_section(v_assignment.section_id, v_member) then
      raise exception 'A rated learner is not enrolled in this section.';
    end if;
    v_seen := array_append(v_seen, v_member);
    insert into public.mathside_performance_participation_ratings
      (assignment_id, group_id, leader_id, member_id, rating, updated_at)
    values (p_assignment_id, p_group_id, v_uid, v_member, v_rating, now())
    on conflict (assignment_id, member_id) do update set
      group_id = excluded.group_id, leader_id = excluded.leader_id,
      rating = excluded.rating, updated_at = now();
  end loop;

  -- A leader can update a rating while the task is active. Refresh existing
  -- graded mirrors immediately, without overwriting a teacher override.
  if v_assignment.collaboration_mode = 'class' then
    select s.teacher_score into v_representative_score
    from public.mathside_submissions s
    where s.assignment_id = p_assignment_id and s.student_id = v_uid
      and s.status = 'graded' and not s.is_class_mirror;
    if found and v_representative_score is not null then
      update public.mathside_submissions s
      set teacher_score = mathside_private.class_member_score(
            p_assignment_id, s.student_id, v_representative_score),
          updated_at = now()
      where s.assignment_id = p_assignment_id and s.is_class_mirror;
    end if;
  end if;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.mathside_submit_work(p_assignment_id uuid, p_answers jsonb DEFAULT '[]'::jsonb, p_proof_paths jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_assignment public.mathside_assignments;
  v_existing public.mathside_submissions;
  v_submission_id uuid;
  v_auto_score numeric(10,2) := 0;
  v_attempt integer := 1;
  v_answer jsonb;
  v_question public.mathside_questions;
  v_key text;
  v_text text; written text;
  v_correct boolean;
  v_paths jsonb := case when jsonb_typeof(coalesce(p_proof_paths,'[]'::jsonb))='array' then coalesce(p_proof_paths,'[]'::jsonb) else '[]'::jsonb end;
  v_first_path text;
  v_path_item text;
begin
  if v_uid is null then raise exception 'You must be signed in.'; end if;
  if not mathside_private.is_student(v_uid) then raise exception 'Only student accounts can submit classwork.'; end if;

  select * into v_assignment
  from public.mathside_assignments
  where id = p_assignment_id and status = 'published';
  if v_assignment.id is null then raise exception 'This activity is closed or archived.'; end if;
  if not mathside_private.student_in_section(v_assignment.section_id, v_uid) then
    raise exception 'This classwork is not assigned to your section.';
  end if;

  if coalesce(v_assignment.work_type,'written_work')='performance_task'
     and coalesce(v_assignment.collaboration_mode,'individual') <> 'individual'
     and not exists(
       select 1 from public.mathside_performance_groups g
       where g.assignment_id=p_assignment_id and g.leader_id=v_uid
     ) then
    raise exception 'Only your team leader can submit this performance task.';
  end if;

  if v_assignment.work_type='performance_task' then written:=nullif(btrim(p_answers->0->>'written_output'),''); end if;
  if written is null and jsonb_array_length(v_paths) < 1 and (coalesce(v_assignment.work_type, 'written_work') <> 'written_work' or coalesce(v_assignment.require_solution_photo, true)) then
    raise exception 'Upload at least one solution or output picture before submitting.';
  end if;
  if jsonb_array_length(v_paths) > 10 then raise exception 'Choose up to 10 uploaded pictures for one submission.'; end if;

  for v_path_item in select elem #>> '{}' from jsonb_array_elements(v_paths) as supplied_path(elem) loop
    if v_path_item is null or v_path_item not like v_uid::text || '/' || p_assignment_id::text || '/%' then
      raise exception 'Invalid upload path for this submission.';
    end if;
  end loop;

  select elem #>> '{}' into v_first_path from jsonb_array_elements(v_paths) as path_item(elem) limit 1;

  select * into v_existing from public.mathside_submissions
  where assignment_id = p_assignment_id and student_id = v_uid for update;

  if v_existing.id is not null then
    if not v_assignment.allow_resubmission then raise exception 'This classwork has already been submitted.'; end if;
    if not coalesce(v_existing.resubmit_allowed,false) then raise exception 'Your teacher has not allowed another attempt yet.'; end if;
    v_submission_id := v_existing.id;
    v_attempt := v_existing.attempt_count + 1;
    delete from public.mathside_submission_answers where submission_id = v_submission_id;
    update public.mathside_submissions
    set written_output=written,status='submitted', proof_path=v_first_path, proof_paths=v_paths,
        auto_score=0, teacher_score=null, feedback=null,
        attempt_count=v_attempt, submitted_at=now(), graded_at=null, graded_by=null,
        resubmit_allowed=false, updated_at=now()
    where id=v_submission_id;
  else
    insert into public.mathside_submissions(assignment_id,student_id,proof_path,proof_paths,status,resubmit_allowed,written_output)
    values(p_assignment_id,v_uid,v_first_path,v_paths,'submitted',false,written)
    returning id into v_submission_id;
  end if;

  for v_answer in select value from jsonb_array_elements(coalesce(p_answers,'[]'::jsonb)) loop
    select q.* into v_question from public.mathside_questions q
    where q.id = mathside_private.safe_uuid(v_answer->>'question_id') and q.assignment_id = p_assignment_id;
    if v_question.id is null then continue; end if;
    select k.correct_answer into v_key from public.mathside_question_keys k where k.question_id=v_question.id;
    v_text := coalesce(v_answer->>'answer','');
    v_correct := length(mathside_private.normalize_math_answer(v_key)) > 0
      and mathside_private.normalize_math_answer(v_text) = mathside_private.normalize_math_answer(v_key);
    insert into public.mathside_submission_answers(submission_id,question_id,answer_text,is_correct,manual_is_correct,awarded_points)
    values(v_submission_id,v_question.id,v_text,v_correct,null,case when v_correct then v_question.max_points else 0 end);
    if v_correct then v_auto_score := v_auto_score + v_question.max_points; end if;
  end loop;

  update public.mathside_submissions set auto_score=v_auto_score, updated_at=now() where id=v_submission_id;
  return jsonb_build_object('submission_id',v_submission_id,'auto_score',v_auto_score,'attempt_count',v_attempt,'proof_paths',v_paths);
end;
$function$
;
CREATE OR REPLACE FUNCTION mathside_private.sync_class_submission()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_assignment public.mathside_assignments;
  v_leader uuid;
begin
  if tg_op='UPDATE' then
    if current_setting('mathside.proof_cleanup',true)='on'
       and (to_jsonb(new)-'proof_path'-'proof_paths'-'updated_at')
         = (to_jsonb(old)-'proof_path'-'proof_paths'-'updated_at') then
      return new;
    end if;
  end if;
  if new.is_class_mirror then return new; end if;
  select * into v_assignment from public.mathside_assignments where id = new.assignment_id;
  if v_assignment.id is null or v_assignment.work_type <> 'performance_task'
      or v_assignment.collaboration_mode <> 'class' then return new; end if;
  select leader_id into v_leader from public.mathside_performance_groups
    where assignment_id = new.assignment_id limit 1;
  if v_leader is null or new.student_id <> v_leader then return new; end if;

  if tg_op = 'UPDATE' then
    if new.submitted_at is distinct from old.submitted_at and new.status = 'submitted' then
      delete from public.mathside_class_score_overrides where assignment_id = new.assignment_id;
    end if;
  end if;

  insert into public.mathside_submissions (
    assignment_id, student_id, status, proof_path, proof_paths, auto_score, teacher_score,
    feedback, attempt_count, submitted_at, graded_at, graded_by, updated_at,
    resubmit_allowed, is_class_mirror, class_video_url, class_project_url,written_output
  )
  select new.assignment_id, sm.student_id, new.status, new.proof_path, new.proof_paths,
    new.auto_score,
    case when new.status = 'graded' then
      mathside_private.class_member_score(new.assignment_id, sm.student_id, new.teacher_score)
    else null end,
    new.feedback, new.attempt_count, new.submitted_at, new.graded_at, new.graded_by, now(),
    false, true, new.class_video_url, new.class_project_url,new.written_output
  from public.mathside_section_members sm
  where sm.section_id = v_assignment.section_id and sm.student_id <> v_leader
  on conflict (assignment_id, student_id) do update
    set status = excluded.status,
        proof_path = excluded.proof_path,
        proof_paths = excluded.proof_paths,
        auto_score = excluded.auto_score,
        teacher_score = excluded.teacher_score,
        feedback = excluded.feedback,
        attempt_count = excluded.attempt_count,
        submitted_at = excluded.submitted_at,
        graded_at = excluded.graded_at,
        graded_by = excluded.graded_by,
        updated_at = now(),
        resubmit_allowed = false,
        is_class_mirror = true,
        class_video_url = excluded.class_video_url,
        class_project_url=excluded.class_project_url,written_output=excluded.written_output;
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION mathside_private.sync_student_pair_submission()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare partner uuid;
begin
 if new.is_class_mirror then return new; end if;
 for partner in select gm.student_id from public.mathside_assignments a
 join public.mathside_performance_groups g on g.assignment_id=a.id and g.leader_id=new.student_id and g.created_by='students'
 join public.mathside_performance_group_members gm on gm.group_id=g.id and gm.student_id<>new.student_id
 where a.id=new.assignment_id and a.work_type='performance_task' and (a.collaboration_mode='pair' or (a.collaboration_mode='group' and g.shared_grade)) and a.grouping_creator='students' loop
 insert into public.mathside_submissions(assignment_id,student_id,status,auto_score,teacher_score,feedback,attempt_count,submitted_at,graded_at,graded_by,resubmit_allowed,is_class_mirror,written_output)
 values(new.assignment_id,partner,new.status,new.auto_score,new.teacher_score,new.feedback,new.attempt_count,new.submitted_at,new.graded_at,new.graded_by,false,true,new.written_output)
 on conflict(assignment_id,student_id) do update set status=excluded.status,auto_score=excluded.auto_score,teacher_score=excluded.teacher_score,feedback=excluded.feedback,attempt_count=excluded.attempt_count,submitted_at=excluded.submitted_at,graded_at=excluded.graded_at,graded_by=excluded.graded_by,resubmit_allowed=false,written_output=excluded.written_output
 where public.mathside_submissions.is_class_mirror;
 if not found then raise exception 'Your partner already has a separate submission.'; end if;
 end loop;
 return new;
end $function$
;
create or replace function public.mathside_submit_self_team(p_assignment_id uuid,p_member_ids uuid[],p_proof_paths jsonb,p_written_output text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare a public.mathside_assignments; u uuid:=auth.uid(); g public.mathside_performance_groups; m uuid; choices jsonb; n integer;
begin
 select * into a from public.mathside_assignments where id=p_assignment_id for update;
 if a.id is null or a.status is distinct from 'published' or a.work_type is distinct from 'performance_task' or coalesce(a.collaboration_mode,'') not in ('pair','group') or a.grouping_creator is distinct from 'students' or u is null or not mathside_private.is_student(u) or not mathside_private.student_in_section(a.section_id,u) then raise exception 'Team task unavailable.'; end if;
 select t.* into g from public.mathside_performance_groups t join public.mathside_performance_group_members gm on gm.group_id=t.id where gm.assignment_id=a.id and t.assignment_id=a.id and gm.student_id=u for update of t;
 if g.id is null then
  choices:=public.mathside_get_available_groupmates(a.id);
  if coalesce(cardinality(p_member_ids),0)<1 or cardinality(p_member_ids)>=(choices->>'max_members')::int or cardinality(p_member_ids)<>(select count(distinct x) from unnest(p_member_ids) x) or mathside_private.has_saved_work(a.id,u) or exists(select 1 from public.mathside_submissions where assignment_id=a.id and student_id=u) then raise exception 'Check your team selection.'; end if;
  foreach m in array p_member_ids loop
   if not exists(select 1 from jsonb_array_elements(choices->'students') x where x->>'id'=m::text) then raise exception 'A classmate is no longer available.'; end if;
  end loop;
  select count(*)+1 into n from public.mathside_performance_groups where assignment_id=a.id;
  insert into public.mathside_performance_groups(assignment_id,section_id,name,leader_id,created_by,shared_grade) values(a.id,a.section_id,(case when a.collaboration_mode='pair' then 'Pair ' else 'Group ' end)||n,u,'students',true) returning * into g;
  insert into public.mathside_performance_group_members(group_id,assignment_id,student_id,role) values(g.id,a.id,u,'leader');
  foreach m in array p_member_ids loop insert into public.mathside_performance_group_members(group_id,assignment_id,student_id,role) values(g.id,a.id,m,'member'); end loop;
 else
  if g.created_by is distinct from 'students' or (g.leader_id is not null and g.leader_id<>u) or coalesce(cardinality(p_member_ids),0)>0 then raise exception 'Your team is already assigned. Reopen the task.'; end if;
  if g.leader_id is null then
   if a.collaboration_mode<>'group' or exists(select 1 from public.mathside_performance_group_members gm where gm.group_id=g.id and (mathside_private.has_saved_work(a.id,gm.student_id) or not mathside_private.student_in_section(a.section_id,gm.student_id))) then raise exception 'Team unavailable.'; end if;
   update public.mathside_performance_group_members set role='leader' where group_id=g.id and student_id=u;
  end if;
  update public.mathside_performance_groups set leader_id=u,shared_grade=true where id=g.id;
 end if;
 -- Existing record calculations use 5 for zero deduction.
 insert into public.mathside_performance_participation_ratings(assignment_id,group_id,leader_id,member_id,rating)
 select a.id,g.id,u,gm.student_id,5 from public.mathside_performance_group_members gm where gm.group_id=g.id and gm.student_id<>u
 on conflict(assignment_id,member_id) do update set rating=5,leader_id=excluded.leader_id,group_id=excluded.group_id;
 return public.mathside_submit_work(a.id,jsonb_build_array(jsonb_build_object('written_output',p_written_output)),p_proof_paths);
end $fn$;
revoke all on function public.mathside_submit_self_team(uuid,uuid[],jsonb,text) from public,anon;
grant execute on function public.mathside_submit_self_team(uuid,uuid[],jsonb,text) to authenticated;