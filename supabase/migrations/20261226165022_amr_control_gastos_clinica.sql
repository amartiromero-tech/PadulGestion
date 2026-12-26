-- New standalone table. No existing clinical or billing records are changed.
create table public.gastos_clinica (
 id uuid primary key default gen_random_uuid(),
 clinica_id bigint not null references public.clinicas(id) on delete restrict,
 fecha date not null check (fecha >= date '1900-01-01'),
 categoria text not null check (categoria in ('alquiler','suministros','material','equipamiento','personal','autonomos','seguros','mantenimiento','software','comisiones','impuestos','otros')),
 concepto text not null check (length(btrim(concepto)) between 1 and 200),
 proveedor text not null default '' check (length(proveedor)<=120),
 referencia text not null default '' check(length(referencia)<=100),
 importe_centimos bigint not null check (importe_centimos between 1 and 9999999999),
 fecha_pago date,
 metodo_pago text check (metodo_pago in ('efectivo','bizum','tarjeta','transferencia','domiciliacion','otros')),
 anulado boolean not null default false,
 revision bigint not null default 1,
 created_by uuid default auth.uid(),
 updated_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint gastos_pago_coherente check ((fecha_pago is null and metodo_pago is null) or (fecha_pago is not null and fecha_pago >= fecha and metodo_pago is not null))
);
create index gastos_clinica_fecha_idx on public.gastos_clinica(clinica_id,fecha,id);
create index gastos_clinica_pago_idx on public.gastos_clinica(clinica_id,fecha_pago,id) where fecha_pago is not null and not anulado;
alter table public.gastos_clinica enable row level security;
revoke all on public.gastos_clinica from public, anon, authenticated;
grant select on public.gastos_clinica to authenticated;
grant insert (id,clinica_id,fecha,categoria,concepto,proveedor,referencia,importe_centimos,fecha_pago,metodo_pago) on public.gastos_clinica to authenticated;
grant update (fecha,categoria,concepto,proveedor,referencia,importe_centimos,fecha_pago,metodo_pago,anulado) on public.gastos_clinica to authenticated;
create policy gastos_leer on public.gastos_clinica for select to authenticated
 using (amr_private.has_role(clinica_id,array['admin','supervisor']::text[]));
create policy gastos_registrar on public.gastos_clinica for insert to authenticated
 with check (amr_private.has_role(clinica_id,array['admin']::text[]) and not anulado);
create policy gastos_editar on public.gastos_clinica for update to authenticated
 using (amr_private.has_role(clinica_id,array['admin']::text[]) and not anulado)
 with check (amr_private.has_role(clinica_id,array['admin']::text[]));

create function amr_private.validar_gasto_clinica() returns trigger
 language plpgsql security invoker set search_path = ''
as $$
begin
 if new.fecha > (pg_catalog.now() at time zone 'Europe/Madrid')::date
 or new.fecha_pago > (pg_catalog.now() at time zone 'Europe/Madrid')::date then
   raise exception 'La fecha del gasto o pago no puede ser futura';
 end if;
 if tg_op = 'UPDATE' then
   if old.anulado then raise exception 'El gasto ya está anulado'; end if;
   if new.id is distinct from old.id or new.clinica_id is distinct from old.clinica_id then raise exception 'No se puede cambiar de clínica o identificador'; end if;
   -- Voiding preserves original amount, category, dates, and reference.
   if new.anulado and (new.fecha,new.categoria,new.concepto,new.proveedor,new.referencia,new.importe_centimos,new.fecha_pago,new.metodo_pago) is distinct from (old.fecha,old.categoria,old.concepto,old.proveedor,old.referencia,old.importe_centimos,old.fecha_pago,old.metodo_pago) then raise exception 'Anular sin modificar el gasto'; end if;
   new.revision := old.revision + 1;
   new.updated_at := pg_catalog.clock_timestamp();
   new.updated_by := auth.uid();
 end if;
 return new;
end;
$$;
revoke all on function amr_private.validar_gasto_clinica() from public, anon, authenticated;
create trigger gastos_validar before insert or update on public.gastos_clinica for each row execute function amr_private.validar_gasto_clinica();
