-- STAGING ONLY. Synthetic records are rolled back; identity sequences may advance.
-- Tests SQL authorization and the Storage path predicate; test real upload/download through Storage API in staging.
begin;
create temp table anam_fixture as
select gen_random_uuid() admin_uid,gen_random_uuid() fisio_uid,gen_random_uuid() recepcion_uid,gen_random_uuid() supervisor_uid,gen_random_uuid() outsider_uid,
 null::bigint clinic_a,null::bigint clinic_b,null::bigint patient_a,null::bigint patient_b;
do $$ declare ca bigint;cb bigint;pa bigint;pb bigint;begin
 insert into public.clinicas(nombre) values('ANAMNESIS PRUEBA A') returning id into ca;
 insert into public.clinicas(nombre) values('ANAMNESIS PRUEBA B') returning id into cb;
 insert into public.pacientes(clinica_id,nombre) values(ca,'PACIENTE FICTICIO A') returning id into pa;
 insert into public.pacientes(clinica_id,nombre) values(cb,'PACIENTE FICTICIO B') returning id into pb;
 update anam_fixture set clinic_a=ca,clinic_b=cb,patient_a=pa,patient_b=pb;
end $$;
insert into public.usuarios_clinica(auth_user_id,clinica_id,rol,nombre,activo)
 select admin_uid,clinic_a,'admin','TEST ADMIN',true from anam_fixture union all
 select fisio_uid,clinic_a,'fisio','TEST FISIO',true from anam_fixture union all
 select recepcion_uid,clinic_a,'recepcion','TEST RECEPCION',true from anam_fixture union all
 select supervisor_uid,clinic_a,'supervisor','TEST SUPERVISOR',true from anam_fixture union all
 select outsider_uid,clinic_b,'admin','TEST OUTSIDER',true from anam_fixture;
grant select on anam_fixture to authenticated,anon;
set local role anon;
do $$ begin
 begin perform 1 from public.anamnesis_paciente;raise exception 'Anon can read';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role authenticated;
do $$ declare f record; n int; file_a text;file_b text; begin
 select * into f from anam_fixture;
 file_a:=f.clinic_a||'/'||f.patient_a||'/rm-12345678-1234-4234-9234-123456789012.jpg';
 file_b:=f.clinic_b||'/'||f.patient_b||'/rm-12345678-1234-4234-9234-123456789012.jpg';
 perform set_config('request.jwt.claims',json_build_object('sub',f.admin_uid,'role','authenticated')::text,true);
 insert into public.anamnesis_paciente(clinica_id,paciente_id,antecedentes,fecha_nacimiento) values(f.clinic_a,f.patient_a,'DATO FICTICIO','1980-01-01');
 update public.anamnesis_paciente set actividad_deportiva='DEPORTE FICTICIO' where clinica_id=f.clinic_a and paciente_id=f.patient_a and revision=1;
 get diagnostics n=row_count;if n<>1 then raise exception 'Admin update failed';end if;
 if not exists(select 1 from public.anamnesis_paciente where clinica_id=f.clinic_a and paciente_id=f.patient_a and revision=2) then raise exception 'revision failed';end if;
 if not amr_private.archivo_paciente_permitido(file_a,array['admin','fisio']) then raise exception 'Own attachment denied';end if;
 if amr_private.archivo_paciente_permitido(file_b,array['admin','fisio']) or amr_private.archivo_paciente_permitido(f.clinic_a||'/'||f.patient_b||'/rm-12345678-1234-4234-9234-123456789012.jpg',array['admin','fisio']) then raise exception 'Cross-clinic path allowed';end if;
 begin insert into public.anamnesis_paciente(clinica_id,paciente_id) values(f.clinic_a,f.patient_b);raise exception 'Cross-clinic patient reassignment';exception when foreign_key_violation then null;end;
 begin update public.anamnesis_paciente set paciente_id=f.patient_b where paciente_id=f.patient_a;raise exception 'Patient ID writable';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',json_build_object('sub',f.fisio_uid,'role','authenticated')::text,true);
 update public.anamnesis_paciente set pruebas_complementarias='RM FICTICIA' where paciente_id=f.patient_a;
 get diagnostics n=row_count;if n<>1 then raise exception 'Physio update denied';end if;
 if not amr_private.archivo_paciente_permitido(file_a,array['admin','fisio']) then raise exception 'Physio attachment denied';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',f.recepcion_uid,'role','authenticated')::text,true);
 if exists(select 1 from public.anamnesis_paciente where paciente_id=f.patient_a) or amr_private.archivo_paciente_permitido(file_a,array['admin','fisio','supervisor']) then raise exception 'Reception leak';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',f.supervisor_uid,'role','authenticated')::text,true);
 if not exists(select 1 from public.anamnesis_paciente where paciente_id=f.patient_a) or not amr_private.archivo_paciente_permitido(file_a,array['admin','fisio','supervisor']) then raise exception 'Supervisor read denied';end if;
 if amr_private.archivo_paciente_permitido(file_a,array['admin','fisio']) then raise exception 'Supervisor upload permitted';end if;
 update public.anamnesis_paciente set antecedentes='FORGED' where paciente_id=f.patient_a;
 get diagnostics n=row_count;if n<>0 then raise exception 'Supervisor write permitted';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',f.outsider_uid,'role','authenticated')::text,true);
 if exists(select 1 from public.anamnesis_paciente where paciente_id=f.patient_a) or amr_private.archivo_paciente_permitido(file_a,array['admin','fisio','supervisor']) then raise exception 'Cross-clinic leak';end if;
end $$;
reset role;
select 'Anamnesis and private file path predicate: OK' as passed;
rollback;
