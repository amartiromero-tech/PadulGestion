-- Todos los datos son ficticios; el subbloque siempre se revierte, incluso al
-- verificar la eliminación de una ficha de prueba. No toca una clínica real.
DO $test$
DECLARE b bigint:=8100000000000000+floor(random()*10000000)::bigint; ca bigint:=b; a uuid:=gen_random_uuid(); f uuid:=gen_random_uuid(); recep uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid(); v integer; today date:=(now() AT TIME ZONE 'Europe/Madrid')::date;
BEGIN
 BEGIN
  INSERT INTO public.clinicas(id,nombre) OVERRIDING SYSTEM VALUE VALUES(ca,'TEST ARCHIVO '||b);
  INSERT INTO public.pacientes(id,clinica_id,nombre,tipo_paciente) OVERRIDING SYSTEM VALUE VALUES (b+1,ca,'TEST VACIO','privado'),(b+2,ca,'TEST CON SESION','privado'),(b+3,ca,'TEST FUTURO','privado'),(b+4,ca,'TEST NOTA','privado');
  UPDATE public.pacientes SET notas='Nota ficticia' WHERE id=b+4;
  INSERT INTO public.usuarios_clinica(id,auth_user_id,clinica_id,rol,nombre,activo) OVERRIDING SYSTEM VALUE VALUES (b+10,a,ca,'admin','TEST ADMIN',true),(b+11,f,ca,'fisio','TEST FISIO',true),(b+12,recep,ca,'recepcion','TEST RECEPCION',true);
  PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.citas(id,clinica_id,paciente_id,fecha,hora,precio,estado) OVERRIDING SYSTEM VALUE VALUES(b+20,ca,b+2,today-1,'09:00',35,'Realizada'),(b+21,ca,b+3,today+1,'10:00',35,'Confirmada');
  -- No se puede archivar un paciente con cita próxima, ni borrar uno con sesión o notas.
  BEGIN UPDATE public.pacientes SET archivado_at=now() WHERE id=b+3; RAISE EXCEPTION 'Future appointment allowed'; EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN DELETE FROM public.pacientes WHERE id=b+2; RAISE EXCEPTION 'Deletion with appointment allowed'; EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN DELETE FROM public.pacientes WHERE id=b+4; RAISE EXCEPTION 'Deletion with notes allowed'; EXCEPTION WHEN check_violation THEN NULL; END;
  UPDATE public.pacientes SET archivado_at=now() WHERE id=b+2;
  IF NOT EXISTS(SELECT 1 FROM public.pacientes WHERE id=b+2 AND archivado_at IS NOT NULL) OR NOT EXISTS(SELECT 1 FROM public.citas WHERE id=b+20) THEN RAISE EXCEPTION 'Archive lost history'; END IF;
  BEGIN INSERT INTO public.citas(id,clinica_id,paciente_id,fecha,hora,precio,estado) OVERRIDING SYSTEM VALUE VALUES(b+22,ca,b+2,today+2,'11:00',35,'Confirmada'); RAISE EXCEPTION 'New visit for archived patient allowed'; EXCEPTION WHEN check_violation THEN NULL; END;
  -- Reception may see archive state but not clinical notes; cannot set archive state.
  PERFORM set_config('request.jwt.claims',json_build_object('sub',recep,'role','authenticated')::text,true);
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(public.amr_recepcion_pacientes(ca,'listar')) AS p WHERE (p->>'id')::bigint=b+2 AND p->>'archivado_at' IS NOT NULL AND NOT(p?'notas')) THEN RAISE EXCEPTION 'Reception projection error'; END IF;
  -- Fisio cannot archive or delete. Cross-clinic outsider sees no rows.
  PERFORM set_config('request.jwt.claims',json_build_object('sub',f,'role','authenticated')::text,true);
  BEGIN UPDATE public.pacientes SET archivado_at=now() WHERE id=b+1; RAISE EXCEPTION 'Fisio archive allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  DELETE FROM public.pacientes WHERE id=b+1; GET DIAGNOSTICS v=ROW_COUNT; IF v<>0 THEN RAISE EXCEPTION 'Fisio delete allowed'; END IF;
  PERFORM set_config('request.jwt.claims',json_build_object('sub',outsider,'role','authenticated')::text,true);
  DELETE FROM public.pacientes WHERE id=b+1; GET DIAGNOSTICS v=ROW_COUNT; IF v<>0 THEN RAISE EXCEPTION 'Outsider delete allowed'; END IF;
  PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
  UPDATE public.pacientes SET archivado_at=NULL WHERE id=b+2;
  IF NOT EXISTS(SELECT 1 FROM public.pacientes WHERE id=b+2 AND archivado_at IS NULL) THEN RAISE EXCEPTION 'Restore failed'; END IF;
  DELETE FROM public.pacientes WHERE id=b+1; GET DIAGNOSTICS v=ROW_COUNT; IF v<>1 THEN RAISE EXCEPTION 'Empty patient could not be deleted'; END IF;
  RAISE EXCEPTION USING ERRCODE='P9091',MESSAGE='ARCHIVO_TEST_ROLLBACK';
 EXCEPTION WHEN SQLSTATE 'P9091' THEN IF SQLERRM<>'ARCHIVO_TEST_ROLLBACK' THEN RAISE; END IF; END;
END $test$;
