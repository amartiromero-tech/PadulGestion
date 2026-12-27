BEGIN;
-- Retirar documentación errónea de la vista sin destruir la prueba original.
ALTER TABLE public.consentimientos ADD COLUMN IF NOT EXISTS anulado_at timestamptz, ADD COLUMN IF NOT EXISTS anulado_por uuid, ADD COLUMN IF NOT EXISTS anulado_motivo text;
ALTER TABLE public.firmas_sesiones ADD COLUMN IF NOT EXISTS anulado_at timestamptz, ADD COLUMN IF NOT EXISTS anulado_por uuid, ADD COLUMN IF NOT EXISTS anulado_motivo text;
CREATE OR REPLACE FUNCTION amr_private.proteger_documento_anulado() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.anulado_at IS NOT NULL OR NEW.anulado_motivo IS NOT NULL OR NEW.anulado_por IS NOT NULL THEN RAISE EXCEPTION 'No se crea un documento anulado' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 IF (to_jsonb(NEW)-ARRAY['anulado_at','anulado_por','anulado_motivo']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['anulado_at','anulado_por','anulado_motivo']) THEN
  RAISE EXCEPTION 'El original firmado no se modifica. Anula el registro erróneo y crea uno correcto' USING ERRCODE='23514';
 END IF;
 IF ROW(NEW.anulado_at,NEW.anulado_por,NEW.anulado_motivo) IS NOT DISTINCT FROM ROW(OLD.anulado_at,OLD.anulado_por,OLD.anulado_motivo) THEN RETURN NEW; END IF;
 IF auth.uid() IS NULL OR NOT amr_private.has_role(OLD.clinica_id,ARRAY['admin']::text[]) THEN RAISE EXCEPTION 'Solo administración puede anular documentos' USING ERRCODE='42501'; END IF;
 IF OLD.anulado_at IS NOT NULL OR NEW.anulado_at IS NULL OR length(btrim(coalesce(NEW.anulado_motivo,''))) NOT BETWEEN 3 AND 500 THEN RAISE EXCEPTION 'Indica el motivo de la anulación; el original se conserva' USING ERRCODE='23514'; END IF;
 NEW.anulado_at=now(); NEW.anulado_por=auth.uid(); NEW.anulado_motivo=btrim(NEW.anulado_motivo);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION amr_private.proteger_documento_anulado() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER amr_proteger_documento_anulado BEFORE INSERT OR UPDATE ON public.consentimientos FOR EACH ROW EXECUTE FUNCTION amr_private.proteger_documento_anulado();
CREATE TRIGGER amr_proteger_documento_anulado BEFORE INSERT OR UPDATE ON public.firmas_sesiones FOR EACH ROW EXECUTE FUNCTION amr_private.proteger_documento_anulado();

-- Corrección administrativa de una sesión privada ya cobrada.
-- No se cambia el paciente ni se deshace el cobro. Se conserva auditoría anterior y posterior.
ALTER TABLE public.citas ADD COLUMN IF NOT EXISTS correccion_motivo text, ADD COLUMN IF NOT EXISTS correccion_at timestamptz, ADD COLUMN IF NOT EXISTS correccion_por uuid;
CREATE OR REPLACE FUNCTION amr_private.proteger_cobro_cita() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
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
  IF OLD.tratamiento_mutua_id IS NOT NULL OR ROW(NEW.paciente_id,NEW.estado,NEW.estado_pago,NEW.tratamiento_mutua_id) IS DISTINCT FROM ROW(OLD.paciente_id,OLD.estado,OLD.estado_pago,OLD.tratamiento_mutua_id) THEN RAISE EXCEPTION 'No se cambia el paciente, el estado del cobro o un expediente facturado' USING ERRCODE='23514'; END IF;
  IF NEW.correccion_at IS NOT DISTINCT FROM OLD.correccion_at OR NEW.correccion_at IS NULL OR length(btrim(coalesce(NEW.correccion_motivo,''))) NOT BETWEEN 3 AND 500 THEN RAISE EXCEPTION 'Indica un motivo de corrección' USING ERRCODE='23514'; END IF;
  IF NEW.fecha IS NULL OR NEW.fecha>(now() AT TIME ZONE 'Europe/Madrid')::date OR NEW.fecha_pago IS NULL OR NEW.fecha_pago>(now() AT TIME ZONE 'Europe/Madrid')::date OR NEW.fecha_pago<NEW.fecha OR NEW.precio IS NULL OR NEW.precio<0 OR NEW.precio='NaN'::numeric THEN RAISE EXCEPTION 'Revisa fecha, precio y fecha de cobro' USING ERRCODE='23514'; END IF;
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
END $$;
CREATE OR REPLACE FUNCTION amr_private.auditar_correccion_cita() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.correccion_at IS DISTINCT FROM OLD.correccion_at THEN
  IF auth.uid() IS NULL OR NOT amr_private.has_role(OLD.clinica_id,ARRAY['admin']::text[]) THEN RAISE EXCEPTION 'Sin permiso de corrección' USING ERRCODE='42501'; END IF;
  INSERT INTO public.logs_sistema(clinica_id,usuario,accion,tabla,registro_id,detalle,created_at)
  VALUES(OLD.clinica_id,auth.uid(),'corregir cobro','citas',OLD.id::text,
    jsonb_build_object('motivo',NEW.correccion_motivo,'antes',jsonb_build_object('fecha',OLD.fecha,'hora',OLD.hora,'precio',OLD.precio,'metodo_pago',OLD.metodo_pago,'fecha_pago',OLD.fecha_pago,'motivo',OLD.motivo),'despues',jsonb_build_object('fecha',NEW.fecha,'hora',NEW.hora,'precio',NEW.precio,'metodo_pago',NEW.metodo_pago,'fecha_pago',NEW.fecha_pago,'motivo',NEW.motivo))::text,now());
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION amr_private.auditar_correccion_cita() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER amr_auditar_correccion_cita AFTER UPDATE ON public.citas FOR EACH ROW EXECUTE FUNCTION amr_private.auditar_correccion_cita();

