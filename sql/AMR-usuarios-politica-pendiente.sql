-- Ampliación preparada, NO ejecutada. Revisar/aplicar antes de desplegar.
-- El legado contiene una ficha no vinculada. Permitir al administrador
-- cambiarla sin permitir que se cambie su identidad o se asigne un administrador.
BEGIN;
ALTER POLICY amr_member_update ON public.usuarios_clinica
  USING (
    amr_private.has_role(clinica_id, ARRAY['admin']::text[])
    AND auth.uid() IS NOT NULL
    AND auth_user_id IS DISTINCT FROM auth.uid()
    AND rol IN ('fisio','recepcion','supervisor')
  )
  WITH CHECK (
    amr_private.has_role(clinica_id, ARRAY['admin']::text[])
    AND auth.uid() IS NOT NULL
    AND auth_user_id IS DISTINCT FROM auth.uid()
    AND rol IN ('fisio','recepcion','supervisor')
  );
-- No alterar administradores históricos duplicados. Evita duplicar personal
-- vinculado en la misma clínica. No modifica ni borra registros.
CREATE UNIQUE INDEX IF NOT EXISTS amr_personal_clinica_auth_unico
ON public.usuarios_clinica (clinica_id,auth_user_id)
WHERE auth_user_id IS NOT NULL AND rol IN ('fisio','recepcion','supervisor');
COMMIT;
