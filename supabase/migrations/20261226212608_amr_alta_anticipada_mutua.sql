CREATE OR REPLACE FUNCTION amr_private.validar_tratamiento_mutua()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE n_activos integer; n_realizados integer;
BEGIN
 IF NOT amr_private.has_role(NEW.clinica_id,ARRAY['admin','fisio']) THEN RAISE EXCEPTION 'Sin permiso para gestionar el expediente' USING ERRCODE='42501'; END IF;
 NEW.expediente=btrim(NEW.expediente);
 IF TG_OP='INSERT' THEN
   IF NEW.estado IS DISTINCT FROM 'activo' OR NEW.fecha_alta IS NOT NULL OR NOT EXISTS(SELECT 1 FROM public.pacientes p WHERE p.id=NEW.paciente_id AND p.clinica_id=NEW.clinica_id AND p.tipo_paciente='fraternidad') THEN
     RAISE EXCEPTION 'Selecciona un paciente Fraternidad y un expediente activo' USING ERRCODE='23514';
   END IF;
   RETURN NEW;
 END IF;
 IF ROW(NEW.id,NEW.clinica_id,NEW.paciente_id,NEW.created_at) IS DISTINCT FROM ROW(OLD.id,OLD.clinica_id,OLD.paciente_id,OLD.created_at) THEN RAISE EXCEPTION 'Identidad de expediente inmutable' USING ERRCODE='23514'; END IF;
 IF OLD.estado='alta' THEN RAISE EXCEPTION 'El expediente está cerrado' USING ERRCODE='23514'; END IF;
 SELECT count(*) FILTER(WHERE estado IS DISTINCT FROM 'Cancelada'),count(*) FILTER(WHERE estado='Realizada' AND fecha <= (now() AT TIME ZONE 'Europe/Madrid')::date)
 INTO n_activos,n_realizados FROM public.citas WHERE tratamiento_mutua_id=OLD.id;
 IF NEW.sesiones_autorizadas<n_activos THEN RAISE EXCEPTION 'Hay más sesiones programadas que las autorizadas' USING ERRCODE='23514'; END IF;
 IF NEW.estado='alta' THEN
   IF n_activos<>n_realizados THEN RAISE EXCEPTION 'Confirma o cancela todas las sesiones antes del alta' USING ERRCODE='23514'; END IF;
   NEW.fecha_alta=(now() AT TIME ZONE 'Europe/Madrid')::date;
 ELSE NEW.fecha_alta=NULL;
 END IF;
 RETURN NEW;
END $function$
;
-- One atomic operation; receives the precise set the professional confirmed.
CREATE OR REPLACE FUNCTION public.amr_alta_mutua_anticipada(
 p_clinica_id bigint, p_tratamiento_id bigint, p_paciente_id bigint,
 p_realizadas bigint[], p_cancelar bigint[]
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path TO ''
AS $function$
DECLARE t public.tratamientos_mutua%ROWTYPE; realizadas bigint[]; pendientes bigint[]; n integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'is_anonymous','false')='true'
   OR NOT coalesce(amr_private.has_role(p_clinica_id, ARRAY['admin','fisio']),false)
 THEN RAISE EXCEPTION 'Sin permiso para dar el alta' USING ERRCODE='42501'; END IF;
 IF p_realizadas IS NULL OR p_cancelar IS NULL OR cardinality(p_realizadas)+cardinality(p_cancelar)>100
 THEN RAISE EXCEPTION 'Revisa las sesiones antes del alta' USING ERRCODE='23514'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('amr-agenda:'||p_clinica_id::text,0));
 SELECT * INTO t FROM public.tratamientos_mutua
 WHERE id=p_tratamiento_id AND clinica_id=p_clinica_id AND paciente_id=p_paciente_id AND estado='activo' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Expediente activo no disponible. Actualiza la ficha' USING ERRCODE='23514'; END IF;
 IF EXISTS (SELECT 1 FROM public.citas c WHERE c.tratamiento_mutua_id=t.id AND c.clinica_id=t.clinica_id
   AND (c.paciente_id IS DISTINCT FROM t.paciente_id OR c.estado IS NULL OR c.estado NOT IN ('Confirmada','Pendiente','Realizada','Cancelada')
      OR (c.estado='Realizada' AND (c.fecha IS NULL OR c.fecha>(now() AT TIME ZONE 'Europe/Madrid')::date))
      OR (c.estado IN ('Confirmada','Pendiente') AND (c.estado_pago IS NOT NULL OR EXISTS(
         SELECT 1 FROM public.firmas_sesiones f WHERE f.clinica_id=t.clinica_id AND f.cita_id=c.id)))))
 THEN RAISE EXCEPTION 'Hay sesiones con datos, firmas o cobros por revisar. Confirma la asistencia antes del alta' USING ERRCODE='23514'; END IF;
 SELECT coalesce(array_agg(c.id ORDER BY c.id) FILTER(WHERE c.estado='Realizada'),ARRAY[]::bigint[]),
        coalesce(array_agg(c.id ORDER BY c.id) FILTER(WHERE c.estado IN ('Confirmada','Pendiente')),ARRAY[]::bigint[])
 INTO realizadas,pendientes FROM public.citas c
 WHERE c.tratamiento_mutua_id=t.id AND c.clinica_id=t.clinica_id AND c.paciente_id=t.paciente_id;
 IF realizadas IS DISTINCT FROM p_realizadas OR pendientes IS DISTINCT FROM p_cancelar
 THEN RAISE EXCEPTION 'Las sesiones han cambiado. Revisa y confirma el alta de nuevo' USING ERRCODE='23514'; END IF;
 UPDATE public.citas SET estado='Cancelada'
 WHERE clinica_id=t.clinica_id AND paciente_id=t.paciente_id AND tratamiento_mutua_id=t.id
 AND id=ANY(pendientes) AND estado IN ('Confirmada','Pendiente');
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>cardinality(pendientes) THEN RAISE EXCEPTION 'No se confirmaron todas las cancelaciones' USING ERRCODE='23514'; END IF;
 UPDATE public.tratamientos_mutua SET estado='alta'
 WHERE id=t.id AND clinica_id=t.clinica_id AND paciente_id=t.paciente_id AND estado='activo'
 RETURNING * INTO t;
 IF NOT FOUND THEN RAISE EXCEPTION 'No se confirmó el alta' USING ERRCODE='23514'; END IF;
 RETURN jsonb_build_object('id',t.id,'clinica_id',t.clinica_id,'paciente_id',t.paciente_id,
 'estado',t.estado,'fecha_alta',t.fecha_alta,'realizadas',cardinality(realizadas),'canceladas',n);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.amr_alta_mutua_anticipada(bigint,bigint,bigint,bigint[],bigint[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.amr_alta_mutua_anticipada(bigint,bigint,bigint,bigint[],bigint[]) TO authenticated;
