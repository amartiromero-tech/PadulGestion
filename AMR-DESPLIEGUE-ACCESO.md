# AMR Clínicas PRO — Cambios de acceso pendientes de publicar

Base: código remoto b05a221b9ed703b7bc45cb8707b01625a787e954.
Incluye los cambios anteriores de Contabilidad y ficha (v23) y los nuevos de acceso (v24).
**Pendiente de publicar en GitHub/Vercel.** El 27/12/2026 se aplicó y verificó la política de personal y el índice único parcial; la función `amr-usuarios` v1 se desplegó con verificación JWT activada y figura como ACTIVE. No se modificaron registros ni se enviaron correos de prueba. Site URL de Authentication actualizada de localhost a https://padul-gestion.vercel.app/ y guardada; comprobadas las plantillas de recuperación e invitación (ConfirmationURL). Confirmado que se utiliza el correo integrado de Supabase, no SMTP propio. La interfaz advierte de sus limitaciones; no se contratan servicios.
Las comprobaciones de datos de producción se limitaron a estructura y recuentos agregados.

## Antes de publicar
1. Confirmar la URL HTTPS de producción (incluida la barra final si corresponde), configurarla como Site URL o URL de redirección permitida en Authentication de Supabase; la función utiliza por defecto esta URL pública y admite una configuración explícita de `AMR_APP_URL`. Comprobar la plantilla de recuperación y de invitación; ambas deben dirigir a la app. No copiar a GitHub variables secretas.
2. Comprobar SMTP y destinatarios autorizados. Supabase limita el servicio de correo predeterminado; para trabajadores externos al equipo se necesita SMTP propio. No contratar ningún servicio sin aprobación.
3. En una instancia de pruebas o con autorización para el despliegue, aplicar `sql/AMR-usuarios-politica-pendiente.sql` y verificar el ajuste de RLS y el índice único parcial. La política no cambia identidades ni desprotege administradores. Si aparecen nuevos duplicados de personal, detenerse y revisarlos sin borrarlos automáticamente.
4. Desplegar la función `supabase/functions/amr-usuarios` con su archivo `core.mjs`, mantener verificación JWT activada y confirmar que las variables de entorno de Supabase están disponibles en servidor. La función vuelve a verificar al usuario y el rol activo de la clínica; solo usa credenciales de servicio en Auth Admin. Las escrituras de membresía se efectúan con el JWT del administrador y están sujetas a RLS.
5. Publicar actualización web y comprobar caché de service worker v24. No publicar una versión que permita enviar invitaciones si el backend no está operativo.
6. Con una cuenta de prueba consentida, comprobar enlace de recuperación, cambio de contraseña, invitación, alta de personal, desactivación/reactivación y acceso denegado después de desactivar. No enviar correos ni cambiar contraseñas de cuentas reales en pruebas.

## Decisiones
- Contraseñas nuevas: mínimo 12 caracteres, confirmación y cierre global de sesión tras cambio satisfactorio. No se almacenan contraseñas en esta aplicación.
- Los administradores y la propia cuenta se protegen; nunca se desactivan desde la pantalla de personal. Los dos registros históricos de administrador no se borran.
- Una ficha antigua sin Auth puede desactivarse, pero su identidad sigue siendo inmutable. Se puede crear una nueva cuenta mediante correo o vincular una cuenta Auth existente por UUID; no se reutiliza silenciosamente la ficha antigua.
- Invitación y asignación del acceso son operaciones separadas. Si se envía la invitación pero falla la membresía, la pantalla permite vincular la cuenta existente sin reenviar el correo. No se borra una cuenta Auth por un fallo parcial.
- Los tests automáticos usan datos ficticios. La publicación web queda pendiente; no se ha verificado el envío real de correos ni una invocación autenticada de la función desplegada.
