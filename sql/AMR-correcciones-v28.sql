CREATE OR REPLACE FUNCTION amr_private.proteger_cobro_cita()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE cambio boolean;
BEGIN
 IF TG_OP='DELETE' THEN
  IF OLD.estado_pago='pagado' THEN RAISE EXCEPTION 'No se puede borrar una sesión pagada' USING ERRCODE='23514'; END IF;
  RETURN OLD;
 END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.correccion_at IS NOT NULL OR NEW.correccion_motivo IS NOT NULL OR NEW.correccion_por IS NOT NULL THEN RAISE EXCEPTION 'La corrección se registra sobre citas existentes' USING ERRCODE='23514'; END IF;
  IF NEW.estado='Realizada' AND NEW.estado_pago IS NULL THEN NEW.estado_pago='pendiente'; END IF;
  RETURN NEW;
 END IF;
 cambio=ROW(NEW.paciente_id,NEW.fecha,NEW.hora,NEW.precio,NEW.estado,NEW.estado_pago,NEW.metodo_pago,NEW.fecha_pago,NEW.motivo)
  IS DISTINCT FROM ROW(OLD.paciente_id,OLD.fecha,OLD.hora,OLD.precio,OLD.estado,OLD.estado_pago,OLD.metodo_pago,OLD.fecha_pago,OLD.motivo);
 IF OLD.estado_pago='pagado' AND cambio THEN
  IF auth.uid() IS NULL OR NOT amr_private.has_role(OLD.clinica_id,ARRAY['admin']::text[]) THEN RAISE EXCEPTION 'Solo administración puede corregir una sesión cobrada' USING ERRCODE='42501'; END IF;
  IF OLD.tratamiento_mutua_id IS NOT NULL OR (NEW.estado_pago IS NULL OR NEW.estado_pago NOT IN ('pagado','pendiente')) OR ROW(NEW.paciente_id,NEW.estado,NEW.tratamiento_mutua_id) IS DISTINCT FROM ROW(OLD.paciente_id,OLD.estado,OLD.tratamiento_mutua_id) THEN RAISE EXCEPTION 'No se cambia el paciente, la asistencia o un expediente facturado; el cobro solo puede quedar pagado o pendiente' USING ERRCODE='23514'; END IF;
  IF NEW.correccion_at IS NOT DISTINCT FROM OLD.correccion_at OR NEW.correccion_at IS NULL OR length(btrim(coalesce(NEW.correccion_motivo,''))) NOT BETWEEN 3 AND 500 THEN RAISE EXCEPTION 'Indica un motivo de corrección' USING ERRCODE='23514'; END IF;
  IF NEW.fecha IS NULL OR NEW.fecha>(now() AT TIME ZONE 'Europe/Madrid')::date OR (NEW.estado_pago='pagado' AND (NEW.fecha_pago IS NULL OR NEW.fecha_pago>(now() AT TIME ZONE 'Europe/Madrid')::date OR NEW.fecha_pago<NEW.fecha OR NEW.metodo_pago IS NULL OR NEW.metodo_pago NOT IN ('efectivo','bizum','tarjeta','transferencia','mutua'))) OR (NEW.estado_pago='pendiente' AND (NEW.fecha_pago IS NOT NULL OR NEW.metodo_pago IS NOT NULL)) OR NEW.precio IS NULL OR NEW.precio<0 OR NEW.precio='NaN'::numeric THEN RAISE EXCEPTION 'Revisa fecha, precio y fecha de cobro' USING ERRCODE='23514'; END IF;
  IF ROW(NEW.fecha,NEW.hora,NEW.precio) IS DISTINCT FROM ROW(OLD.fecha,OLD.hora,OLD.precio)
     AND EXISTS(SELECT 1 FROM public.firmas_sesiones f WHERE f.cita_id=OLD.id AND f.anulado_at IS NULL) THEN RAISE EXCEPTION 'Hay una firma de sesión vigente. Revisa antes el documento' USING ERRCODE='23514'; END IF;
  IF NEW.precio IS DISTINCT FROM OLD.precio AND EXISTS(SELECT 1 FROM public.facturas f WHERE f.paciente_id=OLD.paciente_id AND f.clinica_id=OLD.clinica_id) THEN RAISE EXCEPTION 'Existe facturación del paciente; revisa la factura antes de corregir el importe' USING ERRCODE='23514'; END IF;
  NEW.correccion_at=now(); NEW.correccion_por=auth.uid(); NEW.correccion_motivo=btrim(NEW.correccion_motivo);
 ELSE
  IF ROW(NEW.correccion_at,NEW.correccion_por,NEW.correccion_motivo) IS DISTINCT FROM ROW(OLD.correccion_at,OLD.correccion_por,OLD.correccion_motivo) THEN RAISE EXCEPTION 'Los datos de auditoría no se modifican directamente' USING ERRCODE='23514'; END IF;
 END IF;
 IF NEW.estado='Realizada' AND OLD.estado IS DISTINCT FROM 'Realizada' AND NEW.estado_pago IS NULL THEN NEW.estado_pago='pendiente'; END IF;
 IF NEW.estado='Realizada' AND OLD.estado_pago='pendiente' AND NEW.estado_pago IS NULL THEN NEW.estado_pago='pendiente'; END IF;
 RETURN NEW;
