-- StandEL Time v0.42: Independent non-working days (not absence).
-- Review / back up the production database before running.
CREATE TABLE IF NOT EXISTS public.employee_non_work_days (
 org_id uuid NOT NULL,
 user_id uuid NOT NULL,
 work_date date NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(org_id,user_id,work_date),
 FOREIGN KEY(org_id,user_id) REFERENCES public.org_members(org_id,user_id)
);
ALTER TABLE public.employee_non_work_days ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS non_work_read ON public.employee_non_work_days;
CREATE POLICY non_work_read ON public.employee_non_work_days FOR SELECT TO authenticated
 USING(private.can_see_employee(org_id,user_id));
DROP POLICY IF EXISTS non_work_insert ON public.employee_non_work_days;
CREATE POLICY non_work_insert ON public.employee_non_work_days FOR INSERT TO authenticated
 WITH CHECK(auth.uid()=user_id AND private.member_role(org_id) IS NOT NULL);
DROP POLICY IF EXISTS non_work_delete ON public.employee_non_work_days;
CREATE POLICY non_work_delete ON public.employee_non_work_days FOR DELETE TO authenticated
 USING((auth.uid()=user_id AND private.member_role(org_id) IS NOT NULL) OR private.is_admin(org_id));
REVOKE ALL ON public.employee_non_work_days FROM PUBLIC, anon;
GRANT SELECT,INSERT,DELETE ON public.employee_non_work_days TO authenticated;
GRANT SELECT ON public.employee_non_work_days TO service_role;

CREATE OR REPLACE FUNCTION private.guard_non_work_day() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_org uuid; v_user uuid; v_day date;
BEGIN
 v_org:=CASE WHEN TG_OP='DELETE' THEN OLD.org_id ELSE NEW.org_id END;
 v_user:=CASE WHEN TG_OP='DELETE' THEN OLD.user_id ELSE NEW.user_id END;
 v_day:=CASE WHEN TG_OP='DELETE' THEN OLD.work_date ELSE NEW.work_date END;
 IF EXISTS (SELECT 1 FROM public.payroll_months
    WHERE org_id=v_org AND user_id=v_user
      AND month_start=date_trunc('month',v_day)::date AND status='approved') THEN
   RAISE EXCEPTION 'Month approved; non-working day cannot be changed';
 END IF;
 IF TG_OP='INSERT' AND EXISTS (SELECT 1 FROM public.time_entries
    WHERE org_id=v_org AND user_id=v_user AND work_date=v_day AND deleted_at IS NULL) THEN
   RAISE EXCEPTION 'Hours already registered for this day';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS non_work_day_guard ON public.employee_non_work_days;
CREATE TRIGGER non_work_day_guard BEFORE INSERT OR DELETE ON public.employee_non_work_days
 FOR EACH ROW EXECUTE FUNCTION private.guard_non_work_day();

-- Prevent direct API inserts/updates of work hours on a marked non-working day.
CREATE OR REPLACE FUNCTION private.guard_hours_vs_non_work_day() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF NEW.deleted_at IS NULL AND EXISTS (
    SELECT 1 FROM public.employee_non_work_days
    WHERE org_id=NEW.org_id AND user_id=NEW.user_id AND work_date=NEW.work_date
 ) THEN
   RAISE EXCEPTION 'This day is marked as not working. Remove the mark before registering hours';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS hours_non_work_day_guard ON public.time_entries;
CREATE TRIGGER hours_non_work_day_guard
 BEFORE INSERT OR UPDATE ON public.time_entries
 FOR EACH ROW EXECUTE FUNCTION private.guard_hours_vs_non_work_day();
