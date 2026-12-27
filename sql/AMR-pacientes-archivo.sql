-- v25: el archivo conserva toda la documentación. El borrado definitivo solo
-- admite fichas vacías, con autorización de administrador y protección en BD.
BEGIN;
ALTER TABLE public.pacientes ADD COLUMN IF NOT EXISTS archivado_at timestamptz;
CREATE OR REPLACE FUNCTION amr_private.proteger_archivo_paciente() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.archivado_at IS NOT NULL THEN RAISE EXCEPTION 'No se puede crear un paciente archivado' USING ERRCODE='42501'; END IF;
   RETURN NEW;
 END IF;
 IF TG_OP='UPDATE' THEN
   IF NEW.archivado_at IS NOT DISTINCT FROM OLD.archivado_at THEN RETURN NEW; END IF;
   IF auth.uid() IS NULL OR NOT amr_private.has_role(OLD.clinica_id,ARRAY['admin']::text[]) THEN RAISE EXCEPTION 'Solo administración puede archivar o recuperar pacientes' USING ERRCODE='42501'; END IF;
   IF NEW.archivado_at IS NOT NULL THEN
     IF EXISTS(SELECT 1 FROM public.citas WHERE paciente_id=OLD.id AND estado IN ('Confirmada','Pendiente') AND fecha >= (now() AT TIME ZONE 'Europe/Madrid')::date)
        OR EXISTS(SELECT 1 FROM public.tratamientos_mutua WHERE paciente_id=OLD.id AND estado='activo') THEN
       RAISE EXCEPTION 'Hay citas vigentes o un expediente activo. Resuélvelos antes de archivar.' USING ERRCODE='23514';
     END IF;
     NEW.archivado_at=now();
   END IF;
   RETURN NEW;
 END IF;
 IF auth.uid() IS NULL OR NOT amr_private.has_role(OLD.clinica_id,ARRAY['admin']::text[]) THEN RAISE EXCEPTION 'Solo administración puede eliminar pacientes' USING ERRCODE='42501'; END IF;
 IF nullif(btrim(coalesce(OLD.notas,'')),'') IS NOT NULL
    OR EXISTS(SELECT 1 FROM public.citas WHERE paciente_id=OLD.id)
    OR EXISTS(SELECT 1 FROM public.facturas WHERE paciente_id=OLD.id)
    OR EXISTS(SELECT 1 FROM public.consentimientos WHERE paciente_id=OLD.id)
    OR EXISTS(SELECT 1 FROM public.firmas_sesiones WHERE paciente_id=OLD.id)
    OR EXISTS(SELECT 1 FROM public.historias_clinicas WHERE paciente_id=OLD.id)
    OR EXISTS(SELECT 1 FROM public.whatsapp_permisos WHERE paciente_id=OLD.id)
    OR EXISTS(SELECT 1 FROM public.whatsapp_recordatorios WHERE paciente_id=OLD.id)
    OR EXISTS(SELECT 1 FROM public.tratamientos_mutua WHERE paciente_id=OLD.id)
    OR EXISTS(SELECT 1 FROM public.anamnesis_paciente WHERE paciente_id=OLD.id) THEN
   RAISE EXCEPTION 'La ficha tiene información asociada. Solo se puede archivar.' USING ERRCODE='23514';
 END IF;
 RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION amr_private.proteger_archivo_paciente() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS amr_proteger_archivo_paciente ON public.pacientes;
CREATE TRIGGER amr_proteger_archivo_paciente BEFORE INSERT OR UPDATE OR DELETE ON public.pacientes FOR EACH ROW EXECUTE FUNCTION amr_private.proteger_archivo_paciente();
-- DELETE solo en la misma clínica para administradores activos. El trigger
-- impide borrar las fichas con datos, también ante una petición directa a REST.
CREATE POLICY amr_paciente_borrar_vacio ON public.pacientes AS PERMISSIVE FOR DELETE TO authenticated
USING (auth.uid() IS NOT NULL AND amr_private.has_role(clinica_id,ARRAY['admin']::text[]));
GRANT DELETE ON TABLE public.pacientes TO authenticated;
-- Las relaciones antiguas CASCADE se convierten en RESTRICT, como segunda
-- barrera incluso frente a carreras o futuras modificaciones de aplicación.
DO $$ DECLARE fk record; BEGIN
 FOR fk IN SELECT conname,conrelid::regclass AS tabla,pg_get_constraintdef(oid) AS definicion FROM pg_constraint WHERE contype='f' AND confrelid='public.pacientes'::regclass AND confdeltype='c' LOOP
  EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I, ADD CONSTRAINT %I %s',fk.tabla,fk.conname,fk.conname,replace(fk.definicion,'ON DELETE CASCADE','ON DELETE RESTRICT'));
 END LOOP;
