-- Prueba transaccional con clínica/usuarios ficticios; no conserva datos.
DO $test$
DECLARE cid bigint:=-(1000000000+floor(random()*1000000000))::bigint; pid bigint:=cid; ap bigint:=cid; doc bigint:=cid; fs bigint:=cid; worker bigint:=cid-1; a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); x jsonb; blocked boolean; today date:=(now() AT TIME ZONE 'Europe/Madrid')::date;
BEGIN
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  INSERT INTO public.clinicas(id,nombre) OVERRIDING SYSTEM VALUE VALUES(cid,'AMR V28 PRUEBA TRANSACCIONAL');
  INSERT INTO public.usuarios_clinica(id,clinica_id,auth_user_id,rol,nombre,activo) OVERRIDING SYSTEM VALUE VALUES(cid,cid,a,'admin','TEST ADMIN',true),(worker,cid,b,'fisio','TEST FISIO',true);
  INSERT INTO public.pacientes(id,clinica_id,nombre,tipo_paciente) VALUES(pid,cid,'AMR TEST V28','privado');
  INSERT INTO public.citas(id,clinica_id,paciente_id,fecha,hora,estado,precio,estado_pago,metodo_pago,fecha_pago) VALUES(ap,cid,pid,today-1,'11:00','Realizada',19,'pagado','efectivo',today-1);
  INSERT INTO public.consentimientos(id,clinica_id,paciente_id,tipo,aceptado,firma) OVERRIDING SYSTEM VALUE VALUES(doc,cid,pid,'rgpd',true,'FICTICIO');
  INSERT INTO public.firmas_sesiones(id,clinica_id,paciente_id,cita_id,fecha,hora,confirmado,firma,importe) OVERRIDING SYSTEM VALUE VALUES(fs,cid,pid,ap,today-1,'11:00',true,'FICTICIO',19);
  EXECUTE 'SET LOCAL ROLE authenticated';
  -- Other clinic or non-admin may not touch the records.
  PERFORM set_config('request.jwt.claim.sub',b::text,true);
  blocked=false;
  BEGIN PERFORM public.amr_borrar_legal_error_v28(cid,pid,'consentimientos',doc,'Prueba','BORRAR'); EXCEPTION WHEN insufficient_privilege THEN blocked=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'TEST: fisio pudo borrar documento'; END IF;
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  -- Without reason, payment correction stays blocked.
  blocked=false;
  BEGIN UPDATE public.citas SET estado_pago='pendiente',metodo_pago=NULL,fecha_pago=NULL WHERE id=ap AND clinica_id=cid; EXCEPTION WHEN check_violation THEN blocked=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'TEST: pago corregido sin motivo'; END IF;
  UPDATE public.citas SET estado_pago='pendiente',metodo_pago=NULL,fecha_pago=NULL,correccion_at=now(),correccion_motivo='Registro ficticio equivocado' WHERE id=ap AND clinica_id=cid;
  IF NOT EXISTS(SELECT 1 FROM public.citas WHERE id=ap AND estado='Realizada' AND estado_pago='pendiente' AND metodo_pago IS NULL AND fecha_pago IS NULL AND correccion_por=a) THEN RAISE EXCEPTION 'TEST: corrección no persistió'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.logs_sistema WHERE clinica_id=cid AND tabla='citas' AND accion='corregir cobro' AND detalle::jsonb->'antes'->>'estado_pago'='pagado' AND detalle::jsonb->'despues'->>'estado_pago'='pendiente') THEN RAISE EXCEPTION 'TEST: falta auditoría de cambio'; END IF;
  -- Delete a legal row, no annulment. A remaining signature is deleted with the patient.
  x=public.amr_borrar_legal_error_v28(cid,pid,'consentimientos',doc,'Documento ficticio','BORRAR');
  IF x->>'eliminado'<>'true' OR EXISTS(SELECT 1 FROM public.consentimientos WHERE id=doc) THEN RAISE EXCEPTION 'TEST: documento no eliminado'; END IF;
  x=public.amr_borrar_ficha_error_v28(cid,pid,'AMR TEST V28');
  IF x->>'citas'<>'1' OR x->>'firmas'<>'1' THEN RAISE EXCEPTION 'TEST: vista previa incorrecta'; END IF;
  blocked=false;
  BEGIN PERFORM public.amr_borrar_ficha_error_v28(cid,pid,'AMR TEST V28','incorrecta','Prueba','BORRAR'); EXCEPTION WHEN check_violation THEN blocked=true; END;
  IF NOT blocked OR NOT EXISTS(SELECT 1 FROM public.pacientes WHERE id=pid) THEN RAISE EXCEPTION 'TEST: borrado sin huella válida'; END IF;
  x=public.amr_borrar_ficha_error_v28(cid,pid,'AMR TEST V28',x->>'huella','Ficha ficticia','BORRAR');
  IF x->>'eliminado'<>'true' OR EXISTS(SELECT 1 FROM public.pacientes WHERE id=pid) OR EXISTS(SELECT 1 FROM public.citas WHERE id=ap) OR EXISTS(SELECT 1 FROM public.firmas_sesiones WHERE id=fs) THEN RAISE EXCEPTION 'TEST: borrado agrupado incompleto'; END IF;
  blocked=false;
  BEGIN PERFORM public.amr_eliminar_acceso_v28(cid,cid,a,'ELIMINAR'); EXCEPTION WHEN check_violation THEN blocked=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'TEST: administrador no protegido'; END IF;
  x=public.amr_eliminar_acceso_v28(cid,worker,b,'ELIMINAR');
  IF x->>'eliminado'<>'true' OR EXISTS(SELECT 1 FROM public.usuarios_clinica WHERE id=worker) THEN RAISE EXCEPTION 'TEST: acceso no eliminado'; END IF;
  PERFORM set_config('request.jwt.claim.sub',b::text,true);
  IF amr_private.has_role(cid,ARRAY['fisio']::text[]) THEN RAISE EXCEPTION 'TEST: antiguo trabajador conserva acceso'; END IF;
  EXECUTE 'RESET ROLE';
  RAISE EXCEPTION USING ERRCODE='P7777', MESSAGE='Rollback intencionado de las pruebas';
 EXCEPTION WHEN SQLSTATE 'P7777' THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM public.clinicas WHERE id=cid) THEN RAISE EXCEPTION 'TEST: datos ficticios no revertidos'; END IF;
END $test$;
SELECT 'OK: corrección con auditoría, permisos, borrado de documento, borrado de ficha con sesión y firma, eliminación de acceso y rollback' AS prueba;
