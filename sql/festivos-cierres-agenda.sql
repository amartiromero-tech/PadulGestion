-- Calendario oficial y cierres de agenda: sin modificar citas existentes.
SET LOCAL lock_timeout='5s';
CREATE TABLE public.festivos_oficiales (
 fecha date NOT NULL,
 ambito text NOT NULL CHECK(ambito IN ('andalucia','padul','lanjaron','granada')),
 nombre text NOT NULL CHECK(length(nombre) BETWEEN 1 AND 120),
 fuente text NOT NULL,
 PRIMARY KEY (fecha,ambito)
);
ALTER TABLE public.festivos_oficiales ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.festivos_oficiales FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.festivos_oficiales TO authenticated;
CREATE POLICY festivos_leer ON public.festivos_oficiales FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
INSERT INTO public.festivos_oficiales(fecha,ambito,nombre,fuente) VALUES
('2026-01-01','andalucia','Año Nuevo','https://www.juntadeandalucia.es/organismos/empleoempresaytrabajoautonomo/areas/relaciones-laborales/calendario-fiestas.html'),
('2026-01-06','andalucia','Reyes','https://www.juntadeandalucia.es/organismos/empleoempresaytrabajoautonomo/areas/relaciones-laborales/calendario-fiestas.html'),
('2026-02-28','andalucia','Día de Andalucía','https://www.juntadeandalucia.es/organismos/empleoempresaytrabajoautonomo/areas/relaciones-laborales/calendario-fiestas.html'),
('2026-04-02','andalucia','Jueves Santo','https://www.juntadeandalucia.es/organismos/empleoempresaytrabajoautonomo/areas/relaciones-laborales/calendario-fiestas.html'),
('2026-04-03','andalucia','Viernes Santo','https://www.juntadeandalucia.es/organismos/empleoempresaytrabajoautonomo/areas/relaciones-laborales/calendario-fiestas.html'),
('2026-05-01','andalucia','Fiesta del Trabajo','https://www.juntadeandalucia.es/organismos/empleoempresaytrabajoautonomo/areas/relaciones-laborales/calendario-fiestas.html'),
('2026-08-15','andalucia','Asunción','https://www.juntadeandalucia.es/organismos/empleoempresaytrabajoautonomo/areas/relaciones-laborales/calendario-fiestas.html'),
('2026-10-12','andalucia','Fiesta Nacional de España','https://www.juntadeandalucia.es/organismos/empleoempresaytrabajoautonomo/areas/relaciones-laborales/calendario-fiestas.html'),
('2026-11-02','andalucia','Todos los Santos (traslado)','https://www.juntadeandalucia.es/organismos/empleoempresaytrabajoautonomo/areas/relaciones-laborales/calendario-fiestas.html'),
('2026-12-07','andalucia','Constitución (traslado)','https://www.juntadeandalucia.es/organismos/empleoempresaytrabajoautonomo/areas/relaciones-laborales/calendario-fiestas.html'),
('2026-12-08','andalucia','Inmaculada Concepción','https://www.juntadeandalucia.es/organismos/empleoempresaytrabajoautonomo/areas/relaciones-laborales/calendario-fiestas.html'),
('2026-12-25','andalucia','Navidad','https://www.juntadeandalucia.es/organismos/empleoempresaytrabajoautonomo/areas/relaciones-laborales/calendario-fiestas.html'),
('2027-01-01','andalucia','Año Nuevo','https://www.juntadeandalucia.es/boja/2026/84/1'),
('2027-01-06','andalucia','Reyes','https://www.juntadeandalucia.es/boja/2026/84/1'),
('2027-03-01','andalucia','Día de Andalucía (traslado)','https://www.juntadeandalucia.es/boja/2026/84/1'),
('2027-03-25','andalucia','Jueves Santo','https://www.juntadeandalucia.es/boja/2026/84/1'),
('2027-03-26','andalucia','Viernes Santo','https://www.juntadeandalucia.es/boja/2026/84/1'),
('2027-05-01','andalucia','Fiesta del Trabajo','https://www.juntadeandalucia.es/boja/2026/84/1'),
('2027-08-16','andalucia','Asunción (traslado)','https://www.juntadeandalucia.es/boja/2026/84/1'),
('2027-10-12','andalucia','Fiesta Nacional de España','https://www.juntadeandalucia.es/boja/2026/84/1'),
('2027-11-01','andalucia','Todos los Santos','https://www.juntadeandalucia.es/boja/2026/84/1'),
('2027-12-06','andalucia','Constitución','https://www.juntadeandalucia.es/boja/2026/84/1'),
('2027-12-08','andalucia','Inmaculada Concepción','https://www.juntadeandalucia.es/boja/2026/84/1'),
('2027-12-25','andalucia','Navidad','https://www.juntadeandalucia.es/boja/2026/84/1'),
('2026-01-20','padul','Fiesta local de Padul','https://www.juntadeandalucia.es/boja/2025/197/28'),
('2026-09-25','padul','Fiesta local de Padul','https://www.juntadeandalucia.es/boja/2025/197/28'),
('2027-01-20','padul','Fiesta local de Padul','https://www.juntadeandalucia.es/boja/2026/210/25'),
('2027-09-24','padul','Fiesta local de Padul','https://www.juntadeandalucia.es/boja/2026/210/25'),
('2026-06-23','lanjaron','Fiesta local de Lanjarón','https://www.juntadeandalucia.es/boja/2025/197/28'),
('2026-06-24','lanjaron','Fiesta local de Lanjarón','https://www.juntadeandalucia.es/boja/2025/197/28'),
('2027-06-24','lanjaron','Fiesta local de Lanjarón','https://www.juntadeandalucia.es/boja/2026/210/25'),
('2027-06-25','lanjaron','Fiesta local de Lanjarón','https://www.juntadeandalucia.es/boja/2026/210/25'),
('2026-01-02','granada','Fiesta local de Granada','https://www.juntadeandalucia.es/boja/2025/197/28'),
('2026-06-04','granada','Fiesta local de Granada','https://www.juntadeandalucia.es/boja/2025/197/28'),
('2027-05-03','granada','Fiesta local de Granada','https://www.juntadeandalucia.es/boja/2026/210/25'),
('2027-05-27','granada','Fiesta local de Granada','https://www.juntadeandalucia.es/boja/2026/210/25');
ALTER TABLE public.clinicas ADD COLUMN municipio_festivos text CHECK(municipio_festivos IN ('andalucia','padul','lanjaron','granada'));
-- La clínica AMR usa actualmente la agenda de Padul.
UPDATE public.clinicas SET municipio_festivos='padul' WHERE nombre='AMR Clínicas de Fisioterapia' AND municipio_festivos IS NULL;

