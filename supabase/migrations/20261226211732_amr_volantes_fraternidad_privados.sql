-- Extend the existing private clinical storage path authorization.
-- Volantes are bound to an existing treatment in the same clinic and patient.
CREATE OR REPLACE FUNCTION amr_private.archivo_paciente_permitido(p_path text, p_roles text[])
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path TO ''
AS $function$
DECLARE c bigint; p bigint; e bigint; f text;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'is_anonymous','false')='true'
    OR p_path IS NULL
    OR p_path !~ '^[1-9][0-9]{0,17}/[1-9][0-9]{0,17}/(rm|radiografia|ecografia|informe|otra|volante-[1-9][0-9]{0,17})-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|pdf)$'
 THEN RETURN false; END IF;
 c := pg_catalog.split_part(p_path,'/',1)::bigint;
 p := pg_catalog.split_part(p_path,'/',2)::bigint;
 f := pg_catalog.split_part(p_path,'/',3);
 IF NOT (coalesce(amr_private.has_role(c,p_roles),false) AND EXISTS
   (SELECT 1 FROM public.pacientes a WHERE a.clinica_id=c AND a.id=p))
 THEN RETURN false; END IF;
 IF f LIKE 'volante-%' THEN
   e := pg_catalog.split_part(f,'-',2)::bigint;
   RETURN EXISTS (SELECT 1 FROM public.tratamientos_mutua t
                    WHERE t.clinica_id=c AND t.paciente_id=p AND t.id=e);
 END IF;
 RETURN true;
END;
$function$;
REVOKE EXECUTE ON FUNCTION amr_private.archivo_paciente_permitido(text,text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION amr_private.archivo_paciente_permitido(text,text[]) TO authenticated;
