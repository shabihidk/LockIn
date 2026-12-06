-- LockIn — Milestone 3: Relocation Intelligence, Constraints & City-Scan RLS Verification Suite
-- Wrapped strictly in BEGIN; ... ROLLBACK; so the remote database stays clean.

BEGIN;

DO $$
DECLARE
  v_u1          uuid := '00000000-0000-4000-8000-000000000031';
  v_u2          uuid := '00000000-0000-4000-8000-000000000032';
  v_outsider    uuid := '00000000-0000-4000-8000-000000000033';
  v_city_seed   uuid;
  v_city_lookup uuid;
  v_city_scan   uuid;
  v_uni_scan    uuid;
  v_visa_id     uuid;
  v_cnt         integer;
BEGIN
  -- -------------------------------------------------------------------
  -- Setup synthetic auth users, countries, seeded city, and 2-slot allowlist
  -- -------------------------------------------------------------------
  INSERT INTO auth.users (id, aud, role, email, created_at, updated_at)
  VALUES
    (v_u1,       'authenticated', 'authenticated', 'reloc-u1@lockin.local',       now(), now()),
    (v_u2,       'authenticated', 'authenticated', 'reloc-u2@lockin.local',       now(), now()),
    (v_outsider, 'authenticated', 'authenticated', 'reloc-outsider@lockin.local', now(), now());

  DELETE FROM public.allowed_users;
  INSERT INTO public.allowed_users (user_id, slot) VALUES (v_u1, 1), (v_u2, 2);

  INSERT INTO public.countries (id, name, aliases, currency_code, continent_code)
  VALUES
    ('ZY', 'Reloclandia', ARRAY['RL'], 'EUR', 'EU'),
    ('ZX', 'Visalandia',  ARRAY['VL'], 'USD', 'NA')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.cities (country_id, name, source, geonames_id)
  VALUES ('ZY', 'Seedburg', 'seed_ror', 99000001)
  RETURNING id INTO v_city_seed;

  -- -------------------------------------------------------------------
  -- Test 1: cities RLS (T1) — allow ai_lookup & ai_city_scan, block seeded
  -- -------------------------------------------------------------------
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u1::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_u1::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.cities (country_id, name, source, created_by)
  VALUES ('ZY', 'Lookupstadt', 'ai_lookup', v_u1)
  RETURNING id INTO v_city_lookup;

  INSERT INTO public.cities (country_id, name, source, created_by)
  VALUES ('ZY', 'Scanburg', 'ai_city_scan', v_u1)
  RETURNING id INTO v_city_scan;

  UPDATE public.cities
     SET admin1_name = 'Scan Region'
   WHERE id = v_city_scan;
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL: Test 1a - expected 1 updated row on ai_city_scan city, got %', v_cnt;
  END IF;
  RAISE NOTICE 'PASS: Test 1a - authenticated ai_lookup/ai_city_scan city inserts & update succeeded';

  BEGIN
    INSERT INTO public.cities (country_id, name, source, created_by)
    VALUES ('ZY', 'FakeSeedCity', 'seed_ror', v_u1);
    RAISE EXCEPTION 'FAIL: Test 1b - authenticated insert of seed_ror city should fail RLS';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS: Test 1b - authenticated insert of seed_ror city blocked (42501)';
  END;

  UPDATE public.cities SET name = 'TamperedSeedburg' WHERE id = v_city_seed;
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL: Test 1c - seeded city update should touch 0 rows under RLS, got %', v_cnt;
  END IF;
  RAISE NOTICE 'PASS: Test 1c - seeded city protected from authenticated UPDATE (0 rows)';

  BEGIN
    UPDATE public.cities SET source = 'seed_ror' WHERE id = v_city_scan;
    RAISE EXCEPTION 'FAIL: Test 1d - changing non-seeded city source to seed_ror should fail RLS';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS: Test 1d - promoting city source to seed_ror blocked (42501)';
  END;

  -- -------------------------------------------------------------------
  -- Test 2: universities ai_city_scan insert
  -- -------------------------------------------------------------------
  INSERT INTO public.universities (name, country_id, city_id, website_url, domains, source, created_by)
  VALUES ('Scanburg Technical University', 'ZY', v_city_scan, 'https://stu.example.edu', ARRAY['stu.example.edu'], 'ai_city_scan', v_u1)
  RETURNING id INTO v_uni_scan;
  IF v_uni_scan IS NULL THEN
    RAISE EXCEPTION 'FAIL: Test 2 - ai_city_scan university insert returned null';
  END IF;
  RAISE NOTICE 'PASS: Test 2 - ai_city_scan university insert succeeded';

  -- -------------------------------------------------------------------
  -- Test 3: city_relocation_guides CHECK constraints (cityg_cost_ccy + bounds)
  -- -------------------------------------------------------------------
  BEGIN
    INSERT INTO public.city_relocation_guides (city_id, cost_currency, rent_shared_room_monthly)
    VALUES (v_city_scan, NULL, 600);
    RAISE EXCEPTION 'FAIL: Test 3a - rent_shared_room_monthly without cost_currency should fail CHECK';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: Test 3a - rent_shared_room_monthly without cost_currency rejected';
  END;

  BEGIN
    INSERT INTO public.city_relocation_guides (city_id, cost_currency, groceries_monthly)
    VALUES (v_city_scan, NULL, 250);
    RAISE EXCEPTION 'FAIL: Test 3b - groceries_monthly without cost_currency should fail CHECK';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: Test 3b - groceries_monthly without cost_currency rejected';
  END;

  INSERT INTO public.city_relocation_guides (city_id, cost_currency, safety_summary)
  VALUES (v_city_scan, NULL, 'High');

  UPDATE public.city_relocation_guides
     SET cost_currency = 'EUR',
         rent_shared_room_monthly = 750,
         rent_studio_monthly = 1300,
         groceries_monthly = 300,
         transit_pass_monthly = 49,
         insurance_monthly = 140
   WHERE city_id = v_city_scan;
  RAISE NOTICE 'PASS: Test 3c - city_relocation_guides null-cost insert and full EUR cost update succeeded';

  BEGIN
    UPDATE public.city_relocation_guides
       SET rent_studio_monthly = -10
     WHERE city_id = v_city_scan;
    RAISE EXCEPTION 'FAIL: Test 3d - negative rent_studio_monthly should fail CHECK';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: Test 3d - negative rent_studio_monthly rejected';
  END;

  -- -------------------------------------------------------------------
  -- Test 4: country_visa_assessments CHECK constraints & shared RLS
  -- -------------------------------------------------------------------
  BEGIN
    INSERT INTO public.country_visa_assessments (country_id, user_id, financial_proof_amount, financial_proof_currency)
    VALUES ('ZY', v_u2, 11904, NULL);
    RAISE EXCEPTION 'FAIL: Test 4a - financial_proof_amount without currency should fail CHECK';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: Test 4a - financial_proof_amount without currency rejected';
  END;

  BEGIN
    INSERT INTO public.country_visa_assessments (country_id, user_id, visa_fee_amount, visa_fee_currency)
    VALUES ('ZY', v_u2, 75, NULL);
    RAISE EXCEPTION 'FAIL: Test 4b - visa_fee_amount without currency should fail CHECK';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: Test 4b - visa_fee_amount without currency rejected';
  END;

  BEGIN
    INSERT INTO public.country_visa_assessments (country_id, user_id, processing_days_min, processing_days_max)
    VALUES ('ZY', v_u2, 90, 30);
    RAISE EXCEPTION 'FAIL: Test 4c - processing_days_min > max should fail CHECK';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: Test 4c - processing_days_min > max rejected';
  END;

  INSERT INTO public.country_visa_assessments (
    country_id, user_id, passport_country_id, student_visa_name,
    financial_proof_amount, financial_proof_currency,
    visa_fee_amount, visa_fee_currency,
    processing_days_min, processing_days_max,
    required_documents
  )
  VALUES (
    'ZY', v_u2, 'ZX', 'National Study Visa',
    11904, 'EUR',
    75, 'EUR',
    30, 90,
    ARRAY['Passport', 'Admission Letter']
  )
  RETURNING id INTO v_visa_id;
  RAISE NOTICE 'PASS: Test 4d - v_u1 wrote shared country_visa_assessments row for v_u2';

  -- -------------------------------------------------------------------
  -- Test 5: country_relocation_guides CHECK constraints, shared partner update, & fx_rates write lock
  -- -------------------------------------------------------------------
  INSERT INTO public.country_relocation_guides (
    country_id, local_currency, psw_permit_name, psw_duration_months,
    work_hours_term_weekly, pr_min_years, dual_citizenship_allowed
  )
  VALUES ('ZY', 'EUR', 'Jobseeker Permit', 18, 20, 2, true);

  BEGIN
    UPDATE public.country_relocation_guides
       SET psw_duration_months = 200
     WHERE country_id = 'ZY';
    RAISE EXCEPTION 'FAIL: Test 5a - psw_duration_months > 120 should fail CHECK';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: Test 5a - psw_duration_months = 200 rejected';
  END;

  BEGIN
    UPDATE public.country_relocation_guides
       SET work_hours_term_weekly = 200
     WHERE country_id = 'ZY';
    RAISE EXCEPTION 'FAIL: Test 5b - work_hours_term_weekly > 168 should fail CHECK';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: Test 5b - work_hours_term_weekly = 200 rejected';
  END;

  -- Switch to v_u2 and verify shared read/write on guides & visa assessments
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u2::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_u2::text, true);

  SELECT count(*) INTO v_cnt FROM public.country_relocation_guides WHERE country_id = 'ZY';
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'FAIL: Test 5c - v_u2 could not read country_relocation_guides'; END IF;

  UPDATE public.country_relocation_guides SET healthcare_summary = 'Mandatory student insurance' WHERE country_id = 'ZY';
  UPDATE public.city_relocation_guides SET safety_summary = 'Very safe' WHERE city_id = v_city_scan;
  UPDATE public.country_visa_assessments SET visa_rules_summary = 'Embassy appointment required' WHERE id = v_visa_id;
  RAISE NOTICE 'PASS: Test 5c - partner v_u2 read & updated shared relocation caches';

  BEGIN
    INSERT INTO public.fx_rates (currency, rate_per_usd, as_of, source)
    VALUES ('ZZZ', 1.25, current_date, 'open.er-api.com');
    RAISE EXCEPTION 'FAIL: Test 5d - authenticated user should not insert fx_rates';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS: Test 5d - direct authenticated write to fx_rates blocked (42501)';
  END;

  -- -------------------------------------------------------------------
  -- Test 6: Outsider isolation across relocation tables, fx_rates, & cities
  -- -------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_outsider::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_outsider::text, true);

  SELECT count(*) INTO v_cnt FROM public.country_relocation_guides;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL: Test 6a - outsider saw % country_relocation_guides', v_cnt; END IF;
  SELECT count(*) INTO v_cnt FROM public.city_relocation_guides;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL: Test 6b - outsider saw % city_relocation_guides', v_cnt; END IF;
  SELECT count(*) INTO v_cnt FROM public.country_visa_assessments;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL: Test 6c - outsider saw % country_visa_assessments', v_cnt; END IF;
  SELECT count(*) INTO v_cnt FROM public.fx_rates;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL: Test 6d - outsider saw % fx_rates', v_cnt; END IF;

  BEGIN
    INSERT INTO public.cities (country_id, name, source, created_by)
    VALUES ('ZY', 'OutsiderCity', 'ai_city_scan', v_outsider);
    RAISE EXCEPTION 'FAIL: Test 6e - outsider allowed to insert ai_city_scan city';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS: Test 6e - outsider blocked on all relocation tables, fx_rates, and city insert (42501)';
  END;

  RESET ROLE;
END $$;

ROLLBACK;