END $function$
;
CREATE OR REPLACE FUNCTION amr_private.auditar_correccion_cita()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF NEW.correccion_at IS DISTINCT FROM OLD.correccion_at THEN
  IF auth.uid() IS NULL OR NOT amr_private.has_role(OLD.clinica_id,ARRAY['admin']::text[]) THEN RAISE EXCEPTION 'Sin permiso de corrección' USING ERRCODE='42501'; END IF;
  INSERT INTO public.logs_sistema(clinica_id,usuario,accion,tabla,registro_id,detalle,created_at)
  VALUES(OLD.clinica_id,auth.uid(),'corregir cobro','citas',OLD.id::text,
    jsonb_build_object('motivo',NEW.correccion_motivo,'antes',jsonb_build_object('fecha',OLD.fecha,'hora',OLD.hora,'precio',OLD.precio,'estado_pago',OLD.estado_pago,'metodo_pago',OLD.metodo_pago,'fecha_pago',OLD.fecha_pago,'motivo',OLD.motivo),'despues',jsonb_build_object('fecha',NEW.fecha,'hora',NEW.hora,'precio',NEW.precio,'estado_pago',NEW.estado_pago,'metodo_pago',NEW.metodo_pago,'fecha_pago',NEW.fecha_pago,'motivo',NEW.motivo))::text,now());
 END IF;
 RETURN NEW;
END $function$
;