END $$;
-- No asignar nuevas citas/expedientes a archivados. FOR SHARE serializa con el
-- cambio de estado del paciente y con su eliminación.
CREATE OR REPLACE FUNCTION amr_private.proteger_paciente_archivado_destino() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE archivado timestamptz;
BEGIN
 IF TG_OP='UPDATE' AND NEW.paciente_id IS NOT DISTINCT FROM OLD.paciente_id THEN
   IF TG_TABLE_NAME='citas' THEN
     IF NEW.fecha IS NOT DISTINCT FROM OLD.fecha AND NEW.estado IS NOT DISTINCT FROM OLD.estado THEN RETURN NEW; END IF;
     IF NEW.estado NOT IN ('Confirmada','Pendiente') OR NEW.fecha < (now() AT TIME ZONE 'Europe/Madrid')::date THEN RETURN NEW; END IF;
   ELSE
     IF NEW.estado IS NOT DISTINCT FROM OLD.estado OR NEW.estado<>'activo' THEN RETURN NEW; END IF;
   END IF;
 END IF;
 SELECT p.archivado_at INTO archivado FROM public.pacientes p WHERE p.id=NEW.paciente_id AND p.clinica_id=NEW.clinica_id FOR SHARE;
 IF archivado IS NOT NULL THEN RAISE EXCEPTION 'Recupera primero el paciente archivado' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION amr_private.proteger_paciente_archivado_destino() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER amr_cita_paciente_archivado BEFORE INSERT OR UPDATE OF paciente_id,fecha,estado ON public.citas FOR EACH ROW EXECUTE FUNCTION amr_private.proteger_paciente_archivado_destino();
CREATE TRIGGER amr_mutua_paciente_archivado BEFORE INSERT OR UPDATE OF paciente_id,estado ON public.tratamientos_mutua FOR EACH ROW EXECUTE FUNCTION amr_private.proteger_paciente_archivado_destino();
-- La recepción mantiene exclusivamente su proyección administrativa añadiendo
-- el indicador de archivo, sin ampliar acceso a notas o datos clínicos.
CREATE OR REPLACE FUNCTION amr_private.reception_pacientes(p_clinica_id bigint, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r public.pacientes%ROWTYPE; result jsonb; BEGIN
IF NOT amr_private.has_role(p_clinica_id,ARRAY['admin','recepcion']) THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
IF p_accion='listar' THEN
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',src.id,'nombre',src.nombre,'telefono',src.telefono,'nif',src.nif,'direccion',src.direccion,'created_at',src.created_at,'clinica_id',src.clinica_id,'archivado_at',src.archivado_at) ORDER BY src.id),'[]'::jsonb) INTO result FROM public.pacientes src WHERE src.clinica_id=p_clinica_id;
 RETURN result; END IF;
IF p_datos IS NULL OR jsonb_typeof(p_datos)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['id','nombre','telefono','nif','direccion'])) THEN RAISE EXCEPTION 'Campos no permitidos' USING ERRCODE='42501'; END IF;
IF p_accion='crear' THEN
 INSERT INTO public.pacientes(clinica_id,nombre,telefono,nif,direccion) VALUES(p_clinica_id,p_datos->>'nombre',p_datos->>'telefono',p_datos->>'nif',p_datos->>'direccion') RETURNING * INTO r;
ELSIF p_accion='modificar' THEN
 UPDATE public.pacientes SET nombre=p_datos->>'nombre',telefono=p_datos->>'telefono',nif=p_datos->>'nif',direccion=p_datos->>'direccion' WHERE id=(p_datos->>'id')::bigint AND clinica_id=p_clinica_id RETURNING * INTO r;
 IF NOT FOUND THEN RAISE EXCEPTION 'Registro no disponible' USING ERRCODE='42501'; END IF;
ELSE RAISE EXCEPTION 'Operacion no permitida' USING ERRCODE='42501'; END IF;
RETURN jsonb_build_object('id',r.id,'nombre',r.nombre,'telefono',r.telefono,'nif',r.nif,'direccion',r.direccion,'created_at',r.created_at,'clinica_id',r.clinica_id,'archivado_at',r.archivado_at);
END $$;
COMMIT;
