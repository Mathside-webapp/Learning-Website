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
        OR (a.work_type='performance_task' AND a.collaboration_mode='pair' AND a.grouping_creator='students'
          AND NOT EXISTS (SELECT 1 FROM public.mathside_performance_group_members m
            WHERE m.assignment_id=a.id AND m.student_id=p_user_id)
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