CREATE TABLE public.agenda_bloqueos (
 id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
 clinica_id bigint NOT NULL REFERENCES public.clinicas(id),
 fecha date NOT NULL,
 desde time,
 hasta time,
 motivo text NOT NULL DEFAULT 'Cierre de agenda' CHECK(length(btrim(motivo)) BETWEEN 1 AND 100),
 activo boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 reabierto_at timestamptz,
 CHECK((desde IS NULL AND hasta IS NULL) OR (desde IS NOT NULL AND hasta IS NOT NULL AND desde<hasta)),
 CHECK((activo AND reabierto_at IS NULL) OR (NOT activo AND reabierto_at IS NOT NULL))
);
CREATE INDEX agenda_bloqueos_activos ON public.agenda_bloqueos(clinica_id,fecha) WHERE activo;
ALTER TABLE public.agenda_bloqueos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.agenda_bloqueos FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.agenda_bloqueos TO authenticated;
GRANT USAGE,SELECT ON SEQUENCE public.agenda_bloqueos_id_seq TO authenticated;
CREATE POLICY bloqueos_leer ON public.agenda_bloqueos FOR SELECT TO authenticated USING(amr_private.has_role(clinica_id,ARRAY['admin','fisio','recepcion','supervisor']));
CREATE POLICY bloqueos_crear ON public.agenda_bloqueos FOR INSERT TO authenticated WITH CHECK(amr_private.has_role(clinica_id,ARRAY['admin','fisio']));
CREATE POLICY bloqueos_editar ON public.agenda_bloqueos FOR UPDATE TO authenticated USING(amr_private.has_role(clinica_id,ARRAY['admin','fisio'])) WITH CHECK(amr_private.has_role(clinica_id,ARRAY['admin','fisio']));
CREATE FUNCTION amr_private.validar_bloqueo_agenda() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NOT amr_private.has_role(NEW.clinica_id,ARRAY['admin','fisio']) THEN RAISE EXCEPTION 'Sin permiso para cerrar agenda' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('amr-agenda:'||NEW.clinica_id::text,0));
 IF TG_OP='UPDATE' THEN
   IF ROW(NEW.id,NEW.clinica_id,NEW.fecha,NEW.desde,NEW.hasta,NEW.motivo,NEW.created_at) IS DISTINCT FROM ROW(OLD.id,OLD.clinica_id,OLD.fecha,OLD.desde,OLD.hasta,OLD.motivo,OLD.created_at)
      OR NOT OLD.activo OR NEW.activo THEN RAISE EXCEPTION 'Para cambiar un cierre, reábrelo y crea otro' USING ERRCODE='23514'; END IF;
   NEW.reabierto_at=now(); RETURN NEW;
 END IF;
 IF NOT NEW.activo OR NEW.reabierto_at IS NOT NULL THEN RAISE EXCEPTION 'Cierre inválido' USING ERRCODE='23514'; END IF;
 NEW.motivo=btrim(NEW.motivo);
 IF EXISTS(SELECT 1 FROM public.agenda_bloqueos b WHERE b.clinica_id=NEW.clinica_id AND b.fecha=NEW.fecha AND b.activo AND
    (b.desde IS NULL OR NEW.desde IS NULL OR (NEW.desde<b.hasta AND NEW.hasta>b.desde))) THEN
   RAISE EXCEPTION 'Ya existe un cierre que coincide con ese tramo' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER amr_validar_bloqueo BEFORE INSERT OR UPDATE ON public.agenda_bloqueos FOR EACH ROW EXECUTE FUNCTION amr_private.validar_bloqueo_agenda();
