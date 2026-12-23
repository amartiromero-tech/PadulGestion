-- Citas: cobro independiente y protección de sesiones pagadas.
-- Las citas anteriores conservan sus datos; el pago histórico queda sin verificar.
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.citas
  ADD COLUMN IF NOT EXISTS estado_pago text,
  ADD COLUMN IF NOT EXISTS metodo_pago text,
  ADD COLUMN IF NOT EXISTS fecha_pago date;
ALTER TABLE public.citas ADD CONSTRAINT citas_pago_coherente CHECK (
  (estado_pago IS NULL AND metodo_pago IS NULL AND fecha_pago IS NULL)
  OR (estado IS NOT DISTINCT FROM 'Realizada' AND estado_pago IS NOT NULL AND (
    (estado_pago = 'pendiente' AND metodo_pago IS NULL AND fecha_pago IS NULL)
    OR (estado_pago = 'pagado' AND metodo_pago IS NOT NULL
      AND metodo_pago IN ('efectivo','tarjeta','bizum','transferencia','mutua')
      AND fecha_pago IS NOT NULL AND fecha_pago >= fecha AND fecha IS NOT NULL
      AND precio IS NOT NULL AND precio >= 0)
  ))
);

CREATE FUNCTION amr_private.proteger_cobro_cita() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.estado_pago = 'pagado' THEN
      RAISE EXCEPTION 'No se puede borrar una sesión pagada' USING ERRCODE='23514';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.estado_pago = 'pagado' AND ROW(NEW.paciente_id, NEW.fecha, NEW.hora, NEW.precio, NEW.estado, NEW.estado_pago, NEW.metodo_pago, NEW.fecha_pago)
      IS DISTINCT FROM ROW(OLD.paciente_id, OLD.fecha, OLD.hora, OLD.precio, OLD.estado, OLD.estado_pago, OLD.metodo_pago, OLD.fecha_pago) THEN
      RAISE EXCEPTION 'No se puede modificar un cobro registrado desde la agenda' USING ERRCODE='23514';
    END IF;
    IF NEW.estado = 'Realizada' AND OLD.estado IS DISTINCT FROM 'Realizada' AND NEW.estado_pago IS NULL THEN
      NEW.estado_pago := 'pendiente';
    END IF;
    IF NEW.estado = 'Realizada' AND OLD.estado_pago = 'pendiente' AND NEW.estado_pago IS NULL THEN
      NEW.estado_pago := 'pendiente';
    END IF;
  ELSIF NEW.estado = 'Realizada' AND NEW.estado_pago IS NULL THEN
    NEW.estado_pago := 'pendiente';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION amr_private.proteger_cobro_cita() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER amr_proteger_cobro_cita
BEFORE INSERT OR UPDATE OR DELETE ON public.citas
FOR EACH ROW EXECUTE FUNCTION amr_private.proteger_cobro_cita();

-- Test aislado, sin crear ni modificar pacientes o citas reales.
CREATE TEMP TABLE amr_cobros_test (LIKE public.citas INCLUDING CONSTRAINTS) ON COMMIT DROP;
CREATE TRIGGER amr_proteger_cobro_test BEFORE INSERT OR UPDATE OR DELETE ON amr_cobros_test
FOR EACH ROW EXECUTE FUNCTION amr_private.proteger_cobro_cita();
DO $$
BEGIN
  INSERT INTO amr_cobros_test(id, fecha, precio, estado) VALUES (1, DATE '2026-01-01', 19, 'Confirmada');
  UPDATE amr_cobros_test SET estado='Realizada' WHERE id=1;
  IF NOT EXISTS (SELECT 1 FROM amr_cobros_test WHERE id=1 AND estado_pago='pendiente') THEN
    RAISE EXCEPTION 'No se confirmó pendiente';
  END IF;
  BEGIN
    UPDATE amr_cobros_test SET estado_pago='pagado' WHERE id=1;
    RAISE EXCEPTION 'Cobro incompleto admitido';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  UPDATE amr_cobros_test SET estado_pago='pagado', metodo_pago='mutua', fecha_pago=DATE '2026-01-02' WHERE id=1;
  BEGIN
    UPDATE amr_cobros_test SET estado_pago='pendiente', metodo_pago=NULL, fecha_pago=NULL WHERE id=1;
    RAISE EXCEPTION 'Cobro modificado indebidamente';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    DELETE FROM amr_cobros_test WHERE id=1;
    RAISE EXCEPTION 'Cobro eliminado indebidamente';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  IF NOT EXISTS (SELECT 1 FROM amr_cobros_test WHERE id=1 AND estado_pago='pagado') THEN RAISE EXCEPTION 'Cobro no conservado'; END IF;
END $$;
NOTIFY pgrst, 'reload schema';
