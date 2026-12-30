-- Segurança: tipos de arquivo aceitos no upload e funções que o público não precisa chamar.

-- 1) Upload: só PDF e imagens comuns. SVG e HTML ficam de fora (podem carregar código).
UPDATE storage.buckets SET allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp']
WHERE id = 'clinic-logos';
UPDATE storage.buckets SET allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif']
WHERE id = 'patient-photos';
UPDATE storage.buckets SET allowed_mime_types = ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
WHERE id IN ('contracts', 'documents', 'patient-files', 'patient-anamneses');

-- 2) Consentimento do paciente: só usuários logados (o gatilho interno continua funcionando).
REVOKE EXECUTE ON FUNCTION public.patient_consent_granted(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.patient_consent_granted(uuid, text) TO authenticated;

-- 3) Funções de gatilho não são chamadas por ninguém diretamente.
DO $$
DECLARE f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef
      AND p.prorettype IN ('trigger'::regtype, 'event_trigger'::regtype)
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
  END LOOP;
END $$;
