-- Editar agendamento (tratamento, tipo, duração, observação) com histórico, e registro de autor.
-- Spec: docs/ux/spec-editar-agendamento.md

-- 1) Autor e origem de cada agendamento novo.
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS created_via text
  CHECK (created_via IS NULL OR created_via IN ('equipe', 'paciente', 'integracao'));

CREATE OR REPLACE FUNCTION private.appointments_set_author()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_role text := coalesce(auth.jwt() ->> 'role', auth.role(), '');
BEGIN
  IF NEW.created_by IS NULL AND auth.uid() IS NOT NULL THEN
    NEW.created_by := auth.uid();
  END IF;
  IF NEW.created_via IS NULL THEN
    NEW.created_via := CASE
      WHEN auth.uid() IS NOT NULL THEN 'equipe'
      WHEN v_role = 'service_role' THEN 'integracao'
      WHEN v_role = 'anon' THEN 'paciente'
      ELSE NULL
    END;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS appointments_set_author ON public.appointments;
CREATE TRIGGER appointments_set_author BEFORE INSERT ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION private.appointments_set_author();

-- 2) Histórico de edições (só a função grava; a equipe da clínica lê).
CREATE TABLE IF NOT EXISTS public.appointment_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  changes jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS appointment_changes_appt_idx ON public.appointment_changes (appointment_id, changed_at DESC);
ALTER TABLE public.appointment_changes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Staff reads appointment changes" ON public.appointment_changes;
CREATE POLICY "Staff reads appointment changes" ON public.appointment_changes FOR SELECT TO authenticated
  USING (public.is_clinic_staff(auth.uid(), clinic_id));
REVOKE INSERT, UPDATE, DELETE ON public.appointment_changes FROM anon, authenticated;

