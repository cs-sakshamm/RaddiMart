-- Role activation policy: only Formal Recyclers need administrator approval
-- -------------------------------------------------------------------------
-- Before this migration every role_requests row stayed 'pending' until an
-- administrator called approve_role_request(), so collectors and aggregators
-- could not use their dashboards until someone reviewed them. Product rule now:
--
--   consumer      -> created active by handle_new_user() (no request, no review)
--   collector     -> activated immediately when the role is requested
--   aggregator    -> activated immediately when the role is requested
--   recycler      -> stays pending until an administrator approves it
--
-- The decision is enforced in the database, not in the browser:
--   * public.request_role() is the only path that can activate a role. It is
--     SECURITY DEFINER, takes the applicant from auth.uid(), and can only write
--     the single role that was requested (collector or aggregator). It can never
--     write 'recycler', never write is_admin, and never approve a recycler.
--   * role_requests keeps its RLS policies. A new BEFORE INSERT guard forces any
--     client-written row to status 'pending' with no reviewer fields, so an
--     ordinary user cannot insert a pre-approved request.
--   * The profiles role guard is unchanged for users; it only lets the
--     activation function through via a transaction-local flag.
--
-- RLS is not disabled anywhere and no table becomes publicly writable.

-- ============================================================
-- 1. LET THE CONTROLLED FUNCTION SET active_role
-- ============================================================
-- Same guard as migration 004, plus one explicit bypass: the transaction-local
-- flag `raddimart.role_activation`, which only request_role() sets, and only for
-- the duration of its own statements. A browser session cannot set it.

CREATE OR REPLACE FUNCTION public.handle_profiles_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Server-side contexts (SQL as the database owner, service_role, tests) and
  -- administrators may change roles and the admin flag.
  IF auth.uid() IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  -- Only the role-activation function sets this flag, and only inside its own
  -- transaction.
  IF COALESCE(current_setting('raddimart.role_activation', true), '') = 'on' THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Profile identity cannot be changed';
  END IF;

  IF NEW.active_role IS DISTINCT FROM OLD.active_role THEN
    RAISE EXCEPTION 'Users cannot change their own active role';
  END IF;

  IF NEW.is_admin IS DISTINCT FROM OLD.is_admin THEN
    RAISE EXCEPTION 'Users cannot change the administrator flag';
  END IF;

  RETURN NEW;
END;
$$;

-- ============================================================
-- 2. CLIENTS CANNOT WRITE AN APPROVED REQUEST
-- ============================================================
-- Direct inserts stay allowed (and stay covered by the existing RLS policy
-- "Users can create own role request"), but the row is normalised to a genuine
-- pending request owned by the caller. Approval columns can only be written by
-- request_role() or by an administrator using approve_role_request().

CREATE OR REPLACE FUNCTION public.enforce_role_request_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Activation function and server-side contexts manage the row themselves.
  IF COALESCE(current_setting('raddimart.role_activation', true), '') = 'on'
     OR auth.uid() IS NULL
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  NEW.user_id := auth.uid();
  NEW.status := 'pending';
  NEW.reviewed_by := NULL;
  NEW.reviewed_at := NULL;
  NEW.review_note := NULL;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS role_requests_insert_guard ON public.role_requests;
CREATE TRIGGER role_requests_insert_guard
  BEFORE INSERT ON public.role_requests
  FOR EACH ROW EXECUTE FUNCTION public.enforce_role_request_insert();

-- ============================================================
-- 3. THE ACTIVATION PATH
-- ============================================================
-- Returns the resulting request status and the account's role after the call:
--   ('approved', 'collector'|'aggregator') for immediate activation
--   ('pending',  'consumer'|...)           for a recycler awaiting review