-- v28. Los borrados definitivos requieren autorización de administrador y
-- confirmación explícita de que los registros son errores sin deber de conservación.
-- Las funciones privilegiadas permanecen en el esquema privado; RPCs invoker.
CREATE OR REPLACE FUNCTION amr_private.borrar_legal_error_v28(
 p_clinica_id bigint,p_paciente_id bigint,p_tabla text,p_id bigint,p_motivo text,p_confirmacion text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE n integer; clase text;
BEGIN
 IF auth.uid() IS NULL OR NOT amr_private.has_role(p_clinica_id,ARRAY['admin']::text[]) THEN
  RAISE EXCEPTION 'Solo administración puede eliminar documentos' USING ERRCODE='42501';
 END IF;
 IF p_confirmacion IS DISTINCT FROM 'BORRAR' OR length(btrim(coalesce(p_motivo,''))) NOT BETWEEN 3 AND 500 THEN
  RAISE EXCEPTION 'Confirma el borrado definitivo e indica el motivo' USING ERRCODE='23514';
 END IF;
 IF p_tabla NOT IN ('consentimientos','firmas_sesiones') OR p_tabla IS NULL THEN RAISE EXCEPTION 'Tipo no permitido'; END IF;
 PERFORM 1 FROM public.pacientes WHERE id=p_paciente_id AND clinica_id=p_clinica_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Ficha no disponible' USING ERRCODE='23514'; END IF;
 IF p_tabla='consentimientos' THEN
  DELETE FROM public.consentimientos WHERE id=p_id AND paciente_id=p_paciente_id AND clinica_id=p_clinica_id RETURNING tipo INTO clase;
  GET DIAGNOSTICS n=ROW_COUNT;
  IF n=1 AND clase='whatsapp' THEN
   -- No dejar una autorización activa o un envío programado sin comprobar.
   IF EXISTS(SELECT 1 FROM public.whatsapp_recordatorios WHERE paciente_id=p_paciente_id AND clinica_id=p_clinica_id)
    OR EXISTS(SELECT 1 FROM public.whatsapp_permisos WHERE paciente_id=p_paciente_id AND clinica_id=p_clinica_id AND permitido) THEN
    RAISE EXCEPTION 'Revoca antes el permiso de WhatsApp y revisa sus recordatorios' USING ERRCODE='23514';
   END IF;
  END IF;
 ELSE
  DELETE FROM public.firmas_sesiones WHERE id=p_id AND paciente_id=p_paciente_id AND clinica_id=p_clinica_id;
  GET DIAGNOSTICS n=ROW_COUNT;
 END IF;
 IF n<>1 THEN RAISE EXCEPTION 'El documento ya no está disponible' USING ERRCODE='23514'; END IF;
 INSERT INTO public.logs_sistema(clinica_id,usuario,accion,tabla,registro_id,detalle,created_at)
 VALUES(p_clinica_id,auth.uid(),'borrar documento erróneo',p_tabla,p_id::text,btrim(p_motivo),now());
 RETURN jsonb_build_object('id',p_id,'eliminado',true);
END $$;

CREATE OR REPLACE FUNCTION public.amr_borrar_legal_error_v28(p_clinica_id bigint,p_paciente_id bigint,p_tabla text,p_id bigint,p_motivo text,p_confirmacion text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$
 SELECT amr_private.borrar_legal_error_v28(p_clinica_id,p_paciente_id,p_tabla,p_id,p_motivo,p_confirmacion);
$$;

CREATE OR REPLACE FUNCTION amr_private.borrar_ficha_error_v28(
 p_clinica_id bigint,p_paciente_id bigint,p_nombre text,p_huella text DEFAULT NULL,p_motivo text DEFAULT NULL,p_confirmacion text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE p public.pacientes%ROWTYPE; datos jsonb; resultado jsonb; huella text; nc int; nd int; nf int; n int;
BEGIN
 IF auth.uid() IS NULL OR NOT amr_private.has_role(p_clinica_id,ARRAY['admin']::text[]) THEN
  RAISE EXCEPTION 'Solo administración puede eliminar fichas' USING ERRCODE='42501';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('amr-agenda:'||p_clinica_id::text,0));
 SELECT * INTO p FROM public.pacientes WHERE id=p_paciente_id AND clinica_id=p_clinica_id FOR UPDATE;
 IF NOT FOUND OR p.nombre IS DISTINCT FROM p_nombre THEN RAISE EXCEPTION 'La ficha ha cambiado o no está disponible' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM public.citas WHERE paciente_id=p.id AND clinica_id=p_clinica_id ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.consentimientos WHERE paciente_id=p.id AND clinica_id=p_clinica_id ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.firmas_sesiones WHERE paciente_id=p.id AND clinica_id=p_clinica_id ORDER BY id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.facturas WHERE paciente_id=p.id)
 OR EXISTS(SELECT 1 FROM public.citas WHERE paciente_id=p.id AND (estado_pago='pagado' OR metodo_pago IS NOT NULL OR fecha_pago IS NOT NULL OR tratamiento_mutua_id IS NOT NULL))
 OR EXISTS(SELECT 1 FROM public.tratamientos_mutua WHERE paciente_id=p.id) THEN
  RAISE EXCEPTION 'Hay facturas, cobros o expedientes de mutua. Corrige el cobro erróneo o archiva la ficha; no se eliminan registros contables vinculados.' USING ERRCODE='23514';
 END IF;
 IF nullif(btrim(coalesce(p.notas,'')),'') IS NOT NULL
 OR EXISTS(SELECT 1 FROM public.historias_clinicas WHERE paciente_id=p.id)
 OR EXISTS(SELECT 1 FROM public.anamnesis_paciente WHERE paciente_id=p.id)
 OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='amr-pruebas-paciente' AND name LIKE p_clinica_id::text||'/'||p.id::text||'/%') THEN
  RAISE EXCEPTION 'Hay historia clínica, anamnesis, notas o pruebas adjuntas. Archiva la ficha para conservarlas.' USING ERRCODE='23514';
 END IF;
 IF EXISTS(SELECT 1 FROM public.whatsapp_permisos WHERE paciente_id=p.id)
 OR EXISTS(SELECT 1 FROM public.whatsapp_recordatorios WHERE paciente_id=p.id) THEN
  RAISE EXCEPTION 'Hay permisos o recordatorios WhatsApp asociados. Archiva la ficha.' USING ERRCODE='23514';
 END IF;
 SELECT jsonb_build_object('paciente',to_jsonb(p),
   'citas',COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id) FROM public.citas c WHERE c.paciente_id=p.id AND c.clinica_id=p_clinica_id),'[]'::jsonb),
   'documentos',COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id) FROM public.consentimientos c WHERE c.paciente_id=p.id AND c.clinica_id=p_clinica_id),'[]'::jsonb),
   'firmas',COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id) FROM public.firmas_sesiones c WHERE c.paciente_id=p.id AND c.clinica_id=p_clinica_id),'[]'::jsonb))
 INTO datos;
 huella=md5(datos::text);
 nc=jsonb_array_length(datos->'citas');nd=jsonb_array_length(datos->'documentos');nf=jsonb_array_length(datos->'firmas');
 resultado=jsonb_build_object('id',p.id,'huella',huella,'citas',nc,'documentos',nd,'firmas',nf);
 IF p_confirmacion IS NULL THEN RETURN resultado; END IF;
 IF p_confirmacion IS DISTINCT FROM 'BORRAR' OR p_huella IS DISTINCT FROM huella OR length(btrim(coalesce(p_motivo,''))) NOT BETWEEN 3 AND 500 THEN
  RAISE EXCEPTION 'La ficha ha cambiado o falta la confirmación. Vuelve a abrir el borrado' USING ERRCODE='23514';
 END IF;
 DELETE FROM public.firmas_sesiones WHERE paciente_id=p.id AND clinica_id=p_clinica_id;
 GET DIAGNOSTICS n=ROW_COUNT;IF n<>nf THEN RAISE EXCEPTION 'No se confirmó el borrado de las firmas'; END IF;
 DELETE FROM public.consentimientos WHERE paciente_id=p.id AND clinica_id=p_clinica_id;
 GET DIAGNOSTICS n=ROW_COUNT;IF n<>nd THEN RAISE EXCEPTION 'No se confirmó el borrado de los documentos'; END IF;
 DELETE FROM public.citas WHERE paciente_id=p.id AND clinica_id=p_clinica_id;
 GET DIAGNOSTICS n=ROW_COUNT;IF n<>nc THEN RAISE EXCEPTION 'No se confirmó el borrado de las citas'; END IF;
 DELETE FROM public.pacientes WHERE id=p.id AND clinica_id=p_clinica_id;
 GET DIAGNOSTICS n=ROW_COUNT;IF n<>1 THEN RAISE EXCEPTION 'No se confirmó el borrado de la ficha'; END IF;
 INSERT INTO public.logs_sistema(clinica_id,usuario,accion,tabla,registro_id,detalle,created_at)
 VALUES(p_clinica_id,auth.uid(),'borrar ficha errónea','pacientes',p.id::text,jsonb_build_object('motivo',btrim(p_motivo),'citas',nc,'documentos',nd,'firmas',nf)::text,now());
 RETURN resultado||jsonb_build_object('eliminado',true);