-- Retirar ficha con citas futuras: cancelarlas, nunca destruirlas.
CREATE OR REPLACE FUNCTION public.amr_archivar_paciente_con_citas(p_clinica_id bigint,p_paciente_id bigint,p_nombre text,p_citas bigint[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE p public.pacientes%ROWTYPE; ids bigint[]; n integer; marca timestamptz;
BEGIN
 IF auth.uid() IS NULL OR NOT amr_private.has_role(p_clinica_id,ARRAY['admin']::text[]) THEN RAISE EXCEPTION 'Solo administración puede archivar pacientes' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('amr-agenda:'||p_clinica_id::text,0));
 SELECT * INTO p FROM public.pacientes WHERE id=p_paciente_id AND clinica_id=p_clinica_id FOR UPDATE;
 IF NOT FOUND OR p.archivado_at IS NOT NULL OR p.nombre IS DISTINCT FROM p_nombre THEN RAISE EXCEPTION 'Ficha modificada; recarga' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM public.citas WHERE paciente_id=p.id AND clinica_id=p_clinica_id ORDER BY id FOR UPDATE;
 SELECT coalesce(array_agg(id ORDER BY id),'{}'::bigint[]) INTO ids FROM public.citas WHERE paciente_id=p.id AND clinica_id=p_clinica_id AND estado IN ('Confirmada','Pendiente') AND fecha >= (now() AT TIME ZONE 'Europe/Madrid')::date;
 IF ids IS DISTINCT FROM p_citas THEN RAISE EXCEPTION 'Hay cambios en las citas; revisa el listado antes de archivar' USING ERRCODE='23514'; END IF;
 IF EXISTS(SELECT 1 FROM public.citas c WHERE c.id=ANY(ids) AND (c.estado_pago IS NOT NULL OR EXISTS(SELECT 1 FROM public.firmas_sesiones f WHERE f.cita_id=c.id AND f.anulado_at IS NULL) OR EXISTS(SELECT 1 FROM public.whatsapp_recordatorios w WHERE w.cita_id=c.id AND w.estado NOT IN ('simulado','cancelado')))) THEN RAISE EXCEPTION 'Alguna cita tiene cobro, firma o recordatorio activo. Revísala antes' USING ERRCODE='23514'; END IF;
 UPDATE public.citas SET estado='Cancelada' WHERE id=ANY(ids) AND paciente_id=p.id AND clinica_id=p_clinica_id;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>cardinality(ids) THEN RAISE EXCEPTION 'No se confirmaron todas las cancelaciones' USING ERRCODE='23514'; END IF;
 UPDATE public.pacientes SET archivado_at=now() WHERE id=p.id AND clinica_id=p_clinica_id RETURNING archivado_at INTO marca;
 IF marca IS NULL THEN RAISE EXCEPTION 'No se confirmó el archivo' USING ERRCODE='23514'; END IF;
 RETURN jsonb_build_object('id',p.id,'archivado_at',marca,'canceladas',n);
END $$;
REVOKE ALL ON FUNCTION public.amr_archivar_paciente_con_citas(bigint,bigint,text,bigint[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.amr_archivar_paciente_con_citas(bigint,bigint,text,bigint[]) TO authenticated;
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
     IF EXISTS(SELECT 1 FROM public.citas WHERE paciente_id=OLD.id AND estado IN ('Confirmada','Pendiente') AND fecha >= (now() AT TIME ZONE 'Europe/Madrid')::date) THEN
       RAISE EXCEPTION 'Hay citas vigentes. Cancélalas antes de archivar.' USING ERRCODE='23514';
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
CREATE OR REPLACE FUNCTION public.amr_programar_mutua(p_clinica_id bigint, p_tratamiento_id bigint, p_inicio date, p_hora text, p_cantidad integer, p_excluir date[] DEFAULT '{}'::date[])
 RETURNS date[]
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE t public.tratamientos_mutua%ROWTYPE; dia date; dias date[]:=ARRAY[]::date[]; i integer:=0; municipio text; ano integer;
BEGIN
 IF NOT amr_private.has_role(p_clinica_id,ARRAY['admin','fisio']) THEN RAISE EXCEPTION 'Sin permiso' USING ERRCODE='42501'; END IF;
 IF p_inicio IS NULL OR p_cantidad IS NULL OR p_cantidad NOT BETWEEN 1 AND 100 OR p_hora IS NULL OR p_hora!~'^([01][0-9]|2[0-3]):[0-5][0-9]$' OR coalesce(cardinality(p_excluir),0)>400 THEN RAISE EXCEPTION 'Revisa fecha, hora y número de sesiones' USING ERRCODE='23514'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('amr-agenda:'||p_clinica_id::text,0));
 SELECT * INTO t FROM public.tratamientos_mutua WHERE id=p_tratamiento_id AND clinica_id=p_clinica_id AND estado='activo' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Expediente activo no disponible' USING ERRCODE='23514'; END IF;
 IF (SELECT count(*) FROM public.citas WHERE tratamiento_mutua_id=t.id AND estado IS DISTINCT FROM 'Cancelada')+p_cantidad>t.sesiones_autorizadas THEN RAISE EXCEPTION 'Supera el número de sesiones autorizadas' USING ERRCODE='23514'; END IF;
 SELECT municipio_festivos INTO municipio FROM public.clinicas WHERE id=p_clinica_id;
 IF municipio IS NULL THEN RAISE EXCEPTION 'Configura el calendario laboral en Agenda' USING ERRCODE='23514'; END IF;
 dia=p_inicio;
 WHILE cardinality(dias)<p_cantidad AND i<730 LOOP
   ano=extract(year FROM dia)::integer;
   IF NOT EXISTS(SELECT 1 FROM public.festivos_oficiales f WHERE f.ambito='andalucia' AND extract(year FROM f.fecha)=ano GROUP BY f.ambito HAVING count(*)=12)
      OR (municipio<>'andalucia' AND NOT EXISTS(SELECT 1 FROM public.festivos_oficiales f WHERE f.ambito=municipio AND extract(year FROM f.fecha)=ano GROUP BY f.ambito HAVING count(*)=2)) THEN
     RAISE EXCEPTION 'Calendario oficial de % aún no disponible',ano USING ERRCODE='23514';
   END IF;
   IF extract(isodow FROM dia) BETWEEN 1 AND 5 AND NOT (dia=ANY(coalesce(p_excluir,'{}'::date[])))
      AND NOT EXISTS(SELECT 1 FROM public.festivos_oficiales f WHERE f.fecha=dia AND f.ambito IN ('andalucia',municipio))
      AND NOT EXISTS(SELECT 1 FROM public.agenda_bloqueos b WHERE b.clinica_id=p_clinica_id AND b.fecha=dia AND b.activo AND (b.desde IS NULL OR (p_hora::time>=b.desde AND p_hora::time<b.hasta)))
   THEN dias=array_append(dias,dia); END IF;
   dia=dia+1;i=i+1;
 END LOOP;
 IF cardinality(dias)<>p_cantidad THEN RAISE EXCEPTION 'No se encontraron suficientes días laborables' USING ERRCODE='23514'; END IF;
 IF EXISTS(SELECT 1 FROM public.citas c WHERE c.clinica_id=p_clinica_id AND c.fecha=ANY(dias) AND left(c.hora,5)=p_hora AND c.estado IS DISTINCT FROM 'Cancelada') THEN
  RAISE EXCEPTION 'Hay citas que coinciden con la serie; no se ha guardado ninguna' USING ERRCODE='23514';
 END IF;
 INSERT INTO public.citas(clinica_id,paciente_id,tratamiento_mutua_id,fecha,hora,motivo,precio,estado)
 SELECT p_clinica_id,t.paciente_id,t.id,d,p_hora,'Sesión Fraternidad-Muprespa',19,'Confirmada' FROM unnest(dias) d;
 RETURN dias;
END $function$
;

COMMIT;
