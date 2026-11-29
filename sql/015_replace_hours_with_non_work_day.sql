-- StandEL Time v0.45: atomic conversion of entered hours to "Not working".
-- Requires migration 014. Existing time entries are soft-deleted, not destroyed.
-- Execute once in Supabase SQL Editor after taking a production backup.
CREATE OR REPLACE FUNCTION public.replace_hours_with_non_work_day(
  p_org uuid, p_work_date date
) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_count integer := 0;
BEGIN
  IF v_user IS NULL OR p_org IS NULL OR p_work_date IS NULL THEN
    RAISE EXCEPTION 'Authentication, organization and date are required';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.org_members m
     WHERE m.org_id=p_org AND m.user_id=v_user
       AND m.status='active' AND m.role IN ('employee','foreman','admin')
  ) THEN
    RAISE EXCEPTION 'Active organization membership required';
  END IF;
  -- Serialize conversion attempts for this user and day.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_org::text || ':' || v_user::text || ':' || p_work_date::text, 0)
  );
  IF EXISTS (
    SELECT 1 FROM public.payroll_months pm
     WHERE pm.org_id=p_org AND pm.user_id=v_user
       AND pm.month_start=pg_catalog.date_trunc('month',p_work_date)::date
       AND pm.status='approved'
  ) THEN
    RAISE EXCEPTION 'Month approved; entries cannot be changed';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.employee_non_work_days n
     WHERE n.org_id=p_org AND n.user_id=v_user AND n.work_date=p_work_date
  ) THEN
    RAISE EXCEPTION 'Day is already marked as not working';
  END IF;
  UPDATE public.time_entries
     SET deleted_at=pg_catalog.now()
   WHERE org_id=p_org AND user_id=v_user AND work_date=p_work_date
     AND deleted_at IS NULL;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  INSERT INTO public.employee_non_work_days(org_id,user_id,work_date)
    VALUES(p_org,v_user,p_work_date);
  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.replace_hours_with_non_work_day(uuid,date)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_hours_with_non_work_day(uuid,date)
  TO authenticated;
