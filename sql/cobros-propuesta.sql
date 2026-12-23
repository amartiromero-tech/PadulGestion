-- Proposed migration; review existing RLS and test before production.
BEGIN;
ALTER TABLE public.citas ADD COLUMN IF NOT EXISTS estado_pago text, ADD COLUMN IF NOT EXISTS metodo_pago text, ADD COLUMN IF NOT EXISTS fecha_pago date;
ALTER TABLE public.citas ADD CONSTRAINT citas_pago_coherente CHECK ((estado_pago IS NULL AND metodo_pago IS NULL AND fecha_pago IS NULL) OR (estado IS NOT DISTINCT FROM 'Realizada' AND estado_pago IS NOT NULL AND ((estado_pago = 'pendiente' AND metodo_pago IS NULL AND fecha_pago IS NULL) OR (estado_pago = 'pagado' AND metodo_pago IS NOT NULL AND metodo_pago IN ('efectivo','tarjeta','bizum','transferencia','mutua') AND fecha_pago IS NOT NULL))));
COMMIT;