END $$;

CREATE OR REPLACE FUNCTION public.amr_borrar_ficha_error_v28(p_clinica_id bigint,p_paciente_id bigint,p_nombre text,p_huella text DEFAULT NULL,p_motivo text DEFAULT NULL,p_confirmacion text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$
 SELECT amr_private.borrar_ficha_error_v28(p_clinica_id,p_paciente_id,p_nombre,p_huella,p_motivo,p_confirmacion);
$$;

CREATE OR REPLACE FUNCTION amr_private.eliminar_acceso_v28(p_clinica_id bigint,p_id bigint,p_auth_user_id uuid,p_confirmacion text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE n int;
BEGIN
 IF auth.uid() IS NULL OR NOT amr_private.has_role(p_clinica_id,ARRAY['admin']::text[]) THEN RAISE EXCEPTION 'Solo administración puede eliminar accesos' USING ERRCODE='42501'; END IF;
 IF p_confirmacion IS DISTINCT FROM 'ELIMINAR' OR p_auth_user_id IS NOT DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Confirma la eliminación. Tu propia cuenta está protegida' USING ERRCODE='23514'; END IF;
 DELETE FROM public.usuarios_clinica WHERE clinica_id=p_clinica_id AND id=p_id AND auth_user_id IS NOT DISTINCT FROM p_auth_user_id AND rol IN ('fisio','recepcion','supervisor');
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN RAISE EXCEPTION 'Cuenta protegida o ya no disponible. Actualiza la lista' USING ERRCODE='23514'; END IF;
 INSERT INTO public.logs_sistema(clinica_id,usuario,accion,tabla,registro_id,detalle,created_at)
 VALUES(p_clinica_id,auth.uid(),'eliminar acceso','usuarios_clinica',p_id::text,'Acceso a la clínica retirado',now());
 RETURN jsonb_build_object('id',p_id,'eliminado',true);
END $$;

CREATE OR REPLACE FUNCTION public.amr_eliminar_acceso_v28(p_clinica_id bigint,p_id bigint,p_auth_user_id uuid,p_confirmacion text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$
 SELECT amr_private.eliminar_acceso_v28(p_clinica_id,p_id,p_auth_user_id,p_confirmacion);
$$;
REVOKE ALL ON FUNCTION amr_private.borrar_legal_error_v28(bigint,bigint,text,bigint,text,text),public.amr_borrar_legal_error_v28(bigint,bigint,text,bigint,text,text),amr_private.borrar_ficha_error_v28(bigint,bigint,text,text,text,text),public.amr_borrar_ficha_error_v28(bigint,bigint,text,text,text,text),amr_private.eliminar_acceso_v28(bigint,bigint,uuid,text),public.amr_eliminar_acceso_v28(bigint,bigint,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION amr_private.borrar_legal_error_v28(bigint,bigint,text,bigint,text,text),public.amr_borrar_legal_error_v28(bigint,bigint,text,bigint,text,text),amr_private.borrar_ficha_error_v28(bigint,bigint,text,text,text,text),public.amr_borrar_ficha_error_v28(bigint,bigint,text,text,text,text),amr_private.eliminar_acceso_v28(bigint,bigint,uuid,text),public.amr_eliminar_acceso_v28(bigint,bigint,uuid,text) TO authenticated;
NOTIFY pgrst,'reload schema';

