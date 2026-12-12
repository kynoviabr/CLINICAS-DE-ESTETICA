-- Fotos passa a fazer parte de todos os planos (módulo núcleo).
-- Sessões, Evolução e Avaliações continuam no módulo clínico.
CREATE OR REPLACE FUNCTION public.permission_module(p_permission_key text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE p_permission_key
    WHEN 'crm.view' THEN 'crm'
    WHEN 'sessions.view' THEN 'clinical'
    WHEN 'evolution.view' THEN 'clinical'
    WHEN 'feedback.view' THEN 'clinical'
    WHEN 'goals.view' THEN 'performance'
    WHEN 'reports.view' THEN 'performance'
    ELSE 'core'
  END;
$$;
