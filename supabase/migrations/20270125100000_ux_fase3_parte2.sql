-- UX Fase 3, parte 2 (docs/ux/spec-ux-fase3.md §2, §4 e §8).

-- §2 Tempo real: Agenda e CRM atualizam sozinhos. O canal só entrega linhas que a RLS deixa ver.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.appointments;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.leads;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END;
$$;

-- §4 Primeiros passos, calculados a partir dos dados reais.
-- Clínica de uma pessoa só: todos os passos, sem papel. Com equipe: cada passo diz o papel;
-- o admin vê todos, os demais só os do próprio papel.
CREATE OR REPLACE FUNCTION public.onboarding_steps()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_clinic uuid; v_roles text[]; v_team boolean; v_steps jsonb;
BEGIN
  SELECT sc.clinic_id, sc.roles INTO v_clinic, v_roles FROM private.staff_context() sc;
  IF v_clinic IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT count(DISTINCT ur.user_id) > 1 INTO v_team
    FROM public.user_roles ur
   WHERE ur.clinic_id = v_clinic AND ur.is_active
     AND ur.role IN ('admin', 'receptionist', 'professional', 'sales');

  WITH s(ord, key, role, done) AS (
    VALUES
      (1, 'tratamentos', 'admin', EXISTS (SELECT 1 FROM public.treatments t
            WHERE t.clinic_id = v_clinic AND t.is_active AND coalesce(t.price, t.default_price, 0) > 0)),
      (2, 'cuidados', 'admin', EXISTS (SELECT 1 FROM public.treatments t
            WHERE t.clinic_id = v_clinic AND t.is_active AND nullif(btrim(t.aftercare_text), '') IS NOT NULL)),
      (3, 'whatsapp', 'admin', EXISTS (SELECT 1 FROM public.whatsapp_channels w
            WHERE w.clinic_id = v_clinic AND w.status = 'connected')),
      (4, 'automacoes', 'admin', EXISTS (SELECT 1 FROM public.clinic_automations a
            WHERE a.clinic_id = v_clinic AND a.reminder_enabled)),
      (5, 'pesquisa', 'admin', EXISTS (SELECT 1 FROM public.clinics c
            WHERE c.id = v_clinic AND c.survey_enabled)),
      (6, 'agendamento', 'receptionist', EXISTS (SELECT 1 FROM public.appointments ap
            WHERE ap.clinic_id = v_clinic)),
      (7, 'proposta', 'sales', EXISTS (SELECT 1 FROM public.proposals p
            WHERE p.clinic_id = v_clinic))
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'key', s.key,
           'done', s.done,
           'role', CASE WHEN v_team THEN s.role END
         ) ORDER BY s.ord), '[]'::jsonb)
    INTO v_steps
    FROM s
   WHERE NOT v_team OR 'admin' = ANY (v_roles) OR s.role = ANY (v_roles);

  RETURN jsonb_build_object('solo', NOT v_team, 'steps', v_steps);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.onboarding_steps() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.onboarding_steps() TO authenticated;
