-- Quitar reservas sin eliminar información asistencial ni financiera.
CREATE FUNCTION public.amr_retirar_cita(p_clinica_id bigint,p_cita_id bigint,p_paciente_id bigint,p_fecha date,p_hora text,p_estado text)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c public.citas%ROWTYPE; affected integer;
BEGIN
 IF NOT amr_private.has_role(p_clinica_id,ARRAY['admin','fisio']) THEN RAISE EXCEPTION 'Sin permiso para retirar citas' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('amr-agenda:'||p_clinica_id::text,0));
 SELECT * INTO c FROM public.citas WHERE id=p_cita_id AND clinica_id=p_clinica_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cita no disponible. Actualiza la agenda' USING ERRCODE='23514'; END IF;
 IF ROW(c.paciente_id,c.fecha,c.hora,c.estado) IS DISTINCT FROM ROW(p_paciente_id,p_fecha,p_hora,p_estado) THEN RAISE EXCEPTION 'La cita ha cambiado. Recarga antes de retirarla' USING ERRCODE='23514'; END IF;
 IF c.estado IS NULL OR c.estado NOT IN ('Confirmada','Pendiente') OR c.estado_pago IS NOT NULL
 OR EXISTS(SELECT 1 FROM public.firmas_sesiones f WHERE f.cita_id=c.id AND f.clinica_id=p_clinica_id)
 THEN RAISE EXCEPTION 'No se retiran sesiones realizadas, con pago registrado o firmadas' USING ERRCODE='23514'; END IF;
 IF c.tratamiento_mutua_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.tratamientos_mutua t WHERE t.id=c.tratamiento_mutua_id AND t.clinica_id=p_clinica_id AND t.estado='activo') THEN RAISE EXCEPTION 'El expediente no está activo' USING ERRCODE='23514'; END IF;
 IF c.tratamiento_mutua_id IS NULL AND amr_private.has_role(p_clinica_id,ARRAY['admin'])
 AND NOT EXISTS(SELECT 1 FROM public.whatsapp_recordatorios w WHERE w.cita_id=c.id AND w.clinica_id=p_clinica_id)
 THEN
   DELETE FROM public.citas WHERE id=c.id AND clinica_id=p_clinica_id;
   GET DIAGNOSTICS affected=ROW_COUNT;
   IF affected<>1 THEN RAISE EXCEPTION 'No se confirmó el borrado' USING ERRCODE='23514'; END IF;
   RETURN 'borrada';
 END IF;
 UPDATE public.citas SET estado='Cancelada' WHERE id=c.id AND clinica_id=p_clinica_id;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>1 THEN RAISE EXCEPTION 'No se confirmó la cancelación' USING ERRCODE='23514'; END IF;
 RETURN 'cancelada';
END $$;
REVOKE ALL ON FUNCTION public.amr_retirar_cita(bigint,bigint,bigint,date,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.amr_retirar_cita(bigint,bigint,bigint,date,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';