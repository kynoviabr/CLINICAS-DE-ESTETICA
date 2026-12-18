DO $$ BEGIN
  ASSERT NOT has_function_privilege('anon', 'public.patient_consent_granted(uuid, text)', 'EXECUTE'), 'anon não deveria consultar consentimento';
  ASSERT has_function_privilege('authenticated', 'public.patient_consent_granted(uuid, text)', 'EXECUTE'), 'logado deveria consultar consentimento';
  ASSERT NOT EXISTS (
    SELECT 1 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef
      AND p.prorettype = 'trigger'::regtype AND has_function_privilege('anon', p.oid, 'EXECUTE')
  ), 'função de gatilho não deveria ser executável pelo público';
  ASSERT NOT EXISTS (SELECT 1 FROM storage.buckets WHERE 'image/*' = ANY (allowed_mime_types) OR (id <> 'clinic-logos' AND allowed_mime_types IS NULL AND id IN ('contracts','documents','patient-files','patient-anamneses'))), 'buckets deveriam ter tipos restritos';
  RAISE NOTICE 'PASS segurança de arquivos e funções';
END $$;
