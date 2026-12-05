-- LockIn — RLS Verification for public.user_documents & storage.objects ('user-documents')
-- Wrapped in BEGIN; ... ROLLBACK; so remote database stays clean.

BEGIN;

DO $$
DECLARE
  v_u1       uuid := '00000000-0000-4000-8000-000000000011';
  v_u2       uuid := '00000000-0000-4000-8000-000000000012';
  v_outsider uuid := '00000000-0000-4000-8000-000000000013';
  v_priv_id  uuid;
  v_shar_id  uuid;
  v_cnt      integer;
BEGIN
  INSERT INTO auth.users (id, aud, role, email, created_at, updated_at)
  VALUES
    (v_u1,       'authenticated', 'authenticated', 'doc-u1@lockin.local',       now(), now()),
    (v_u2,       'authenticated', 'authenticated', 'doc-u2@lockin.local',       now(), now()),
    (v_outsider, 'authenticated', 'authenticated', 'doc-outsider@lockin.local', now(), now());

  DELETE FROM public.allowed_users;
  INSERT INTO public.allowed_users (user_id, slot) VALUES (v_u1, 1), (v_u2, 2);

  -- As u1: insert 1 private doc (passport) and 1 shared doc (CV)
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u1::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_u1::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.user_documents (user_id, category, title, file_name, file_path, mime_type, file_size_bytes, is_shared_with_partner)
  VALUES (v_u1, 'passport_id', 'Passport Scan', 'passport.pdf', v_u1::text || '/passport.pdf', 'application/pdf', 204800, false)
  RETURNING id INTO v_priv_id;

  INSERT INTO public.user_documents (user_id, category, title, file_name, file_path, mime_type, file_size_bytes, is_shared_with_partner)
  VALUES (v_u1, 'cv_resume', 'Shabih CV 2027', 'cv.pdf', v_u1::text || '/cv.pdf', 'application/pdf', 102400, true)
  RETURNING id INTO v_shar_id;

  -- Switch to u2 (partner): private doc MUST be invisible; shared doc MUST be visible; writes MUST fail
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u2::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_u2::text, true);

  SELECT count(*) INTO v_cnt FROM public.user_documents WHERE id = v_priv_id;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL: partner saw private document (is_shared_with_partner = false)';
  END IF;
  RAISE NOTICE 'PASS: Private document (is_shared_with_partner = false) is invisible to partner';

  SELECT count(*) INTO v_cnt FROM public.user_documents WHERE id = v_shar_id;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL: partner could not see shared document (is_shared_with_partner = true)';
  END IF;
  RAISE NOTICE 'PASS: Shared document (is_shared_with_partner = true) is visible to partner';

  UPDATE public.user_documents SET title = 'Tampered' WHERE id = v_shar_id;
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL: partner updated u1 shared document';
  END IF;

  DELETE FROM public.user_documents WHERE id = v_shar_id;
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL: partner deleted u1 shared document';
  END IF;
  RAISE NOTICE 'PASS: Partner cannot update or delete owner documents';

  -- Switch to outsider: sees 0 rows even for shared doc
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_outsider::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_outsider::text, true);

  SELECT count(*) INTO v_cnt FROM public.user_documents;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL: outsider saw % user_documents rows', v_cnt;
  END IF;
  RAISE NOTICE 'PASS: Outsider blocked by restrictive allowlist_gate on user_documents';

  RESET ROLE;
END $$;

ROLLBACK;
