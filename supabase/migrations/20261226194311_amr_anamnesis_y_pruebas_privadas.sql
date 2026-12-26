-- Anamnesis and private clinical attachments. Additive only; no existing records are changed.
create table public.anamnesis_paciente (
 clinica_id bigint not null,
 paciente_id bigint not null,
 fecha_nacimiento date check (fecha_nacimiento >= date '1900-01-01'),
 antecedentes text not null default '' check (char_length(antecedentes)<=10000),
 actividad_deportiva text not null default '' check (char_length(actividad_deportiva)<=5000),
 pruebas_complementarias text not null default '' check (char_length(pruebas_complementarias)<=12000),
 revision bigint not null default 1,
 created_by uuid default auth.uid(),
 updated_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key (clinica_id,paciente_id),
 foreign key (clinica_id,paciente_id) references public.pacientes(clinica_id,id) on delete restrict
);
alter table public.anamnesis_paciente enable row level security;
revoke all on public.anamnesis_paciente from public, anon, authenticated;
grant select on public.anamnesis_paciente to authenticated;
grant insert (clinica_id,paciente_id,fecha_nacimiento,antecedentes,actividad_deportiva,pruebas_complementarias) on public.anamnesis_paciente to authenticated;
grant update (fecha_nacimiento,antecedentes,actividad_deportiva,pruebas_complementarias) on public.anamnesis_paciente to authenticated;
create policy amr_anamnesis_leer on public.anamnesis_paciente for select to authenticated
 using (amr_private.has_role(clinica_id,array['admin','fisio','supervisor']::text[]) and coalesce((select auth.jwt()->>'is_anonymous'),'false')<>'true');
create policy amr_anamnesis_insertar on public.anamnesis_paciente for insert to authenticated
 with check (amr_private.has_role(clinica_id,array['admin','fisio']::text[]) and coalesce((select auth.jwt()->>'is_anonymous'),'false')<>'true');
create policy amr_anamnesis_editar on public.anamnesis_paciente for update to authenticated
 using (amr_private.has_role(clinica_id,array['admin','fisio']::text[]) and coalesce((select auth.jwt()->>'is_anonymous'),'false')<>'true')
 with check (amr_private.has_role(clinica_id,array['admin','fisio']::text[]) and coalesce((select auth.jwt()->>'is_anonymous'),'false')<>'true');
create function amr_private.validar_anamnesis_paciente() returns trigger
 language plpgsql security invoker set search_path = ''
as $$
begin
 if new.fecha_nacimiento > (pg_catalog.now() at time zone 'Europe/Madrid')::date then
   raise exception 'La fecha de nacimiento no puede ser futura';
 end if;
 if tg_op = 'UPDATE' then
   if new.clinica_id is distinct from old.clinica_id or new.paciente_id is distinct from old.paciente_id then
      raise exception 'No se puede reasignar una anamnesis';
   end if;
   new.revision := old.revision + 1;
   new.updated_at := pg_catalog.clock_timestamp();
   new.updated_by := auth.uid();
 end if;
 return new;
end;
$$;
revoke all on function amr_private.validar_anamnesis_paciente() from public, anon, authenticated;
create trigger amr_anamnesis_validar before insert or update on public.anamnesis_paciente
 for each row execute function amr_private.validar_anamnesis_paciente();

-- Store files using the Storage API, never direct SQL changes to storage.objects.
-- No patient names or free-text descriptions appear in object paths.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
 values ('amr-pruebas-paciente','amr-pruebas-paciente',false,6291456,array['image/jpeg','image/png','image/webp','application/pdf']::text[]);

create function amr_private.archivo_paciente_permitido(p_path text,p_roles text[]) returns boolean
 language plpgsql stable security invoker set search_path=''
as $$
declare c bigint; p bigint;
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' or
    p_path is null or p_path !~ '^[1-9][0-9]{0,17}/[1-9][0-9]{0,17}/(rm|radiografia|ecografia|informe|otra)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|pdf)$'
 then return false; end if;
 c := pg_catalog.split_part(p_path,'/',1)::bigint;
 p := pg_catalog.split_part(p_path,'/',2)::bigint;
 return amr_private.has_role(c,p_roles) and exists
   (select 1 from public.pacientes a where a.clinica_id=c and a.id=p);
end;
$$;
revoke all on function amr_private.archivo_paciente_permitido(text,text[]) from public,anon,authenticated;
grant execute on function amr_private.archivo_paciente_permitido(text,text[]) to authenticated;

-- Restrictive rules also protect this bucket if unrelated permissive policies are added later.
-- Other buckets are not affected. No public links, overwrites, moves or deletions are permitted.
create policy amr_pruebas_leer on storage.objects for select to authenticated
 using (bucket_id='amr-pruebas-paciente' and amr_private.archivo_paciente_permitido(name,array['admin','fisio','supervisor']::text[]));
create policy amr_pruebas_leer_limite on storage.objects as restrictive for select to authenticated
 using (bucket_id<>'amr-pruebas-paciente' or amr_private.archivo_paciente_permitido(name,array['admin','fisio','supervisor']::text[]));
create policy amr_pruebas_subir on storage.objects for insert to authenticated
 with check (bucket_id='amr-pruebas-paciente' and amr_private.archivo_paciente_permitido(name,array['admin','fisio']::text[]));
create policy amr_pruebas_subir_limite on storage.objects as restrictive for insert to authenticated
 with check (bucket_id<>'amr-pruebas-paciente' or amr_private.archivo_paciente_permitido(name,array['admin','fisio']::text[]));
create policy amr_pruebas_no_editar on storage.objects as restrictive for update to authenticated
 using (bucket_id<>'amr-pruebas-paciente') with check (bucket_id<>'amr-pruebas-paciente');
create policy amr_pruebas_no_borrar on storage.objects as restrictive for delete to authenticated
 using (bucket_id<>'amr-pruebas-paciente');
create policy amr_pruebas_no_anon on storage.objects as restrictive for all to anon
 using (bucket_id<>'amr-pruebas-paciente') with check (bucket_id<>'amr-pruebas-paciente');
