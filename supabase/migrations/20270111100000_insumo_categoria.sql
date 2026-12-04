-- Insumo por categoria de tratamento: vazio = serve para todas.
ALTER TABLE public.cost_items ADD COLUMN IF NOT EXISTS category_ids uuid[] NOT NULL DEFAULT '{}';

-- Insumo padrão só entra no tratamento novo se servir para a categoria dele.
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
    AND (cardinality(ci.category_ids) = 0 OR NEW.category_id = ANY (ci.category_ids))
    AND NOT EXISTS (SELECT 1 FROM public.treatment_cost_items x WHERE x.treatment_id = NEW.id AND x.cost_item_id = ci.id);
  RETURN NEW;
END;
$$;

-- Itens de injetáveis cadastrados agora ficam na categoria "Injetáveis" da clínica.
UPDATE public.cost_items ci SET category_ids = ARRAY[tc.id]
FROM public.treatment_categories tc
WHERE tc.clinic_id = ci.clinic_id AND tc.name = 'Injetáveis'
  AND ci.name IN ('Seringa de insulina', 'Cânula 25G', 'Ácido hialurônico 1 ml (R$ 179)', 'Ácido hialurônico 1 ml (R$ 289)')
  AND cardinality(ci.category_ids) = 0;

-- Marca do produto (ex.: toxina botulínica marca A x marca B, cada uma com seu preço).
ALTER TABLE public.cost_items ADD COLUMN IF NOT EXISTS brand text CHECK (brand IS NULL OR length(brand) <= 80);
