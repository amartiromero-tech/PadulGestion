-- Synthetic integration test. The entire nested transaction always rolls back.
-- No existing clinic/patient/appointment is modified; explicit fixture IDs avoid
-- advancing identity sequences for these records. Audit sequences may advance.
DO $test$
DECLARE base bigint:=8000000000000000+floor(random()*10000000)::bigint; ca bigint:=base; pa bigint:=base+1; pb bigint:=base+2;
 a uuid:=gen_random_uuid(); sup uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); t bigint:=base+10; t0 bigint:=base+11;
 done_id bigint:=base+20; pending_id bigint:=base+21; old_id bigint:=base+22; other_id bigint:=base+23; r jsonb;
 today date:=(now() AT TIME ZONE 'Europe/Madrid')::date;
BEGIN
 BEGIN
  INSERT INTO public.clinicas(id,nombre) OVERRIDING SYSTEM VALUE VALUES(ca,'PRUEBA TRANSACCIONAL ALTA '||base);
  INSERT INTO public.pacientes(id,clinica_id,nombre,tipo_paciente) OVERRIDING SYSTEM VALUE VALUES
   (pa,ca,'FICTICIO A','fraternidad'),(pb,ca,'FICTICIO B','fraternidad');
  INSERT INTO public.usuarios_clinica(id,auth_user_id,clinica_id,rol,nombre,activo) OVERRIDING SYSTEM VALUE VALUES
   (base+3,a,ca,'admin','TEST ADMIN',true),(base+4,sup,ca,'supervisor','TEST SUPERVISOR',true);
  PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.tratamientos_mutua(id,clinica_id,paciente_id,expediente,sesiones_autorizadas) OVERRIDING SYSTEM VALUE VALUES
   (t,ca,pa,'ALTA-TEST-A',10),(t0,ca,pb,'ALTA-TEST-B',10);
  INSERT INTO public.citas(id,clinica_id,paciente_id,tratamiento_mutua_id,fecha,hora,precio,estado) OVERRIDING SYSTEM VALUE VALUES
   (done_id,ca,pa,t,today-1,'12:00',19,'Realizada'),
   (pending_id,ca,pa,t,today+1,'12:00',19,'Confirmada'),
   (old_id,ca,pa,t,today-2,'12:00',19,'Pendiente'),
   (other_id,ca,pb,t0,today+1,'13:00',19,'Confirmada');
  -- Role and scope tests (synthetic identities only).
  PERFORM set_config('request.jwt.claims',json_build_object('sub',sup,'role','authenticated')::text,true);
  BEGIN PERFORM public.amr_alta_mutua_anticipada(ca,t,pa,ARRAY[done_id],ARRAY[pending_id,old_id]); RAISE EXCEPTION 'Supervisor allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claims',json_build_object('sub',other,'role','authenticated')::text,true);
  BEGIN PERFORM public.amr_alta_mutua_anticipada(ca,t,pa,ARRAY[done_id],ARRAY[pending_id,old_id]); RAISE EXCEPTION 'Outsider allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
  BEGIN PERFORM public.amr_alta_mutua_anticipada(ca,t,pb,ARRAY[done_id],ARRAY[pending_id,old_id]); RAISE EXCEPTION 'Wrong patient allowed';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN PERFORM public.amr_alta_mutua_anticipada(ca,t,pa,ARRAY[done_id],ARRAY[pending_id]); RAISE EXCEPTION 'Stale plan allowed';
  EXCEPTION WHEN check_violation THEN NULL; END;
  IF NOT EXISTS(SELECT 1 FROM public.citas WHERE id=pending_id AND estado='Confirmada') THEN RAISE EXCEPTION 'Stale plan changed data'; END IF;
  r:=public.amr_alta_mutua_anticipada(ca,t,pa,ARRAY[done_id],ARRAY[pending_id,old_id]);
  IF r->>'estado'<>'alta' OR (r->>'realizadas')::int<>1 OR (r->>'canceladas')::int<>2 THEN RAISE EXCEPTION 'Unexpected result %',r; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.citas WHERE id=done_id AND estado='Realizada' AND estado_pago='pendiente') OR
     (SELECT count(*) FROM public.citas WHERE id IN (pending_id,old_id) AND estado='Cancelada')<>2 OR
     NOT EXISTS(SELECT 1 FROM public.citas WHERE id=other_id AND estado='Confirmada') THEN RAISE EXCEPTION 'Incorrect cancellation scope'; END IF;
  r:=public.amr_alta_mutua_anticipada(ca,t0,pb,ARRAY[]::bigint[],ARRAY[other_id]);
  IF r->>'estado'<>'alta' OR (r->>'realizadas')::int<>0 OR (r->>'canceladas')::int<>1 THEN RAISE EXCEPTION 'Zero-session closure failed'; END IF;
  -- Trigger rollback of all test fixture rows.
  RAISE EXCEPTION USING ERRCODE='P9091',MESSAGE='ALTA_TEST_ROLLBACK';
 EXCEPTION WHEN SQLSTATE 'P9091' THEN
  IF SQLERRM<>'ALTA_TEST_ROLLBACK' THEN RAISE; END IF;
 END;
END;
$test$;
