-- LockIn — Milestone 2: AI Monthly Quota & Concurrency Verification Suite
-- Wrapped strictly in BEGIN; ... ROLLBACK; so the remote database stays clean.

BEGIN;

DO $$
DECLARE
  v_u1       uuid := '00000000-0000-4000-8000-000000000021';
  v_u2       uuid := '00000000-0000-4000-8000-000000000022';
  v_outsider uuid := '00000000-0000-4000-8000-000000000023';
  v_month    date := date_trunc('month', now() at time zone 'utc')::date;
  v_log_id   bigint;
  v_status   record;
  v_i        integer;
BEGIN
  -- -------------------------------------------------------------------
  -- Setup synthetic auth users, clean ledger & allowlist inside tx
  -- -------------------------------------------------------------------
  INSERT INTO auth.users (id, aud, role, email, created_at, updated_at)
  VALUES
    (v_u1,       'authenticated', 'authenticated', 'quota-u1@lockin.local',       now(), now()),
    (v_u2,       'authenticated', 'authenticated', 'quota-u2@lockin.local',       now(), now()),
    (v_outsider, 'authenticated', 'authenticated', 'quota-outsider@lockin.local', now(), now());

  DELETE FROM public.ai_usage_log;
  DELETE FROM public.allowed_users;
  INSERT INTO public.allowed_users (user_id, slot) VALUES (v_u1, 1), (v_u2, 2);

  -- -------------------------------------------------------------------
  -- Test 1: Direct INSERT into ai_usage_log as authenticated user fails RLS
  -- -------------------------------------------------------------------
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u1::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_u1::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  BEGIN
    INSERT INTO public.ai_usage_log (user_id, operation, usage_month, grounded_queries)
    VALUES (v_u1, 'university_refresh', v_month, 1);
    RAISE EXCEPTION 'FAIL: Test 1 - direct insert into ai_usage_log should fail RLS';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS: Test 1 - direct insert into ai_usage_log blocked (42501)';
  END;

  -- -------------------------------------------------------------------
  -- Test 2: reserve_ai_call + ai_quota_status + complete_ai_call lifecycle
  -- -------------------------------------------------------------------
  v_log_id := public.reserve_ai_call('university_refresh', 'uni-1', 5::smallint);
  IF v_log_id IS NULL THEN
    RAISE EXCEPTION 'FAIL: Test 2a - reserve_ai_call returned null';
  END IF;

  SELECT * INTO v_status FROM public.ai_quota_status();
  IF v_status.calls_used <> 1 OR v_status.grounded_queries_used <> 5 THEN
    RAISE EXCEPTION 'FAIL: Test 2b - expected (1, 5), got (%, %)',
      v_status.calls_used, v_status.grounded_queries_used;
  END IF;

  PERFORM public.complete_ai_call(v_log_id, 'success', 3::smallint, 1200, 450, null);

  SELECT * INTO v_status FROM public.ai_quota_status();
  IF v_status.calls_used <> 1 OR v_status.grounded_queries_used <> 3 THEN
    RAISE EXCEPTION 'FAIL: Test 2c - expected (1, 3) after complete, got (%, %)',
      v_status.calls_used, v_status.grounded_queries_used;
  END IF;
  RAISE NOTICE 'PASS: Test 2 - reserve_ai_call -> ai_quota_status -> complete_ai_call verified';

  -- -------------------------------------------------------------------
  -- Test 3: Double complete and cross-user complete both raise LI004
  -- -------------------------------------------------------------------
  BEGIN
    PERFORM public.complete_ai_call(v_log_id, 'success', 1::smallint, 100, 50, null);
    RAISE EXCEPTION 'FAIL: Test 3a - double complete_ai_call should raise LI004';
  EXCEPTION WHEN SQLSTATE 'LI004' THEN
    RAISE NOTICE 'PASS: Test 3a - double complete_ai_call rejected (LI004)';
  END;

  v_log_id := public.reserve_ai_call('university_lookup', 'uni-2', 4::smallint);

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u2::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_u2::text, true);

  BEGIN
    PERFORM public.complete_ai_call(v_log_id, 'failed', 0::smallint, null, null, 'TAMPER');
    RAISE EXCEPTION 'FAIL: Test 3b - cross-user complete_ai_call should raise LI004';
  EXCEPTION WHEN SQLSTATE 'LI004' THEN
    RAISE NOTICE 'PASS: Test 3b - cross-user complete_ai_call rejected (LI004)';
  END;

  -- -------------------------------------------------------------------
  -- Test 4: Grounded queries monthly cap (3,000) raises LI002
  -- -------------------------------------------------------------------
  RESET ROLE;
  DELETE FROM public.ai_usage_log;
  INSERT INTO public.ai_usage_log (user_id, operation, usage_month, grounded_queries, outcome, completed_at)
  SELECT v_u1, 'university_refresh', v_month, 500::smallint, 'success', now()
  FROM generate_series(1, 5); -- 2,500
  INSERT INTO public.ai_usage_log (user_id, operation, usage_month, grounded_queries, outcome, completed_at)
  VALUES (v_u1, 'university_refresh', v_month, 496::smallint, 'success', now()); -- 2,996 total

  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u1::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_u1::text, true);

  BEGIN
    PERFORM public.reserve_ai_call('university_refresh', 'over-cap', 5::smallint);
    RAISE EXCEPTION 'FAIL: Test 4a - exceeding 3000 grounded queries should raise LI002';
  EXCEPTION WHEN SQLSTATE 'LI002' THEN
    RAISE NOTICE 'PASS: Test 4a - exceeding 3000 grounded queries raised LI002';
  END;

  v_log_id := public.reserve_ai_call('university_refresh', 'exact-cap', 4::smallint);
  IF v_log_id IS NULL THEN
    RAISE EXCEPTION 'FAIL: Test 4b - exact 3000 boundary reservation failed';
  END IF;
  RAISE NOTICE 'PASS: Test 4b - exact 3000 grounded query boundary succeeded';

  -- -------------------------------------------------------------------
  -- Test 5: Call count monthly cap (300) raises LI002
  -- -------------------------------------------------------------------
  RESET ROLE;
  DELETE FROM public.ai_usage_log;
  FOR v_i IN 1..300 LOOP
    INSERT INTO public.ai_usage_log (user_id, operation, usage_month, grounded_queries, outcome, completed_at)
    VALUES (v_u1, 'university_lookup', v_month, 0::smallint, 'success', now());
  END LOOP;

  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u1::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_u1::text, true);

  BEGIN
    PERFORM public.reserve_ai_call('university_lookup', 'call-301', 0::smallint);
    RAISE EXCEPTION 'FAIL: Test 5 - 301st call in month should raise LI002';
  EXCEPTION WHEN SQLSTATE 'LI002' THEN
    RAISE NOTICE 'PASS: Test 5 - 301st call in month rejected (LI002)';
  END;

  -- -------------------------------------------------------------------
  -- Test 6: Outsider rejected on all quota RPCs (42501)
  -- -------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_outsider::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_outsider::text, true);

  BEGIN
    PERFORM * FROM public.ai_quota_status();
    RAISE EXCEPTION 'FAIL: Test 6a - outsider allowed on ai_quota_status';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS: Test 6a - outsider blocked on ai_quota_status (42501)';
  END;

  BEGIN
    PERFORM public.reserve_ai_call('university_refresh', 'x', 1::smallint);
    RAISE EXCEPTION 'FAIL: Test 6b - outsider allowed on reserve_ai_call';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS: Test 6b - outsider blocked on reserve_ai_call (42501)';
  END;

  BEGIN
    PERFORM public.complete_ai_call(1, 'failed', 0::smallint, null, null, null);
    RAISE EXCEPTION 'FAIL: Test 6c - outsider allowed on complete_ai_call';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS: Test 6c - outsider blocked on complete_ai_call (42501)';
  END;

  RESET ROLE;
END $$;

ROLLBACK;
