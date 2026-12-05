-- LockIn — RLS, Allowlist, Trigger & Invariant Verification Suite
-- Wrapped in BEGIN; ... ROLLBACK; so the remote database stays completely clean.

BEGIN;

DO $$
DECLARE
  v_u1         uuid := '00000000-0000-4000-8000-000000000001';
  v_u2         uuid := '00000000-0000-4000-8000-000000000002';
  v_outsider   uuid := '00000000-0000-4000-8000-000000000003';
  v_city_de    uuid;
  v_uni_cityless uuid;
  v_uni_a      uuid;
  v_uni_b      uuid;
  v_prog_b     uuid;
  v_sl_id      uuid;
  v_plan_id    uuid;
  v_app_id     uuid;
  v_cnt        integer;
  v_ver1       integer;
  v_ver2       integer;
  v_ver3       integer;
  v_deleted    uuid;
  v_err_state  text;
BEGIN
  -- -------------------------------------------------------------------
  -- Setup synthetic users, geography, and 2-slot allowlist inside tx
  -- -------------------------------------------------------------------
  INSERT INTO auth.users (id, aud, role, email, created_at, updated_at)
  VALUES
    (v_u1,       'authenticated', 'authenticated', 'test-shabih@lockin.local',   now(), now()),
    (v_u2,       'authenticated', 'authenticated', 'test-shifa@lockin.local',    now(), now()),
    (v_outsider, 'authenticated', 'authenticated', 'test-outsider@lockin.local', now(), now());

  DELETE FROM public.allowed_users;
  INSERT INTO public.allowed_users (user_id, slot) VALUES (v_u1, 1), (v_u2, 2);

  INSERT INTO public.countries (id, name, aliases, currency_code, continent_code)
  VALUES
    ('ZZ', 'Testlandia', ARRAY['TL'], 'USD', 'EU'),
    ('ZX', 'Otherlandia', ARRAY['OL'], 'EUR', 'EU')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.cities (country_id, name, source, created_by)
  VALUES ('ZZ', 'Testburg', 'manual', v_u1)
  RETURNING id INTO v_city_de;

  -- -------------------------------------------------------------------
  -- Test 1: 2-slot allowlist cap
  -- -------------------------------------------------------------------
  BEGIN
    INSERT INTO public.allowed_users (user_id, slot) VALUES (v_outsider, 3);
    RAISE EXCEPTION 'FAIL: Test 1a - slot 3 should have been rejected';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: Test 1a - slot 3 rejected by CHECK constraint';
  END;

  BEGIN
    INSERT INTO public.allowed_users (user_id, slot) VALUES (v_outsider, 1);
    RAISE EXCEPTION 'FAIL: Test 1b - duplicate slot 1 should have been rejected';
  EXCEPTION WHEN unique_violation THEN
    RAISE NOTICE 'PASS: Test 1b - duplicate slot 1 rejected by UNIQUE constraint';
  END;

  -- -------------------------------------------------------------------
  -- Test 2: anon role has zero table & RPC access
  -- -------------------------------------------------------------------
  SET LOCAL ROLE anon;
  BEGIN
    PERFORM count(*) FROM public.universities;
    RAISE EXCEPTION 'FAIL: Test 2a - anon should not select universities';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Test 2a - anon blocked from universities';
  END;

  BEGIN
    PERFORM count(*) FROM public.application_private_notes;
    RAISE EXCEPTION 'FAIL: Test 2b - anon should not select application_private_notes';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Test 2b - anon blocked from application_private_notes';
  END;

  BEGIN
    PERFORM count(*) FROM public.my_active_applications;
    RAISE EXCEPTION 'FAIL: Test 2c - anon should not select my_active_applications';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Test 2c - anon blocked from my_active_applications';
  END;

  BEGIN
    PERFORM * FROM public.ai_quota_status();
    RAISE EXCEPTION 'FAIL: Test 2d - anon should not execute ai_quota_status';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Test 2d - anon blocked from ai_quota_status RPC';
  END;

  RESET ROLE;

  -- -------------------------------------------------------------------
  -- Test 3: Outsider authenticated JWT blocked by RESTRICTIVE allowlist_gate
  -- -------------------------------------------------------------------
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_outsider::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_outsider::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  SELECT count(*) INTO v_cnt FROM public.countries;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL: Test 3a - outsider saw % countries', v_cnt; END IF;
  SELECT count(*) INTO v_cnt FROM public.cities;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL: Test 3b - outsider saw % cities', v_cnt; END IF;

  BEGIN
    PERFORM * FROM public.ai_quota_status();
    RAISE EXCEPTION 'FAIL: Test 3c - outsider should not execute ai_quota_status';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS: Test 3c - outsider rejected by ai_quota_status (42501)';
  END;

  BEGIN
    PERFORM * FROM public.shortlist_university(gen_random_uuid());
    RAISE EXCEPTION 'FAIL: Test 3d - outsider should not execute shortlist_university';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS: Test 3d - outsider rejected by shortlist_university (42501)';
  END;

  BEGIN
    PERFORM public.reserve_ai_call('university_refresh', 'x', 1::smallint);
    RAISE EXCEPTION 'FAIL: Test 3e - outsider should not execute reserve_ai_call';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS: Test 3e - outsider rejected by reserve_ai_call (42501)';
  END;
  RAISE NOTICE 'PASS: Test 3 - outsider saw 0 rows & blocked on all RPCs';

  -- -------------------------------------------------------------------
  -- Test 4: Profiles shared read, owner-only write, profile_version bump
  -- -------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u1::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_u1::text, true);

  INSERT INTO public.user_profiles (user_id, display_name, passport_country_id, gpa, gpa_scale_min, gpa_scale_max)
  VALUES (v_u1, 'Shabih Test', 'ZZ', 3.70, 0.00, 4.00);

  SELECT profile_version INTO v_ver1 FROM public.user_profiles WHERE user_id = v_u1;

  -- Updating display_name only must NOT bump profile_version
  UPDATE public.user_profiles SET display_name = 'Shabih Updated' WHERE user_id = v_u1;
  SELECT profile_version INTO v_ver2 FROM public.user_profiles WHERE user_id = v_u1;
  IF v_ver2 <> v_ver1 THEN
    RAISE EXCEPTION 'FAIL: Test 4a - display_name bumped profile_version (% -> %)', v_ver1, v_ver2;
  END IF;

  -- Updating GPA MUST bump profile_version
  UPDATE public.user_profiles SET gpa = 3.85 WHERE user_id = v_u1;
  SELECT profile_version INTO v_ver3 FROM public.user_profiles WHERE user_id = v_u1;
  IF v_ver3 <> v_ver2 + 1 THEN
    RAISE EXCEPTION 'FAIL: Test 4b - gpa edit did not bump profile_version (% -> %)', v_ver2, v_ver3;
  END IF;

  -- Switch to u2: can read u1 profile, CANNOT update u1 profile
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u2::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_u2::text, true);

  SELECT count(*) INTO v_cnt FROM public.user_profiles WHERE user_id = v_u1;
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'FAIL: Test 4c - u2 could not read u1 profile'; END IF;

  UPDATE public.user_profiles SET display_name = 'Hacked' WHERE user_id = v_u1;
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL: Test 4d - u2 updated u1 profile'; END IF;
  RAISE NOTICE 'PASS: Test 4 - profile shared read, owner write, version bump verified';

  -- -------------------------------------------------------------------
  -- Test 5: Cityless university shortlist raises LI001 (CITY_REQUIRED)
  -- -------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u1::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_u1::text, true);

  INSERT INTO public.universities (name, country_id, city_id, source, created_by)
  VALUES ('Cityless Test University', 'ZZ', NULL, 'manual', v_u1)
  RETURNING id INTO v_uni_cityless;

  BEGIN
    PERFORM * FROM public.shortlist_university(v_uni_cityless);
    RAISE EXCEPTION 'FAIL: Test 5 - cityless shortlist should raise LI001';
  EXCEPTION WHEN SQLSTATE 'LI001' THEN
    RAISE NOTICE 'PASS: Test 5 - cityless university shortlist raised LI001';
  END;

  -- -------------------------------------------------------------------
  -- Test 6: Shortlist auto-attaches City Plan + adder track + 7 checklist items
  -- -------------------------------------------------------------------
  UPDATE public.universities SET city_id = v_city_de WHERE id = v_uni_cityless;
  v_uni_a := v_uni_cityless;

  SELECT s.shortlist_item_id, s.city_plan_id, s.application_id
    INTO v_sl_id, v_plan_id, v_app_id
  FROM public.shortlist_university(v_uni_a, 1::smallint, 'Shared test note') s;

  IF v_sl_id IS NULL OR v_plan_id IS NULL OR v_app_id IS NULL THEN
    RAISE EXCEPTION 'FAIL: Test 6a - shortlist_university returned null IDs';
  END IF;

  SELECT count(*) INTO v_cnt FROM public.user_applications WHERE shortlist_item_id = v_sl_id;
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'FAIL: Test 6b - expected 1 adder track, got %', v_cnt; END IF;

  SELECT count(*) INTO v_cnt FROM public.application_checklists WHERE application_id = v_app_id;
  IF v_cnt <> 7 THEN RAISE EXCEPTION 'FAIL: Test 6c - expected 7 checklist items, got %', v_cnt; END IF;

  SELECT count(*) INTO v_cnt FROM public.user_applications WHERE shortlist_item_id = v_sl_id AND user_id = v_u2;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL: Test 6d - partner should not get auto track'; END IF;
  RAISE NOTICE 'PASS: Test 6 - shortlist_university created City Plan, adder track, and 7 checklist items';

  -- -------------------------------------------------------------------
  -- Test 7: Private notes invisible + partner write isolation
  -- -------------------------------------------------------------------
  INSERT INTO public.application_private_notes (application_id, user_id, body)
  VALUES (v_app_id, v_u1, 'Top secret u1 note');

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u2::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_u2::text, true);

  SELECT count(*) INTO v_cnt FROM public.application_private_notes WHERE application_id = v_app_id;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL: Test 7a - u2 read u1 private note'; END IF;

  UPDATE public.user_applications SET status = 'submitted' WHERE id = v_app_id;
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL: Test 7b - u2 updated u1 application'; END IF;

  UPDATE public.application_checklists SET is_done = true WHERE application_id = v_app_id;
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL: Test 7c - u2 updated u1 checklist'; END IF;

  SELECT count(*) INTO v_cnt FROM public.user_applications WHERE id = v_app_id;
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'FAIL: Test 7d - u2 could not read u1 application track'; END IF;
  RAISE NOTICE 'PASS: Test 7 - private notes hidden & partner writes blocked';

  -- -------------------------------------------------------------------
  -- Test 8: removeShortlistItem blocked when partner has active track
  -- -------------------------------------------------------------------
  DELETE FROM public.shortlist_items WHERE id = v_sl_id RETURNING id INTO v_deleted;
  IF v_deleted IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: Test 8 - u2 deleted shortlist item while u1 had active track';
  END IF;
  RAISE NOTICE 'PASS: Test 8 - shortlist delete silently blocked (0 rows) while partner track active';

  -- -------------------------------------------------------------------
  -- Test 9: Not Applying excluded from my_active_applications & unblocks delete
  -- -------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u1::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_u1::text, true);

  SELECT count(*) INTO v_cnt FROM public.my_active_applications WHERE id = v_app_id;
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'FAIL: Test 9a - active track missing from view'; END IF;

  UPDATE public.user_applications SET status = 'not_applying' WHERE id = v_app_id;

  SELECT count(*) INTO v_cnt FROM public.my_active_applications WHERE id = v_app_id;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL: Test 9b - not_applying track leaked into my_active_applications'; END IF;

  -- Test 10 before deleting shortlist item: LI003 PROGRAM_MISMATCH
  INSERT INTO public.universities (name, country_id, city_id, source, created_by)
  VALUES ('Other Test University', 'ZZ', v_city_de, 'manual', v_u1)
  RETURNING id INTO v_uni_b;

  INSERT INTO public.university_programs (university_id, name, degree_level, is_custom, created_by)
  VALUES (v_uni_b, 'M.Sc. Wrong School', 'master', true, v_u1)
  RETURNING id INTO v_prog_b;

  BEGIN
    UPDATE public.user_applications SET program_id = v_prog_b WHERE id = v_app_id;
    RAISE EXCEPTION 'FAIL: Test 10 - mismatched program_id should raise LI003';
  EXCEPTION WHEN SQLSTATE 'LI003' THEN
    RAISE NOTICE 'PASS: Test 10 - mismatched program_id raised LI003';
  END;

  -- Now switch back to u2 and verify shortlist delete succeeds because u1 is not_applying
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u2::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_u2::text, true);

  DELETE FROM public.shortlist_items WHERE id = v_sl_id RETURNING id INTO v_deleted;
  IF v_deleted IS NULL THEN
    RAISE EXCEPTION 'FAIL: Test 9c - u2 could not delete shortlist item after u1 marked not_applying';
  END IF;
  RAISE NOTICE 'PASS: Test 9 - not_applying invariant & shortlist delete unblocked';

  -- -------------------------------------------------------------------
  -- Test 11: ai_usage_log direct insert blocked by RLS
  -- -------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u1::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_u1::text, true);

  BEGIN
    INSERT INTO public.ai_usage_log (user_id, operation, usage_month, grounded_queries)
    VALUES (v_u1, 'university_refresh', date_trunc('month', now() at time zone 'utc')::date, 1);
    RAISE EXCEPTION 'FAIL: Test 11 - direct insert into ai_usage_log should fail RLS';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS: Test 11 - direct insert into ai_usage_log blocked (42501)';
  END;

  RESET ROLE;
END $$;

ROLLBACK;