CREATE OR REPLACE FUNCTION public.request_role(
  p_requested_role TEXT,
  p_applicant_name TEXT DEFAULT NULL,
  p_organization_name TEXT DEFAULT NULL,
  p_phone TEXT DEFAULT NULL,
  p_city_or_operating_area TEXT DEFAULT NULL,
  p_description TEXT DEFAULT NULL
)
RETURNS TABLE (request_status TEXT, active_role TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_target_role TEXT;
  v_current_role TEXT;
  v_status TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  IF p_requested_role NOT IN ('local_collector', 'aggregator', 'recycler') THEN
    RAISE EXCEPTION 'Invalid requested role: %', p_requested_role;
  END IF;

  -- Only these three roles exist; 'recycler' is the only one that is reviewed.
  v_target_role := CASE p_requested_role
    WHEN 'local_collector' THEN 'collector'
    ELSE p_requested_role
  END;

  SELECT p.active_role INTO v_current_role FROM public.profiles p WHERE p.id = v_uid;

  IF v_current_role IS NULL THEN
    RAISE EXCEPTION 'Profile not found for the signed-in user';
  END IF;

  IF v_current_role = v_target_role THEN
    RAISE EXCEPTION 'This role is already active on your account';
  END IF;

  -- One pending request per role is enforced by
  -- idx_role_requests_one_pending_per_user_role; report it instead of failing
  -- with a raw constraint error.
  IF v_target_role = 'recycler' AND EXISTS (
    SELECT 1 FROM public.role_requests r
    WHERE r.user_id = v_uid AND r.requested_role = 'recycler' AND r.status = 'pending'
  ) THEN
    RAISE EXCEPTION 'A recycler request is already waiting for review';
  END IF;

  -- Flag the transaction so the guards above allow the controlled writes.
  PERFORM set_config('raddimart.role_activation', 'on', true);

  IF v_target_role = 'recycler' THEN
    INSERT INTO public.role_requests (
      user_id, requested_role, applicant_name, organization_name, phone,
      city_or_operating_area, description, status
    ) VALUES (
      v_uid, 'recycler', p_applicant_name, p_organization_name, p_phone,
      p_city_or_operating_area, p_description, 'pending'
    );

    v_status := 'pending';
  ELSE
    INSERT INTO public.role_requests (
      user_id, requested_role, applicant_name, organization_name, phone,
      city_or_operating_area, description, status, reviewed_at, review_note
    ) VALUES (
      v_uid, p_requested_role, p_applicant_name, p_organization_name, p_phone,
      p_city_or_operating_area, p_description, 'approved', NOW(),
      'Activated automatically: this role does not require administrator review.'
    );

    -- The requested role and nothing else. is_admin is never touched.
    UPDATE public.profiles
    SET active_role = v_target_role, updated_at = NOW()
    WHERE id = v_uid;

    v_status := 'approved';
  END IF;

  PERFORM set_config('raddimart.role_activation', 'off', true);

  RETURN QUERY SELECT v_status, v_target_role;
END;
$$;

REVOKE ALL ON FUNCTION public.request_role(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.request_role(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.request_role(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;

COMMENT ON FUNCTION public.request_role(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) IS
  'Requests a role. Collector and aggregator roles are activated immediately; recycler stays pending for administrator review. Caller is taken from auth.uid() and can only write the requested role.';

-- ============================================================
-- 4. EXISTING PENDING COLLECTOR / AGGREGATOR REQUESTS
-- ============================================================
-- Accounts that were waiting only because of the old "review every request"
-- policy are activated here. Recycler requests are never touched, rejected rows
-- are never reopened, and a profile that has already moved to another role is
-- left alone (the request is simply closed as approved).
--
-- There is no suspended/banned column in this schema, so nothing else can be
-- overwritten by this backfill.

DO $$
DECLARE
  r RECORD;
  v_target TEXT;
BEGIN
  FOR r IN
    SELECT * FROM public.role_requests
    WHERE status = 'pending'
      AND requested_role IN ('local_collector', 'aggregator')
    FOR UPDATE
  LOOP
    v_target := CASE r.requested_role WHEN 'local_collector' THEN 'collector' ELSE 'aggregator' END;

    UPDATE public.role_requests
    SET status = 'approved',
        reviewed_at = NOW(),
        review_note = 'Activated automatically: collector and aggregator roles no longer need administrator review.'
    WHERE id = r.id;

    UPDATE public.profiles p
    SET active_role = v_target, updated_at = NOW()
    WHERE p.id = r.user_id AND p.active_role = 'consumer';
  END LOOP;
END;
$$;

-- ============================================================
-- 5. DOCUMENTATION
-- ============================================================

COMMENT ON TABLE public.role_requests IS
  'Stakeholder access request workflow. Collector and aggregator requests are auto-approved and applied by request_role(); recycler requests stay pending until an administrator approves them.';

COMMENT ON FUNCTION public.approve_role_request(UUID, TEXT, TEXT) IS
  'Administrator approval/rejection for role requests (used for recycler registration). Verifies administrator permission, prevents self-approval, and applies the role when approved.';
