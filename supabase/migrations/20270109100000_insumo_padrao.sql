-- Insumo padrão: marcado, entra sozinho em todo tratamento novo da clínica (ex.: máscara facial).
ALTER TABLE public.cost_items ADD COLUMN IF NOT EXISTS auto_include boolean NOT NULL DEFAULT false;
ALTER TABLE public.cost_items ADD COLUMN IF NOT EXISTS auto_quantity numeric NOT NULL DEFAULT 1 CHECK (auto_quantity > 0);

CREATE OR REPLACE FUNCTION private.treatments_add_default_cost_items()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.treatment_cost_items (treatment_id, cost_item_id, quantity)
  SELECT NEW.id, ci.id, ci.auto_quantity
  FROM public.cost_items ci
  WHERE ci.clinic_id = NEW.clinic_id AND ci.auto_include AND coalesce(ci.status, 'active') = 'active'
    AND NOT EXISTS (SELECT 1 FROM public.treatment_cost_items x WHERE x.treatment_id = NEW.id AND x.cost_item_id = ci.id);
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS treatments_add_default_cost_items ON public.treatments;
CREATE TRIGGER treatments_add_default_cost_items AFTER INSERT ON public.treatments
  FOR EACH ROW EXECUTE FUNCTION private.treatments_add_default_cost_items();

-- A máscara facial já cadastrada vira insumo padrão.
UPDATE public.cost_items SET auto_include = true, auto_quantity = 1
WHERE name = 'Máscara Facial da Dra.';