-- 3) Editar. Data/hora, profissional e status têm fluxos próprios e não mudam aqui.
CREATE OR REPLACE FUNCTION public.update_appointment_details(
  p_appointment_id uuid,
  p_treatment_id uuid,
  p_appointment_type text,
  p_duration_minutes integer,
  p_notes text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_a public.appointments%ROWTYPE;
  v_full boolean;
  v_own_professional boolean;
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_end timestamptz;
  v_clash record;
  v_changes jsonb := '{}'::jsonb;
  v_cur_dur integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Faça login.' USING ERRCODE = '42501'; END IF;

  SELECT * INTO v_a FROM public.appointments WHERE id = p_appointment_id FOR UPDATE;
  IF NOT FOUND OR NOT public.is_clinic_staff(v_uid, v_a.clinic_id) THEN
    RAISE EXCEPTION 'Agendamento não encontrado.' USING ERRCODE = '42501';
  END IF;

  -- Duração real = fim − início (a coluna duration_minutes pode estar desatualizada em agendamentos antigos).
  v_cur_dur := round(extract(epoch FROM (v_a.end_time - v_a.start_time)) / 60)::integer;

  v_full := public.has_clinic_role(v_uid, v_a.clinic_id, 'admin') OR public.has_clinic_role(v_uid, v_a.clinic_id, 'receptionist');
  v_own_professional := public.has_clinic_role(v_uid, v_a.clinic_id, 'professional')
    AND EXISTS (SELECT 1 FROM public.professionals p WHERE p.id = v_a.professional_id AND p.user_id = v_uid);
  IF NOT v_full AND NOT v_own_professional THEN
    RAISE EXCEPTION 'Você não tem permissão para editar este agendamento.' USING ERRCODE = '42501';
  END IF;

  IF v_a.status::text IN ('completed', 'cancelled', 'no_show', 'rescheduled') THEN
    RAISE EXCEPTION 'Este agendamento já foi encerrado e não pode ser editado.' USING ERRCODE = '22023';
  END IF;
  IF length(coalesce(v_notes, '')) > 2000 THEN
    RAISE EXCEPTION 'A observação pode ter até 2.000 caracteres.' USING ERRCODE = '22023';
  END IF;

  -- Profissional: só a observação.
  IF NOT v_full AND (
       p_treatment_id IS DISTINCT FROM v_a.treatment_id
    OR p_appointment_type IS DISTINCT FROM v_a.appointment_type
    OR p_duration_minutes IS DISTINCT FROM v_cur_dur) THEN
    RAISE EXCEPTION 'Profissional pode alterar só a observação.' USING ERRCODE = '42501';
  END IF;

  IF p_appointment_type NOT IN ('evaluation', 'session', 'single_session') THEN
    RAISE EXCEPTION 'Tipo de agendamento inválido.' USING ERRCODE = '22023';
  END IF;
  IF p_duration_minutes IS NULL OR p_duration_minutes < 5 OR p_duration_minutes > 480 OR p_duration_minutes % 5 <> 0 THEN
    RAISE EXCEPTION 'Duração deve ser de 5 a 480 minutos, de 5 em 5.' USING ERRCODE = '22023';
  END IF;
  IF p_treatment_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.treatments t WHERE t.id = p_treatment_id AND t.clinic_id = v_a.clinic_id
      AND (t.is_active OR t.id = v_a.treatment_id)) THEN
    RAISE EXCEPTION 'Tratamento não encontrado.' USING ERRCODE = '22023';
  END IF;

  v_end := v_a.start_time + make_interval(mins => p_duration_minutes);
  IF v_a.professional_id IS NOT NULL AND p_duration_minutes IS DISTINCT FROM v_cur_dur THEN
    SELECT o.start_time, o.end_time INTO v_clash FROM public.appointments o
    WHERE o.professional_id = v_a.professional_id AND o.id <> v_a.id
      AND o.status::text NOT IN ('cancelled', 'rescheduled', 'no_show')
      AND o.start_time < v_end AND o.end_time > v_a.start_time
    ORDER BY o.start_time LIMIT 1;
    IF FOUND THEN
      RAISE EXCEPTION 'A nova duração choca com outro agendamento desta profissional (% – %).',
        to_char(v_clash.start_time AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI'),
        to_char(v_clash.end_time AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI') USING ERRCODE = '23P01';
    END IF;
  END IF;

  IF p_treatment_id IS DISTINCT FROM v_a.treatment_id THEN
    v_changes := v_changes || jsonb_build_object('treatment', jsonb_build_array(
      (SELECT t.name FROM public.treatments t WHERE t.id = v_a.treatment_id),
      (SELECT t.name FROM public.treatments t WHERE t.id = p_treatment_id)));
  END IF;
  IF p_appointment_type IS DISTINCT FROM v_a.appointment_type THEN
    v_changes := v_changes || jsonb_build_object('type', jsonb_build_array(v_a.appointment_type, p_appointment_type));
  END IF;
  IF p_duration_minutes IS DISTINCT FROM v_cur_dur THEN
    v_changes := v_changes || jsonb_build_object('duration', jsonb_build_array(v_cur_dur, p_duration_minutes));
  END IF;
  IF v_notes IS DISTINCT FROM nullif(btrim(coalesce(v_a.notes, '')), '') THEN
    v_changes := v_changes || jsonb_build_object('notes', jsonb_build_array(v_a.notes, v_notes));
  END IF;

  IF v_changes = '{}'::jsonb THEN
    RETURN jsonb_build_object('changed', false);
  END IF;

  UPDATE public.appointments SET
    treatment_id = p_treatment_id,
    appointment_type = p_appointment_type,
    duration_minutes = p_duration_minutes,
    end_time = v_end,
    notes = v_notes
  WHERE id = v_a.id;

  INSERT INTO public.appointment_changes (clinic_id, appointment_id, changed_by, changes)
  VALUES (v_a.clinic_id, v_a.id, v_uid, v_changes);

  RETURN jsonb_build_object('changed', true, 'changes', v_changes);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.update_appointment_details(uuid, uuid, text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_appointment_details(uuid, uuid, text, integer, text) TO authenticated;

-- 4) Autor + histórico com nomes, para o modal.
CREATE OR REPLACE FUNCTION public.appointment_audit(p_appointment_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_a public.appointments%ROWTYPE;
BEGIN
  SELECT * INTO v_a FROM public.appointments WHERE id = p_appointment_id;
  IF NOT FOUND OR auth.uid() IS NULL OR NOT public.is_clinic_staff(auth.uid(), v_a.clinic_id) THEN
    RAISE EXCEPTION 'Agendamento não encontrado.' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'created_at', v_a.created_at,
    'created_via', v_a.created_via,
    'created_by_name', private.staff_display_name(v_a.created_by, v_a.clinic_id),
    'changes', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'at', c.changed_at,
        'by', private.staff_display_name(c.changed_by, c.clinic_id),
        'changes', c.changes) ORDER BY c.changed_at DESC)
      FROM public.appointment_changes c WHERE c.appointment_id = v_a.id), '[]'::jsonb)
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.appointment_audit(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.appointment_audit(uuid) TO authenticated;

-- Nome para mostrar: profissional da clínica, ou nome/e-mail da conta.
CREATE OR REPLACE FUNCTION private.staff_display_name(p_user_id uuid, p_clinic_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE WHEN p_user_id IS NULL THEN NULL ELSE coalesce(
    (SELECT p.full_name FROM public.professionals p WHERE p.user_id = p_user_id AND p.clinic_id = p_clinic_id LIMIT 1),
    (SELECT nullif(u.raw_user_meta_data ->> 'full_name', '') FROM auth.users u WHERE u.id = p_user_id),
    (SELECT u.email FROM auth.users u WHERE u.id = p_user_id),
    'Usuário removido') END
$$;
REVOKE EXECUTE ON FUNCTION private.staff_display_name(uuid, uuid) FROM PUBLIC, anon, authenticated;
