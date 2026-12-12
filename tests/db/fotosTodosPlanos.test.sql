DO $$ BEGIN
  ASSERT public.permission_module('photos.view') = 'core', 'fotos deveria ser núcleo';
  ASSERT public.permission_module('sessions.view') = 'clinical', 'sessões deveria ser clínico';
  ASSERT public.permission_module('evolution.view') = 'clinical', 'evolução deveria ser clínico';
  RAISE NOTICE 'PASS fotos em todos os planos';
END $$;