REVOKE ALL ON FUNCTION amr_private.validar_bloqueo_agenda() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION amr_private.validar_cita_bloqueo_agenda() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.clinica_id IS NULL OR NEW.fecha IS NULL OR NEW.estado='Cancelada' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND ROW(NEW.clinica_id,NEW.fecha,NEW.hora,NEW.estado IS NOT DISTINCT FROM 'Cancelada') IS NOT DISTINCT FROM ROW(OLD.clinica_id,OLD.fecha,OLD.hora,OLD.estado IS NOT DISTINCT FROM 'Cancelada') THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('amr-agenda:'||NEW.clinica_id::text,0));
 IF EXISTS(SELECT 1 FROM public.agenda_bloqueos b WHERE b.clinica_id=NEW.clinica_id AND b.fecha=NEW.fecha AND b.activo AND
   (b.desde IS NULL OR (CASE WHEN left(NEW.hora,5)~'^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN left(NEW.hora,5)::time>=b.desde AND left(NEW.hora,5)::time<b.hasta ELSE true END))) THEN
  RAISE EXCEPTION 'Agenda cerrada en esa fecha y hora' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER amr_agenda_bloqueo_cita BEFORE INSERT OR UPDATE ON public.citas FOR EACH ROW EXECUTE FUNCTION amr_private.validar_cita_bloqueo_agenda();
REVOKE ALL ON FUNCTION amr_private.validar_cita_bloqueo_agenda() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.amr_programar_mutua(p_clinica_id bigint, p_tratamiento_id bigint, p_inicio date, p_hora text, p_cantidad integer, p_excluir date[] DEFAULT '{}'::date[])
 RETURNS date[]
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE t public.tratamientos_mutua%ROWTYPE; dia date; dias date[]:=ARRAY[]::date[]; i integer:=0; municipio text; ano integer;
BEGIN
 IF NOT amr_private.has_role(p_clinica_id,ARRAY['admin','fisio']) THEN RAISE EXCEPTION 'Sin permiso' USING ERRCODE='42501'; END IF;
 IF p_inicio IS NULL OR p_inicio<(now() AT TIME ZONE 'Europe/Madrid')::date OR p_cantidad IS NULL OR p_cantidad NOT BETWEEN 1 AND 100 OR p_hora IS NULL OR p_hora!~'^([01][0-9]|2[0-3]):[0-5][0-9]$' OR coalesce(cardinality(p_excluir),0)>400 THEN RAISE EXCEPTION 'Revisa fecha, hora y número de sesiones' USING ERRCODE='23514'; END IF;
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
END $function$;
-- Compare the dates actually inserted against the user-approved preview.
CREATE FUNCTION public.amr_programar_mutua_festivos(p_clinica_id bigint,p_tratamiento_id bigint,p_inicio date,p_hora text,p_cantidad integer,p_excluir date[],p_fechas_previstas date[]) RETURNS date[]
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE dias date[];
BEGIN
 dias=public.amr_programar_mutua(p_clinica_id,p_tratamiento_id,p_inicio,p_hora,p_cantidad,p_excluir);
 IF dias IS DISTINCT FROM p_fechas_previstas THEN RAISE EXCEPTION 'El calendario ha cambiado. Actualiza y vuelve a previsualizar; no se ha guardado ninguna cita' USING ERRCODE='23514'; END IF;
 RETURN dias;
END $$;
REVOKE ALL ON FUNCTION public.amr_programar_mutua_festivos(bigint,bigint,date,text,integer,date[],date[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.amr_programar_mutua_festivos(bigint,bigint,date,text,integer,date[],date[]) TO authenticated;
NOTIFY pgrst,'reload schema';