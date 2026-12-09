-- v0.60: worker correction of accidentally marked absence on one day.
-- Execute once in Supabase SQL Editor AFTER existing migrations. Back up first.
BEGIN;
CREATE OR REPLACE FUNCTION public.correct_own_absence_day(p_org uuid, p_absence uuid, p_day date)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE a public.absences%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS (
   SELECT 1 FROM public.org_members m
    WHERE m.org_id=p_org AND m.user_id=auth.uid() AND m.status='active'
 ) THEN RAISE EXCEPTION 'Not authorized'; END IF;
 SELECT * INTO a FROM public.absences
  WHERE id=p_absence AND org_id=p_org AND user_id=auth.uid()
  FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Absence not found'; END IF;
 IF a.kind NOT IN ('sick','personal') OR a.status='rejected' THEN
   RAISE EXCEPTION 'This absence cannot be corrected by the employee';
 END IF;
 IF p_day<a.start_date OR p_day>a.end_date THEN RAISE EXCEPTION 'Date outside absence'; END IF;
 IF EXISTS(SELECT 1 FROM public.payroll_months pm
    WHERE pm.org_id=p_org AND pm.user_id=auth.uid()
      AND pm.month_start=date_trunc('month',p_day)::date AND pm.status='approved') THEN
   RAISE EXCEPTION 'Month approved; ask administrator to reopen it';
 END IF;
 -- A single-day correction must not remove a multi-day absence in full.
 IF a.start_date=a.end_date THEN
   DELETE FROM public.absences WHERE id=a.id;
 ELSIF p_day=a.start_date THEN
   UPDATE public.absences SET start_date=p_day+1 WHERE id=a.id;
 ELSIF p_day=a.end_date THEN
   UPDATE public.absences SET end_date=p_day-1 WHERE id=a.id;
 ELSE
   UPDATE public.absences SET end_date=p_day-1 WHERE id=a.id;
   INSERT INTO public.absences(org_id,user_id,start_date,end_date,kind,status,note,decided_by,decided_at)
   VALUES(a.org_id,a.user_id,p_day+1,a.end_date,a.kind,a.status,a.note,a.decided_by,a.decided_at);
 END IF;
 INSERT INTO public.audit_events(org_id,actor_id,entity,entity_id,action,before_data,after_data)
 VALUES(p_org,auth.uid(),'absence',a.id,'employee_correct_day',to_jsonb(a),jsonb_build_object('corrected_day',p_day,'original_start',a.start_date,'original_end',a.end_date));
END; $$;
REVOKE ALL ON FUNCTION public.correct_own_absence_day(uuid,uuid,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.correct_own_absence_day(uuid,uuid,date) TO authenticated;
COMMIT;
