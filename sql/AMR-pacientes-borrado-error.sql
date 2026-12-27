BEGIN;
CREATE OR REPLACE FUNCTION public.amr_borrar_paciente_error(p_clinica_id bigint, p_paciente_id bigint, p_nombre text, p_archivado_at timestamp with time zone, p_citas jsonb, p_confirmacion text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 p public.pacientes%ROWTYPE;
 actuales jsonb;
 n integer;
 afectados integer;
BEGIN
 IF auth.uid() IS NULL OR NOT amr_private.has_role(p_clinica_id,ARRAY['admin']::text[]) THEN
  RAISE EXCEPTION 'Solo administración puede eliminar fichas' USING ERRCODE='42501';
 END IF;
 IF p_confirmacion IS DISTINCT FROM 'BORRAR' OR p_citas IS NULL OR jsonb_typeof(p_citas) IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'Confirma expresamente el borrado de la ficha y las citas erróneas' USING ERRCODE='23514';
 END IF;
 -- Mismo orden de bloqueo de la agenda. El bloqueo de la ficha también
 -- impide nuevas referencias FK hasta el final de la transacción.
 PERFORM pg_advisory_xact_lock(hashtextextended('amr-agenda:'||p_clinica_id::text,0));
 SELECT * INTO p FROM public.pacientes
 WHERE id=p_paciente_id AND clinica_id=p_clinica_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Ficha no disponible. Actualiza la lista' USING ERRCODE='23514'; END IF;
 IF p.nombre IS DISTINCT FROM p_nombre OR p.archivado_at IS DISTINCT FROM p_archivado_at THEN
  RAISE EXCEPTION 'La ficha ha cambiado. Actualiza antes de eliminar' USING ERRCODE='23514';
 END IF;
 PERFORM 1 FROM public.citas
 WHERE paciente_id=p.id AND clinica_id=p_clinica_id ORDER BY id FOR UPDATE;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id::text,'fecha',c.fecha,'hora',c.hora,'estado',c.estado) ORDER BY c.id),'[]'::jsonb)
 INTO actuales FROM public.citas c WHERE c.paciente_id=p.id AND c.clinica_id=p_clinica_id;
 IF actuales IS DISTINCT FROM p_citas THEN
  RAISE EXCEPTION 'Las citas han cambiado o el listado está incompleto. Actualiza antes de eliminar' USING ERRCODE='23514';
 END IF;
 n:=jsonb_array_length(actuales);
 IF EXISTS(SELECT 1 FROM public.citas c
  WHERE c.paciente_id=p.id AND c.clinica_id=p_clinica_id
  AND (c.estado IS NULL OR c.estado NOT IN ('Confirmada','Pendiente','Cancelada')
     OR c.estado_pago IS NOT NULL OR c.metodo_pago IS NOT NULL OR c.fecha_pago IS NOT NULL
     OR c.tratamiento_mutua_id IS NOT NULL
     OR EXISTS(SELECT 1 FROM public.firmas_sesiones f WHERE f.cita_id=c.id)
     OR EXISTS(SELECT 1 FROM public.whatsapp_recordatorios w WHERE w.cita_id=c.id))) THEN
  RAISE EXCEPTION 'Hay sesiones realizadas, cobros, firmas, recordatorios o citas de un expediente. Archiva la ficha' USING ERRCODE='23514';
 END IF;
 -- El trigger v25 sobre pacientes comprueba todas las demás relaciones,
 -- notas y documentación, incluso si un dato no está en la vista del usuario.
 -- Cualquier excepción revierte ambas eliminaciones, sin borrado parcial.
 DELETE FROM public.citas WHERE paciente_id=p.id AND clinica_id=p_clinica_id;
 GET DIAGNOSTICS afectados=ROW_COUNT;
 IF afectados<>n THEN RAISE EXCEPTION 'No se confirmó el borrado de todas las citas' USING ERRCODE='23514'; END IF;
 DELETE FROM public.pacientes WHERE id=p.id AND clinica_id=p_clinica_id;
 GET DIAGNOSTICS afectados=ROW_COUNT;
 IF afectados<>1 THEN RAISE EXCEPTION 'No se confirmó el borrado de la ficha' USING ERRCODE='23514'; END IF;
 RETURN jsonb_build_object('id',p.id,'citas_eliminadas',n);
END $function$
; REVOKE ALL ON FUNCTION public.amr_borrar_paciente_error(bigint,bigint,text,timestamptz,jsonb,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.amr_borrar_paciente_error(bigint,bigint,text,timestamptz,jsonb,text) TO authenticated;
COMMIT;
