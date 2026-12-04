-- ============================================================
-- ROLE ACTIVATION POLICY VALIDATION
-- ============================================================
-- Run against a local database (supabase db reset, then psql -f this file).
-- Verifies:
--   * collector and aggregator requests activate immediately
--   * recycler requests stay pending and do not change the role
--   * a client cannot insert an already-approved request
--   * a user cannot write active_role or is_admin directly
--   * RLS stays enabled on profiles and role_requests

-- ============================================================
-- FIXTURES
-- ============================================================

DELETE FROM auth.users WHERE id::text LIKE 'bbbbbbbb-%';

INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
VALUES
  ('00000000-0000-0000-0000-000000000000','bbbbbbbb-0000-4000-8000-000000000001','authenticated','authenticated','role-consumer@test.local',crypt('x',gen_salt('bf')),now(),now(),now(),'{}','{"full_name":"Role Consumer"}'),
  ('00000000-0000-0000-0000-000000000000','bbbbbbbb-0000-4000-8000-000000000002','authenticated','authenticated','role-collector@test.local',crypt('x',gen_salt('bf')),now(),now(),now(),'{}','{"full_name":"Role Collector"}'),
  ('00000000-0000-0000-0000-000000000000','bbbbbbbb-0000-4000-8000-000000000003','authenticated','authenticated','role-aggregator@test.local',crypt('x',gen_salt('bf')),now(),now(),now(),'{}','{"full_name":"Role Aggregator"}'),
  ('00000000-0000-0000-0000-000000000000','bbbbbbbb-0000-4000-8000-000000000004','authenticated','authenticated','role-recycler@test.local',crypt('x',gen_salt('bf')),now(),now(),now(),'{}','{"full_name":"Role Recycler"}')
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- 1. SIGNUP CREATES AN ACTIVE CONSUMER, NO REQUEST
-- ============================================================

DO $$
DECLARE v_role TEXT; v_requests INT;
BEGIN
  SELECT active_role INTO v_role FROM profiles WHERE id = 'bbbbbbbb-0000-4000-8000-000000000001';
  SELECT count(*) INTO v_requests FROM role_requests WHERE user_id = 'bbbbbbbb-0000-4000-8000-000000000001';
  IF v_role <> 'consumer' THEN RAISE EXCEPTION 'consumer signup role: %', v_role; END IF;
  IF v_requests <> 0 THEN RAISE EXCEPTION 'consumer signup created a request'; END IF;
END $$;

-- ============================================================
-- 2. COLLECTOR ACTIVATES IMMEDIATELY
-- ============================================================

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
DO $$
DECLARE v_status TEXT; v_role TEXT;
BEGIN
  SELECT request_status INTO v_status FROM request_role('local_collector', 'Role Collector');
  SELECT active_role INTO v_role FROM profiles WHERE id = 'bbbbbbbb-0000-4000-8000-000000000002';
  IF v_status <> 'approved' THEN RAISE EXCEPTION 'collector request status: %', v_status; END IF;
  IF v_role <> 'collector' THEN RAISE EXCEPTION 'collector role after request: %', v_role; END IF;
END $$;
COMMIT;

-- ============================================================
-- 3. AGGREGATOR ACTIVATES IMMEDIATELY
-- ============================================================

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000003","role":"authenticated"}', true);
DO $$
DECLARE v_status TEXT; v_role TEXT;
BEGIN
  SELECT request_status INTO v_status FROM request_role('aggregator');
  SELECT active_role INTO v_role FROM profiles WHERE id = 'bbbbbbbb-0000-4000-8000-000000000003';
  IF v_status <> 'approved' THEN RAISE EXCEPTION 'aggregator request status: %', v_status; END IF;
  IF v_role <> 'aggregator' THEN RAISE EXCEPTION 'aggregator role after request: %', v_role; END IF;
END $$;
COMMIT;

-- ============================================================
-- 4. RECYCLER STAYS PENDING
-- ============================================================

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000004","role":"authenticated"}', true);
DO $$
DECLARE v_status TEXT; v_role TEXT; v_request TEXT;
BEGIN
  SELECT request_status INTO v_status FROM request_role('recycler', 'Role Recycler', 'Facility', '999', 'Pune');
  SELECT active_role INTO v_role FROM profiles WHERE id = 'bbbbbbbb-0000-4000-8000-000000000004';
  SELECT status INTO v_request FROM role_requests WHERE user_id = 'bbbbbbbb-0000-4000-8000-000000000004';
  IF v_status <> 'pending' THEN RAISE EXCEPTION 'recycler request status: %', v_status; END IF;
  IF v_request <> 'pending' THEN RAISE EXCEPTION 'recycler row status: %', v_request; END IF;
  IF v_role <> 'consumer' THEN RAISE EXCEPTION 'recycler gained the role without review: %', v_role; END IF;
END $$;
COMMIT;

-- ============================================================
-- 5. A CLIENT CANNOT INSERT AN APPROVED REQUEST
-- ============================================================

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}', true);
DO $$
DECLARE v_status TEXT; v_role TEXT;
BEGIN
  INSERT INTO role_requests (user_id, requested_role, status, reviewed_at)
  VALUES ('bbbbbbbb-0000-4000-8000-000000000001', 'aggregator', 'approved', now());

  SELECT status INTO v_status FROM role_requests
  WHERE user_id = 'bbbbbbbb-0000-4000-8000-000000000001' AND requested_role = 'aggregator';
  SELECT active_role INTO v_role FROM profiles WHERE id = 'bbbbbbbb-0000-4000-8000-000000000001';

  IF v_status <> 'pending' THEN RAISE EXCEPTION 'client wrote status % directly', v_status; END IF;
  IF v_role <> 'consumer' THEN RAISE EXCEPTION 'client self-activated to %', v_role; END IF;
END $$;
COMMIT;

-- ============================================================
-- 6. A USER CANNOT CHANGE active_role OR is_admin
-- ============================================================

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}', true);
DO $$
BEGIN
  BEGIN
    UPDATE profiles SET active_role = 'recycler' WHERE id = 'bbbbbbbb-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'self role change unexpectedly succeeded';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE '%cannot change their own active role%' THEN RAISE; END IF;
  END;

  BEGIN
    UPDATE profiles SET is_admin = TRUE WHERE id = 'bbbbbbbb-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'self admin grant unexpectedly succeeded';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE '%cannot change the administrator flag%' THEN RAISE; END IF;
  END;
END $$;
COMMIT;

-- ============================================================
-- 7. RLS REMAINS ENABLED
-- ============================================================

DO $$
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE relname = 'profiles') THEN
    RAISE EXCEPTION 'RLS disabled on profiles';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE relname = 'role_requests') THEN
    RAISE EXCEPTION 'RLS disabled on role_requests';
  END IF;
END $$;

-- ============================================================
-- CLEANUP
-- ============================================================

DELETE FROM role_requests WHERE user_id::text LIKE 'bbbbbbbb-%';
DELETE FROM profiles WHERE id::text LIKE 'bbbbbbbb-%';
DELETE FROM auth.users WHERE id::text LIKE 'bbbbbbbb-%';

\echo 'ROLE ACTIVATION POLICY VALIDATION: ALL CHECKS PASSED'
