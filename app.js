let accessEpoch=0;
let revisionResumenMensual=0,resumenMensualEnCurso=false;
let filtrosCalendario={busqueda:'',tipo:'todos',estado:'todos'};
let festivosOficiales=[],bloqueosAgenda=[],festivosCargados=false,bloqueosCargados=false,guardandoBloqueo=false;
let tratamientosMutua=[],mutuaSeleccionada=null,mutuaPlan=null,guardandoMutua=false;
const rolesPermitidos=["admin","fisio","recepcion","supervisor"];
function limpiarAcceso(){
 accessEpoch++;
 document.getElementById("amrEditorSesionFicha")?.remove?.();
 limpiarAnamnesisAMR(true);limpiarFichaClinicaAMR(true);limpiarVolanteMutuaAMR();hojaMutuaAMR=null;limpiarWaFichaAMR();contabilidadTabAMR="resumen";
 limpiarPanelCobrosAMR(true);limpiarCentroMutuaAMR(true);limpiarCierreDiarioAMR(true);limpiarRevisionAsistenciaAMR(true);limpiarDocsAMR(true);limpiarGastosAMR(true);
 revisionResumenMensual++;resumenMensualEnCurso=false;document.getElementById('amrResumenMensual')?.remove();document.getElementById('amrResumenInicio')?.remove();
 filtrosCalendario={busqueda:'',tipo:'todos',estado:'todos'};document.getElementById('amrFiltrosInicio')?.remove();document.getElementById('amrFiltrosAgenda')?.remove();
 festivosOficiales=[];bloqueosAgenda=[];festivosCargados=false;bloqueosCargados=false;const cierrePanel=document.getElementById('amrCierresAgenda');if(cierrePanel){cierrePanel.open=false;cierrePanel.hidden=true;document.getElementById('amrBloqueosContenido')?.replaceChildren();}document.getElementById('amrAgendaCalendar')?.replaceChildren();document.getElementById('amrLeyendaInicio')?.replaceChildren();document.getElementById('amrLeyendaAgenda')?.replaceChildren();
 tratamientosMutua=[];mutuaSeleccionada=null;mutuaPlan=null;const mutua=document.getElementById('amrMutuaPanel');if(mutua){mutua.replaceChildren();mutua.hidden=true;}const tipo=document.getElementById('amrTipoPacienteBox');if(tipo)tipo.hidden=true;
 renderSesionesPaciente(null);
 const cobros=document.getElementById("amrCobros");if(cobros)cobros.hidden=true;
 const panel=document.getElementById("amrSesionesPanel");if(panel)panel.open=false;
 facturaVisible=null;revisionFacturas++;revisionWa++;
 const permisoWa=document.getElementById("waPermiso");if(permisoWa)permisoWa.checked=false;
 pacientes=[];citas=[];consentimientos=[];firmasSesiones=[];historias=[];facturas=[];usuariosClinica=[];logsSistema=[];
 usuarioClinica=null;clinicaActiva=null;selectedPacienteId=null;citaEditId=null;citaOriginal=null;
 localStorage.removeItem("amr_bypass");localStorage.removeItem("clinica_id");
 const usr=document.getElementById("usrNombre");if(usr?.dataset)delete usr.dataset.editId;
 const password=document.getElementById("loginPassword");if(password)password.value="";
 document.querySelectorAll(".section input,.section textarea,.section select").forEach(el=>{el.value=""});
 guardandoUsuarioAMR=false;nuevoUsuarioClinicaAMR();
 const tituloFicha=document.getElementById("pacienteFormTitulo");if(tituloFicha)tituloFicha.textContent="Nuevo paciente";marcarPacienteActivoAMR();
 document.querySelectorAll(".section .list,#weeklyCalendar,#facturaPreview,#printArea,#iaResultado,#waTexto").forEach(el=>{el.textContent=""});
 document.querySelectorAll(".section").forEach(el=>el.classList.remove("active"));
 document.querySelectorAll("[id^='kpi']").forEach(el=>{el.textContent="—"});
 const canvas=document.getElementById("firmaCanvas");
 if(canvas)canvas.getContext("2d").clearRect(0,0,canvas.width,canvas.height);
 const overlay=document.getElementById("loginOverlay");if(overlay)overlay.style.display="flex";
}
async function asegurarClinicaActiva(){
 if(recuperacionBloqueadaAMR())throw Error("Completa la recuperación de contraseña antes de acceder.");
 const epoch=accessEpoch;
 const {data,error}=await sb.auth.getUser();
 if(error)throw error;
 const user=data?.user;
 if(recuperacionBloqueadaAMR()||epoch!==accessEpoch)throw Error("La sesión ha cambiado.");
 if(!user || user.is_anonymous)throw new Error("Inicia sesión con tu cuenta de la clínica.");
 const rel=await sb.from("usuarios_clinica").select("*, clinicas(*)").eq("auth_user_id",user.id).eq("activo",true).order("id");
 if(rel.error)throw rel.error;
 if(epoch!==accessEpoch||recuperacionBloqueadaAMR())throw new Error("La sesión ha cambiado.");
 const validas=(rel.data||[]).filter(m=>m.activo===true && m.auth_user_id===user.id && m.clinicas?.id===m.clinica_id && rolesPermitidos.includes(m.rol));
 if(!validas.length)throw new Error("Tu cuenta no tiene una clínica activa asignada. Contacta con el administrador.");
 const saved=localStorage.getItem("clinica_id");
 const candidatas=validas.filter(m=>String(m.clinica_id)===saved);
 const miembros=candidatas.length?candidatas:validas.filter(m=>m.clinica_id===validas[0].clinica_id);
 if(new Set(miembros.map(m=>m.rol)).size!==1)throw new Error("Hay roles contradictorios para tu cuenta. Contacta con el administrador.");
 // Identical historical duplicates are tolerated; conflicting roles never grant admin.
 if(usuarioClinica && (usuarioClinica.auth_user_id!==user.id || usuarioClinica.rol!==miembros[0].rol || clinicaActiva?.id!==miembros[0].clinica_id))limpiarAcceso();
 usuarioClinica=miembros[0];clinicaActiva=usuarioClinica.clinicas;
 localStorage.setItem("clinica_id",String(clinicaActiva.id));
 aplicarBrandingClinica();return clinicaActiva;
}
function clinicaId(){
 if(recuperacionBloqueadaAMR())throw Error("Completa la recuperación de acceso.");
 if(!clinicaActiva?.id || !usuarioClinica?.activo || !rolesPermitidos.includes(usuarioClinica.rol))throw new Error("No hay acceso autorizado a una clínica.");
 return clinicaActiva.id;
}
function withClinica(data){return {...data, clinica_id:clinicaId()}}
function aplicarBrandingClinica(){
  if(!clinicaActiva)return;
  document.documentElement.style.setProperty("--teal", clinicaActiva.color_principal||"#14b8a6");
  const logo=clinicaActiva.logo||window.AMR_LOGO||"";
  document.querySelectorAll(".logo,.loginLogo").forEach(img=>{if(logo)img.src=logo});
  document.title=(clinicaActiva.nombre||"Clínica")+" PRO";
  if(document.getElementById("cfgNombre"))rellenarConfigClinica();
}
function rellenarConfigClinica(){
  if(!clinicaActiva||!document.getElementById("cfgNombre"))return;
  cfgNombre.value=clinicaActiva.nombre||"";
  cfgTelefono.value=clinicaActiva.telefono||"";
  cfgEmail.value=clinicaActiva.email||"";
  cfgCif.value=clinicaActiva.cif||"";
  cfgDireccion.value=clinicaActiva.direccion||"";
  cfgColor.value=clinicaActiva.color_principal||"#14b8a6";
  cfgLogo.value=clinicaActiva.logo||"";
  cfgLogoPreview.src=clinicaActiva.logo||window.AMR_LOGO||"";
  cfgNombrePreview.textContent=clinicaActiva.nombre||"Clínica";
  cfgDatosPreview.textContent=`${clinicaActiva.direccion||""}\n${clinicaActiva.telefono||""} · ${clinicaActiva.email||""}\nCIF/NIF: ${clinicaActiva.cif||""}`;
  cfgClinicaIdText.textContent=`ID clínica: ${clinicaActiva.id||"local"} · Rol: ${rolActual()||"Sin acceso"}`;
}
async function guardarClinicaConfig(){
  if(!esAdmin())return alert("Solo el administrador puede cambiar la configuración.");
  const data={nombre:cfgNombre.value,telefono:cfgTelefono.value,email:cfgEmail.value,cif:cfgCif.value,direccion:cfgDireccion.value,color_principal:cfgColor.value,logo:cfgLogo.value||window.AMR_LOGO||""};
  let r;
  if(clinicaActiva?.id)r=await sb.from("clinicas").update(data).eq("id",clinicaActiva.id).select().single();
  else r=await sb.from("clinicas").insert(data).select().single();
  if(r.error)return alert("Error guardando clínica: "+r.error.message);
  clinicaActiva=r.data;
  localStorage.setItem("clinica_id", String(clinicaActiva.id));
  aplicarBrandingClinica();
  alert("Configuración guardada.");
}


// Production configuration. Apply only with the reviewed clinic-access database policies.
const SUPABASE_URL="https://gjwxsaczasfprwochzyw.supabase.co";
const SUPABASE_KEY="sb_publishable_zH89akxkPVSGUg6BSjtjjg_vl06k6oB";
/* ===== Recuperación de acceso por correo (Supabase Auth) =====
 * El enlace verificado genera PASSWORD_RECOVERY. Un marcador en la URL o
 * almacenamiento nunca autoriza cambiar una contraseña ni consultar la clínica.
 */
const AMR_CLAVE_RECUPERACION="amr_recuperacion_pendiente";
function detectarEnlaceRecuperacionAMR(){
 try{
  const url=new URL(window.location.href),hash=new URLSearchParams(url.hash.slice(1));
  return ["recovery","invite"].includes(hash.get("type"))||["recovery","invite"].includes(url.searchParams.get("type"))||
   url.searchParams.get("recuperar")==="1"||hash.has("error_code")||url.searchParams.has("error_code");
 }catch{return false}
}
function marcadorRecuperacionAMR(){try{return localStorage.getItem(AMR_CLAVE_RECUPERACION)==="1"}catch{return false}}
let recuperacionPendienteAMR=detectarEnlaceRecuperacionAMR()||marcadorRecuperacionAMR();
let tokenInvitacionAMR=null;
try{const frag=new URLSearchParams(new URL(window.location.href).hash.slice(1));if(frag.get("type")==="invite")tokenInvitacionAMR=frag.get("access_token")}catch{}

let usuarioRecuperacionAMR=null,revisionRecuperacionAMR=0,accionRecuperacionEnCursoAMR=false,solicitudRecuperacionEnCursoAMR=false,ultimoEnvioRecuperacionAMR=0,observadorAuthAMR=false;
function recuperacionBloqueadaAMR(){return recuperacionPendienteAMR||marcadorRecuperacionAMR()}
function bloquearRecuperacionAMR(){
 recuperacionPendienteAMR=true;
 try{localStorage.setItem(AMR_CLAVE_RECUPERACION,"1")}catch{}
}
function limpiarMarcadorRecuperacionAMR(){
 recuperacionPendienteAMR=false;usuarioRecuperacionAMR=null;tokenInvitacionAMR=null;revisionRecuperacionAMR++;
 try{localStorage.removeItem(AMR_CLAVE_RECUPERACION)}catch{}
 // Supabase suele retirar el fragmento tras consumirlo. Retirar únicamente los
 // parámetros de autenticación restantes sin alterar la ruta de la aplicación.
 try{
  const u=new URL(window.location.href),h=new URLSearchParams(u.hash.slice(1));
  if(h.has("access_token")||h.has("refresh_token")||h.has("error_code")||["recovery","invite"].includes(h.get("type")))u.hash="";
  for(const k of ["recuperar","type","code","error","error_code","error_description"])u.searchParams.delete(k);
  window.history.replaceState(null,"",u.pathname+u.search+u.hash);
 }catch{}
}
function accesoElAMR(id){return document.getElementById(id)}
function mostrarPanelAccesoAMR(modo,mensaje="",exito=false){
 for(const [id,view] of [["amrAccesoNormal","login"],["amrSolicitudClave","solicitud"],["amrNuevaClave","recuperacion"]]){
  const el=accesoElAMR(id);if(el)el.hidden=view!==modo;
 }
 const overlay=accesoElAMR("loginOverlay");if(overlay)overlay.style.display="flex";
 const msg=accesoElAMR(modo==="login"?"loginMsg":modo==="solicitud"?"amrSolicitudMsg":"amrRecuperacionMsg");
 if(msg){msg.textContent=mensaje;msg.className=exito?"amr-auth-ok":"error"}
 const form=accesoElAMR("amrFormNuevaClave");if(form)form.hidden=!(modo==="recuperacion"&&usuarioRecuperacionAMR);
}
function presentarRecuperacionAMR(mensaje){
 mostrarPanelAccesoAMR("recuperacion",mensaje??(usuarioRecuperacionAMR?"":"Este enlace ya no está disponible o ha caducado. Vuelve al acceso y solicita uno nuevo."));
}
function borrarCamposRecuperacionAMR(){
 for(const id of ["amrClaveNueva","amrClaveConfirmacion"]){const el=accesoElAMR(id);if(el)el.value=""}
}
function observarAuthAMR(){
 if(observadorAuthAMR||!sb.auth.onAuthStateChange)return;
 observadorAuthAMR=true;
 sb.auth.onAuthStateChange((event,session)=>{
  // No ejecutar llamadas asíncronas de Auth dentro del callback.
  if(event==="PASSWORD_RECOVERY"||(event==="SIGNED_IN"&&tokenInvitacionAMR&&session?.access_token===tokenInvitacionAMR)){
   tokenInvitacionAMR=null;
   bloquearRecuperacionAMR();revisionRecuperacionAMR++;
   usuarioRecuperacionAMR=session?.user?.id&&!session.user.is_anonymous?String(session.user.id):null;
   borrarCamposRecuperacionAMR();limpiarAcceso();presentarRecuperacionAMR();return;
  }
  if(event==="SIGNED_OUT"||event==="USER_DELETED"||
    (event==="SIGNED_IN"&&usuarioClinica&&session?.user?.id!==usuarioClinica.auth_user_id)){
   if(usuarioRecuperacionAMR){usuarioRecuperacionAMR=null;revisionRecuperacionAMR++;borrarCamposRecuperacionAMR()}
   limpiarAcceso();
   if(recuperacionBloqueadaAMR())presentarRecuperacionAMR();
   return;
  }
  if(recuperacionBloqueadaAMR()&&event==="SIGNED_IN"&&usuarioRecuperacionAMR&&session?.user?.id!==usuarioRecuperacionAMR){
   usuarioRecuperacionAMR=null;revisionRecuperacionAMR++;borrarCamposRecuperacionAMR();limpiarAcceso();presentarRecuperacionAMR();
  }
 });
}
function abrirSolicitudRecuperacionAMR(){
 if(recuperacionBloqueadaAMR())return presentarRecuperacionAMR();
 const correo=accesoElAMR("amrEmailRecuperacion");if(correo)correo.value=accesoElAMR("loginEmail")?.value||"";
 const clave=accesoElAMR("loginPassword");if(clave)clave.value="";
 mostrarPanelAccesoAMR("solicitud");correo?.focus?.();
}
function volverAccesoAMR(){
 if(solicitudRecuperacionEnCursoAMR||accionRecuperacionEnCursoAMR)return;
 if(recuperacionBloqueadaAMR())return finalizarRecuperacionAMR();
 borrarCamposRecuperacionAMR();mostrarPanelAccesoAMR("login");
}
async function solicitarRecuperacionAMR(){
 if(recuperacionBloqueadaAMR()||solicitudRecuperacionEnCursoAMR)return;
 const input=accesoElAMR("amrEmailRecuperacion"),email=String(input?.value||"").trim(),btn=accesoElAMR("amrEnviarRecuperacion");
 if(!email||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
  mostrarPanelAccesoAMR("solicitud","Escribe un correo electrónico válido.");return;
 }
 if(ultimoEnvioRecuperacionAMR&&Date.now()-ultimoEnvioRecuperacionAMR<60000){
  mostrarPanelAccesoAMR("solicitud","Espera un minuto antes de solicitar otro enlace.");return;
 }
 solicitudRecuperacionEnCursoAMR=true;if(btn)btn.disabled=true;
 mostrarPanelAccesoAMR("solicitud","Solicitando enlace…");
 try{
  // Misma ruta que el acceso, sin aceptar redirecciones externas suministradas por el usuario.
  const redirect=new URL(window.location.href);redirect.search="";redirect.hash="";
  if(redirect.protocol!=="https:"&&!(redirect.protocol==="http:"&&["localhost","127.0.0.1"].includes(redirect.hostname)))throw Error("Origen no permitido");
  ultimoEnvioRecuperacionAMR=Date.now();
  const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:redirect.href});
  if(recuperacionBloqueadaAMR())return;
  if(error)throw error;
  mostrarPanelAccesoAMR("solicitud","Si existe una cuenta con ese correo, recibirás un enlace. Revisa también el correo no deseado.",true);
 }catch{
  if(!recuperacionBloqueadaAMR())mostrarPanelAccesoAMR("solicitud","Si existe una cuenta con ese correo, revisa tu bandeja de entrada. Si no llega el enlace, espera unos minutos o contacta con administración.");
 }finally{solicitudRecuperacionEnCursoAMR=false;if(btn)btn.disabled=false}
}
function botonesRecuperacionAMR(bloquear){
 for(const id of ["amrGuardarClave","amrCancelarRecuperacion"]){const b=accesoElAMR(id);if(b)b.disabled=bloquear}
}
async function finalizarRecuperacionAMR(cambiada=false){
 if(accionRecuperacionEnCursoAMR)return;
 bloquearRecuperacionAMR();accionRecuperacionEnCursoAMR=true;botonesRecuperacionAMR(true);borrarCamposRecuperacionAMR();
 try{
  const {error}=await sb.auth.signOut({scope:cambiada?"global":"local"});
  if(error)throw error;
  limpiarMarcadorRecuperacionAMR();limpiarAcceso();
  mostrarPanelAccesoAMR("login",cambiada?"Contraseña cambiada. Ya puedes entrar con la nueva contraseña.":"Puedes iniciar sesión o solicitar otro enlace.",true);
 }catch{
  usuarioRecuperacionAMR=null;revisionRecuperacionAMR++;limpiarAcceso();
  presentarRecuperacionAMR(cambiada?"Contraseña cambiada, pero no se pudo cerrar la sesión. Pulsa Volver al acceso para finalizar.":"No se pudo cerrar la sesión. Pulsa Volver al acceso para intentarlo de nuevo.");
 }finally{accionRecuperacionEnCursoAMR=false;botonesRecuperacionAMR(false)}
}
async function guardarNuevaClaveAMR(){
 if(!recuperacionBloqueadaAMR()||!usuarioRecuperacionAMR||accionRecuperacionEnCursoAMR)return;
 const clave=String(accesoElAMR("amrClaveNueva")?.value||""),confirmacion=String(accesoElAMR("amrClaveConfirmacion")?.value||"");
 if(clave.length<12||clave.length>128)return presentarRecuperacionAMR("Usa una contraseña de entre 12 y 128 caracteres.");
 if(clave!==confirmacion)return presentarRecuperacionAMR("Las contraseñas no coinciden.");
 const uid=usuarioRecuperacionAMR,rev=revisionRecuperacionAMR;
 accionRecuperacionEnCursoAMR=true;botonesRecuperacionAMR(true);
 let cambiada=false;
 try{
  const {data,error}=await sb.auth.getUser();
  if(rev!==revisionRecuperacionAMR||uid!==usuarioRecuperacionAMR)return;
  if(error||data?.user?.id!==uid||data.user.is_anonymous){
   usuarioRecuperacionAMR=null;borrarCamposRecuperacionAMR();presentarRecuperacionAMR("Enlace caducado o sesión no válida. Solicita otro enlace.");return;
  }
  const resultado=await sb.auth.updateUser({password:clave});
  if(rev!==revisionRecuperacionAMR||uid!==usuarioRecuperacionAMR)return;
  if(resultado.error){presentarRecuperacionAMR("No se pudo cambiar la contraseña. Elige otra contraseña o solicita un nuevo enlace si ha caducado.");return}
  if(resultado.data?.user?.id!==uid){usuarioRecuperacionAMR=null;borrarCamposRecuperacionAMR();presentarRecuperacionAMR("No se pudo confirmar el cambio. Vuelve al acceso.");return;}
  cambiada=true;usuarioRecuperacionAMR=null;borrarCamposRecuperacionAMR();
 }catch{
  if(rev===revisionRecuperacionAMR)presentarRecuperacionAMR("No se pudo cambiar la contraseña. Comprueba la conexión o solicita un nuevo enlace.");
 }finally{accionRecuperacionEnCursoAMR=false;botonesRecuperacionAMR(false)}
 if(cambiada)await finalizarRecuperacionAMR(true);
}

if(recuperacionPendienteAMR)bloquearRecuperacionAMR();
const sb=supabase.createClient(SUPABASE_URL,SUPABASE_KEY);

let pacientes=[], citas=[], consentimientos=[], firmasSesiones=[], historias=[], facturas=[];
let clinicaActiva=null, usuarioClinica=null;
let usuariosClinica=[];
let logsSistema=[];
let weekOffset=0, selectedDate=localISO(new Date()), selectedPacienteId=null;

const legalDocs={
 rgpd:["Protección de datos RGPD","El paciente autoriza el tratamiento de sus datos personales y sanitarios para prestación de fisioterapia, gestión de citas, historia clínica, facturación y comunicaciones necesarias. Podrá ejercer sus derechos conforme al RGPD y LOPDGDD."],
 fisio:["Consentimiento informado de fisioterapia","El paciente declara haber sido informado de objetivos, beneficios, alternativas y riesgos del tratamiento fisioterapéutico, como molestias transitorias, agujetas, hematomas leves, mareo o aumento temporal del dolor."],
 whatsapp:["Autorización WhatsApp","El paciente autoriza comunicaciones por WhatsApp, teléfono, SMS o email para recordatorios de citas, cambios de agenda, justificantes, facturas e indicaciones relacionadas con el tratamiento."],
 puncion:["Consentimiento específico de punción seca","La punción seca es una técnica invasiva con aguja estéril. Puede producir dolor, hematoma, pequeño sangrado, inflamación local, mareo o cansancio temporal."],
 ondas:["Consentimiento para ondas de choque","Las ondas de choque pueden producir dolor local, enrojecimiento, hematoma o aumento temporal de síntomas durante 24-72 horas. El paciente declara haber sido informado."],
 sesion:["Firma de sesión","El paciente confirma haber recibido la sesión indicada y firma su asistencia y conformidad con la prestación del servicio."]
};

function localISO(d){const x=new Date(d);return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}`}
function addDays(d,n){const x=new Date(d);x.setDate(x.getDate()+n);return x}
function monday(d){const x=new Date(d);const day=x.getDay();x.setDate(x.getDate()-day+(day===0?-6:1));x.setHours(0,0,0,0);return x}
function paciente(id){return pacientes.find(p=>p.id==id)||{}}
function eur(n){return `${Number(n||0).toFixed(2)} €`}

async function init(){
 observarAuthAMR();
 if(recuperacionBloqueadaAMR()){
  bloquearRecuperacionAMR();limpiarAcceso();presentarRecuperacionAMR(usuarioRecuperacionAMR?"":"Comprobando enlace de recuperación…");
  // Await initialization without loading any clinic tables. A verified
  // PASSWORD_RECOVERY event, not an ordinary session, enables the form.
  try{if(sb.auth.getSession)await sb.auth.getSession()}catch{}
  if(!usuarioRecuperacionAMR)presentarRecuperacionAMR();
 }else await checkLogin();
 setTimeout(setupFirma,500);renderLegalDoc();
}
document.addEventListener("DOMContentLoaded",init); document.addEventListener("DOMContentLoaded",()=>{ const history=document.getElementById("legalHistory"); if(!history)return; const panel=document.createElement("details"); panel.style.cssText="margin:20px 0;padding:16px;border:1px solid #8da99e;border-radius:12px"; panel.innerHTML='<summary style="cursor:pointer;font-weight:700">Ficha ficticia AMR-DEMO-001 · Consentimientos online</summary><p>Solo simulación. No introducir datos ni firmas de pacientes reales.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" data-demo="create">Generar enlace (3 documentos)</button><button type="button" data-demo="refresh">Actualizar historial</button></div><label style="display:block;margin-top:12px">Enlace de prueba (24 horas, un uso)<input data-demo="link" readonly style="width:100%;margin:6px 0" placeholder="Genera una invitación"></label><button type="button" data-demo="open">Abrir simulación</button> <button type="button" data-demo="copy">Copiar enlace</button><p class="list" data-demo="status" role="status"></p><div class="list" data-demo="history"></div>'; history.after(panel); {const video=document.createElement("details");video.style.cssText="margin:20px 0;padding:16px;border:1px solid #8da99e;border-radius:12px";video.innerHTML='<summary style="cursor:pointer;font-weight:700">Videoconsulta AMR · Prueba ficticia</summary><p>Paciente AMR-DEMO-001. Sin datos clínicos reales. Crea una reunión individual en Google Meet y copia su enlace aquí.</p><button type="button" data-video="meet">Abrir Google Meet</button><label style="display:block;margin-top:12px">Enlace individual de Meet<input data-video="url" type="url" autocomplete="off" spellcheck="false" maxlength="160" placeholder="https://meet.google.com/abc-defg-hij" style="width:100%;margin:6px 0"></label><div style="display:flex;flex-wrap:wrap;gap:12px"><label>Fecha (opcional)<input data-video="day" type="date"></label><label>Hora (opcional)<input data-video="time" type="time"></label></div><div style="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0"><button data-video="prepare" type="button">Preparar invitación</button><button data-video="join" type="button">Entrar en sala</button><button data-video="copy" type="button">Copiar invitación</button><button data-video="clear" type="button">Limpiar</button></div><label>Invitación para el dispositivo de prueba<textarea data-video="message" readonly rows="6" style="width:100%;margin:6px 0"></textarea></label><p class="list" data-video="status" role="status"></p><p>En Meet: comprueba cámara y micrófono, habilita el control de acceso y admite únicamente a la persona de prueba. No grabes ni compartas información de pacientes. La sala y su acceso los gestiona Google Meet; AMR no envía ni guarda esta invitación.</p>';panel.after(video);const v=k=>video.querySelector('[data-video="'+k+'"]');let preparedEpoch=-1;const permitted=()=>!!clinicaActiva?.id&&["admin","fisio"].includes(rolActual())&&puedeVerSeccion("legal");function clean(raw){try{const u=new URL(raw.trim());if(u.protocol!=="https:"||u.hostname!=="meet.google.com"||u.port||u.username||u.password||!/^\/[a-z]{3}-[a-z]{4}-[a-z]{3}\/?$/i.test(u.pathname))return "";return "https://meet.google.com"+u.pathname.replace(/\/$/,"").toLowerCase();}catch{return "";}}function invalidate(){preparedEpoch=-1;v("message").value="";v("status").textContent="";}for(const k of ["url","day","time"])v(k).addEventListener("input",invalidate);function valid(){return permitted()&&preparedEpoch===accessEpoch&&!!v("message").value&&!!clean(v("url").value);}v("meet").onclick=()=>{if(permitted())window.open("https://meet.google.com/","_blank","noopener,noreferrer");else v("status").textContent="Acceso profesional requerido.";};v("prepare").onclick=()=>{invalidate();if(!permitted()){v("status").textContent="Acceso profesional requerido.";return;}const url=clean(v("url").value),day=v("day").value,time=v("time").value;if(!url){v("status").textContent="Introduce un enlace individual válido de Google Meet.";v("url").focus();return;}const when=[day?day.split("-").reverse().join("/"):"",time?time+" (hora peninsular española)":""] .filter(Boolean).join(" · ");v("url").value=url;v("message").value=["AMR Fisioterapia · Videoconsulta de prueba","Paciente ficticio AMR-DEMO-001. No es una cita clínica real.",when?"Horario: "+when:"","Enlace: "+url,"Comprueba cámara y micrófono. No compartas datos de salud."].filter(Boolean).join("\n");preparedEpoch=accessEpoch;v("status").textContent="Invitación preparada. No se ha enviado.";};v("join").onclick=()=>{if(valid())window.open(clean(v("url").value),"_blank","noopener,noreferrer");else v("status").textContent="Prepara primero una invitación de prueba.";};v("copy").onclick=async()=>{if(!valid()){v("status").textContent="Prepara primero una invitación de prueba.";return;}const epoch=accessEpoch;try{await navigator.clipboard.writeText(v("message").value);if(epoch===accessEpoch)v("status").textContent="Invitación copiada. Compártela solo con la persona de prueba.";}catch{if(epoch===accessEpoch){v("message").focus();v("message").select();v("status").textContent="Selecciona y copia el mensaje manualmente.";}}};v("clear").onclick=()=>{for(const k of ["url","day","time"])v(k).value="";invalidate();v("status").textContent="Datos de prueba limpiados.";};}  const q=k=>panel.querySelector('[data-demo="'+k+'"]'); const base="https://amr-fisioterapia-rehabilitacion.amartiromero.chatgpt.site/invitaciones-piloto.html#token="; let busy=false; const allowed=()=>!!clinicaActiva?.id&&["admin","fisio"].includes(rolActual())&&puedeVerSeccion("legal"); async function call(action,extra={}){ const epoch=accessEpoch,uid=usuarioClinica?.auth_user_id; if(!allowed()||!uid)throw Error("Acceso profesional requerido"); const {data,error}=await sb.auth.getSession(); if(error||data?.session?.user?.id!==uid||epoch!==accessEpoch||!allowed())throw Error("La sesión ha cambiado"); const r=await fetch(SUPABASE_URL+"/functions/v1/amr-consentimientos-piloto",{method:"POST",headers:{apikey:SUPABASE_KEY,Authorization:"Bearer "+data.session.access_token,"Content-Type":"application/json"},body:JSON.stringify({action,...extra}),cache:"no-store"}); const result=await r.json(); if(epoch!==accessEpoch||!allowed()||usuarioClinica?.auth_user_id!==uid)throw Error("La sesión ha cambiado"); if(!r.ok)throw Error(result.error||"No se pudo completar la prueba"); return result; } const fmt=x=>x?new Date(x).toLocaleString("es-ES",{timeZone:"Europe/Madrid"}):"—"; const labels={completo:"Los 3 documentos",privacidad:"Protección de datos",online:"Consulta online",whatsapp:"WhatsApp"}; async function refresh(){ const d=await call("list"); const box=q("history"); box.replaceChildren(); if(!d.items?.length){box.textContent="Sin invitaciones de prueba.";return;} for(const item of d.items){const row=document.createElement("div");row.className="item";const p=document.createElement("p");p.textContent=(labels[item.tipo]||"Documento")+" · "+(item.verificado?"Verificado":item.firmado?"Firmado (simulado)":Date.parse(item.caduca)<=Date.now()?"Caducado":"Pendiente")+" · Creado: "+fmt(item.creado)+" · Firmado: "+fmt(item.firmado);row.append(p);if(item.respuestas){const s=document.createElement("p");s.textContent="Privacidad: "+item.respuestas.privacidad+" · Online: "+item.respuestas.online+" · WhatsApp: "+item.respuestas.whatsapp;row.append(s);}if(item.firmado&&!item.verificado){const b=document.createElement("button");b.type="button";b.textContent="Verificar prueba";b.onclick=()=>{if(confirm("¿Marcar como verificado solo este registro ficticio?"))run(async()=>{await call("verify",{id:item.id,confirmed:true});await refresh();q("status").textContent="Registro ficticio verificado.";});};row.append(b);}if(item.firmado){const pdf=document.createElement("button");pdf.type="button";pdf.textContent="Descargar PDF de prueba";pdf.onclick=()=>run(async()=>{const epoch=accessEpoch;const data=await call("list");const saved=data.items?.find(x=>x.id===item.id&&x.paciente_demo==="AMR-DEMO-001"&&x.firmado&&x.firma_demo==="SIMBOLO-DE-PRUEBA");if(!saved)throw Error("Registro ficticio no disponible");const docs={privacidad:["Información de protección de datos","Modelo ficticio. Se informa sobre la gestión de citas, atención asistencial e historia clínica. No se recogen datos reales en esta prueba."],online:["Consentimiento informado de fisioterapia online","Modelo ficticio. La consulta a distancia tiene limitaciones y el profesional determinará si procede atención presencial. Esta prueba no constituye asistencia."],whatsapp:["Autorización voluntaria de comunicación por WhatsApp","Modelo ficticio. Simulación de autorización de avisos administrativos. No se enviará información clínica ni se registrará ninguna autorización real."]};const keys=saved.tipo==="completo"?["privacidad","online","whatsapp"]:[saved.tipo];if(keys.some(k=>!Object.prototype.hasOwnProperty.call(docs,k)))throw Error("Tipo de documento no disponible");if(saved.tipo==="completo"&&(saved.respuestas?.privacidad!=="firmado"||saved.respuestas?.online!=="firmado"||!["aceptado","rechazado"].includes(saved.respuestas?.whatsapp)))throw Error("Respuestas de prueba no disponibles");let logo=null;const logoSrc=window.AMR_LOGO;if(typeof logoSrc==="string"&&/^data:image\/jpeg;base64,/.test(logoSrc)){try{logo=new Image();logo.src=logoSrc;await logo.decode();}catch{logo=null;}}const pages=[];for(const [n,k] of keys.entries()){const c=document.createElement("canvas");c.width=1240;c.height=1754;const g=c.getContext("2d");if(!g)throw Error("No se pudo generar el PDF");g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);g.fillStyle="#194d43";g.fillRect(0,0,1240,22);if(logo?.naturalWidth){const f=Math.min(170/logo.naturalWidth,150/logo.naturalHeight);g.drawImage(logo,90,75,logo.naturalWidth*f,logo.naturalHeight*f);}const left=logo?290:90;g.fillStyle="#194d43";g.font="bold 44px Arial";g.fillText("AMR Clínicas de Fisioterapia",left,133);g.font="28px Arial";g.fillStyle="#5c6e69";g.fillText("Consentimientos online · Entorno piloto",left,180);g.fillStyle="#f6e5d4";g.fillRect(90,255,1060,85);g.fillStyle="#8b3c18";g.font="bold 32px Arial";g.fillText("DOCUMENTO FICTICIO — SIN VALIDEZ LEGAL",115,309);let y=410;function line(t,font,color,step=47){g.font=font;g.fillStyle=color;let row="";for(const word of String(t).split(" ")){const test=row?row+" "+word:word;if(row&&g.measureText(test).width>1040){g.fillText(row,90,y);y+=step;row=word;}else row=test;}if(row){g.fillText(row,90,y);y+=step;}}line(docs[k][0],"bold 47px Arial","#194d43",60);y+=35;line("Paciente ficticio: AMR-DEMO-001","bold 33px Arial","#243b35");line("Versión registrada: "+String(saved.version),"30px Arial","#243b35");line("Identificador de invitación: "+saved.id,"27px Arial","#243b35");y+=25;line(docs[k][1],"34px Arial","#263b35",52);y+=45;const result=k==="whatsapp"&&saved.tipo==="completo"?(saved.respuestas.whatsapp==="aceptado"?"Autorización aceptada (simulación)":"Autorización rechazada (simulación)"):"Aceptación firmada (simulación)";line("Resultado: "+result,"bold 34px Arial","#194d43",50);line("Firma: "+fmt(saved.firmado)+" (Europe/Madrid)","30px Arial","#243b35");line("Verificación: "+(saved.verificado?fmt(saved.verificado)+" (Europe/Madrid), simulada":"Pendiente"),"30px Arial","#243b35");y+=35;line("Símbolo registrado: SIMBOLO-DE-PRUEBA","bold 30px Arial","#243b35");y+=25;line("Este justificante no acredita identidad ni consentimiento real. No debe incorporarse a historias clínicas reales.","29px Arial","#8b3c18",44);g.fillStyle="#194d43";g.fillRect(90,1590,1060,3);g.font="27px Arial";g.fillText("AMR · SOLO PRUEBAS",90,1645);g.textAlign="right";g.fillText("Página "+(n+1)+" de "+keys.length,1150,1645);const img=c.toDataURL("image/jpeg",.88).split(",")[1];if(!img)throw Error("No se pudo generar una página");pages.push(Uint8Array.from(atob(img),v=>v.charCodeAt(0)));}const enc=new TextEncoder(),parts=[],offsets=[0];let bytes=0;function add(v){const a=typeof v==="string"?enc.encode(v):v;parts.push(a);bytes+=a.length;}function obj(id,body,stream){offsets[id]=bytes;add(id+" 0 obj\n"+body);if(stream){add("\nstream\n");add(stream);add("\nendstream");}add("\nendobj\n");}add("%PDF-1.4\n");obj(1,"<< /Type /Catalog /Pages 2 0 R >>");obj(2,"<< /Type /Pages /Count "+pages.length+" /Kids ["+pages.map((_,n)=>(3+n*3)+" 0 R").join(" ")+"] >>");for(const [n,jpg] of pages.entries()){const id=3+n*3;obj(id,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 "+(id+1)+" 0 R >> >> /Contents "+(id+2)+" 0 R >>");obj(id+1,"<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+jpg.length+" >>",jpg);const commands=enc.encode("q 595 0 0 842 0 0 cm /Im0 Do Q");obj(id+2,"<< /Length "+commands.length+" >>",commands);}const xref=bytes;add("xref\n0 "+offsets.length+"\n0000000000 65535 f \n"+offsets.slice(1).map(x=>String(x).padStart(10,"0")+" 00000 n \n").join("")+"trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");if(epoch!==accessEpoch||!allowed())throw Error("La sesión ha cambiado");const url=URL.createObjectURL(new Blob(parts,{type:"application/pdf"}));const link=document.createElement("a");link.href=url;link.download="AMR-DEMO-001-"+saved.tipo+"-"+saved.id+".pdf";document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);q("status").textContent="PDF ficticio generado. Comprueba tus descargas.";});row.append(pdf);}box.append(row);} } async function run(fn){if(busy)return;const epoch=accessEpoch;busy=true;panel.querySelectorAll("button").forEach(b=>b.disabled=true);try{if(!allowed())throw Error("Acceso profesional requerido");q("status").textContent="Procesando…";await fn();}catch(e){if(epoch===accessEpoch)q("status").textContent=e.message||"Error en la prueba";}finally{busy=false;panel.querySelectorAll("button").forEach(b=>b.disabled=false);}} q("create").onclick=()=>run(async()=>{q("link").value="";const d=await call("create",{tipo:"completo"});if(!/^[a-f0-9]{64}$/.test(d.token))throw Error("Enlace no válido");q("link").value=base+d.token;q("status").textContent="Invitación ficticia creada. Abre o copia el enlace ahora.";await refresh();});q("refresh").onclick=()=>run(async()=>{await refresh();q("status").textContent="Historial actualizado.";});function currentLink(){const v=q("link").value;return allowed()&&v.startsWith(base)&&/^[a-f0-9]{64}$/.test(v.slice(base.length))?v:"";}q("open").onclick=()=>{const v=currentLink();if(v)window.open(v,"_blank","noopener,noreferrer");else q("status").textContent="Genera primero una invitación ficticia.";};q("copy").onclick=async()=>{const v=currentLink(),epoch=accessEpoch;if(!v){q("status").textContent="Genera primero una invitación ficticia.";return;}try{await navigator.clipboard.writeText(v);if(epoch===accessEpoch)q("status").textContent="Enlace copiado.";}catch{if(epoch===accessEpoch){q("link").select();q("status").textContent="Copia manualmente el enlace seleccionado.";}}}; });
async function checkLogin(){
 if(recuperacionBloqueadaAMR()){limpiarAcceso();presentarRecuperacionAMR();return false}
 try{await loadCloud();if(recuperacionBloqueadaAMR()){limpiarAcceso();presentarRecuperacionAMR();return false}document.getElementById("loginOverlay").style.display="none";return true;}
 catch(e){limpiarAcceso();if(recuperacionBloqueadaAMR())presentarRecuperacionAMR();else loginMsg.textContent=e.message;return false;}
}
async function login(){
 if(recuperacionBloqueadaAMR())return presentarRecuperacionAMR();
 loginMsg.textContent="";loginMsg.className="error";
 try{
   const {error}=await sb.auth.signInWithPassword({email:loginEmail.value.trim(),password:loginPassword.value});
   loginPassword.value="";
   if(error)throw error;
   await checkLogin();
 }catch(e){limpiarAcceso();loginMsg.textContent=e.message;}
}
async function logout(){
 limpiarAcceso();
 try{const {error}=await sb.auth.signOut();if(error)throw error;}
 catch(e){loginMsg.textContent="No se pudo cerrar la sesión en el servidor. Vuelve a intentarlo: "+e.message;}
}
async function loadCloud(){
 try{await asegurarClinicaActiva();}catch(e){limpiarAcceso();throw e;}
 const epoch=accessEpoch, id=clinicaId(), rol=rolActual();
 const empty=()=>Promise.resolve({data:[],error:null});
 const scoped=table=>sb.from(table).select("*").eq("clinica_id",id);
 const clinical=["admin","fisio","supervisor"].includes(rol);
 const [p,c,co,fs,h,f,u,l,t,fe,bl]=await Promise.all([
   rol==="recepcion"?sb.rpc("amr_recepcion_pacientes",{p_clinica_id:id,p_accion:"listar"}):scoped("pacientes").order("id"),
   rol==="recepcion"?sb.rpc("amr_recepcion_citas",{p_clinica_id:id,p_accion:"listar"}):scoped("citas").order("fecha"),
   clinical?scoped("consentimientos").order("created_at",{ascending:false}):empty(),
   clinical?scoped("firmas_sesiones").order("created_at",{ascending:false}):empty(),
   clinical?scoped("historias_clinicas").order("updated_at",{ascending:false}):empty(),
   ["admin","recepcion","supervisor"].includes(rol)?scoped("facturas").order("id",{ascending:false}):empty(),
   rol==="admin"?scoped("usuarios_clinica").order("id"):empty(),
   ["admin","supervisor"].includes(rol)?scoped("logs_sistema").order("created_at",{ascending:false}).limit(150):empty(),
   clinical?scoped("tratamientos_mutua").order("id",{ascending:false}):empty(),
   sb.from("festivos_oficiales").select("fecha,ambito,nombre").order("fecha"),
   scoped("agenda_bloqueos").eq("activo",true).order("fecha")
 ]);
 if(epoch!==accessEpoch||recuperacionBloqueadaAMR())throw new Error("La sesión ha cambiado.");
 for(const [label,result] of [["pacientes",p],["citas",c],["consentimientos",co],["firmas",fs],["historias",h],["facturas",f],["usuarios",u],["actividad",l],["expedientes",t]]){
   if(result.error){limpiarAcceso();throw new Error("Error cargando "+label+": "+result.error.message);}
 }
 pacientes=p.data||[];citas=c.data||[];consentimientos=co.data||[];firmasSesiones=fs.data||[];historias=h.data||[];facturas=f.data||[];
 usuariosClinica=u.data||[];logsSistema=l.data||[];tratamientosMutua=t.data||[];
 limpiarPanelCobrosAMR();limpiarCentroMutuaAMR();limpiarCierreDiarioAMR();limpiarRevisionAsistenciaAMR();limpiarDocsAMR();limpiarGastosAMR();
 festivosCargados=!fe.error;bloqueosCargados=!bl.error;festivosOficiales=fe.error?[]:(fe.data||[]);bloqueosAgenda=bl.error?[]:(bl.data||[]);
 selectedPacienteId=pacientes.some(p=>p.id==selectedPacienteId&&!p.archivado_at)?selectedPacienteId:(pacientes.find(p=>!p.archivado_at)?.id||null);
 render();aplicarPermisosVisuales();renderUsuariosClinica();renderLogsSistema();
 if(!document.querySelector(".section.active"))document.getElementById("dashboard")?.classList.add("active");
}
function showSection(id, btn, tabContabilidad){
 if(id==="whatsappPro"){abrirWaFichaDesdeNavegacionAMR();return}
 if(!puedeVerSeccion(id))return;
 if(id==="contabilidad"||id==="gastosSec"||id==="facturas"){
  tabContabilidad=id==="gastosSec"?"gastos":id==="contabilidad"?(tabContabilidad||contabilidadTabAMR):(tabContabilidad||"facturas");
  id="facturas";btn=document.getElementById("amrContabilidadNav")||btn;
 }else if(id==="historia"||id==="legal"){
  btn=[...document.querySelectorAll("nav button")].find(b=>(b.getAttribute("onclick")||"").includes("showSection('pacientes'"))||btn;
 }
 document.querySelectorAll(".section").forEach(s=>s.classList.remove("active"));
 document.getElementById(id)?.classList.add("active");
 document.querySelectorAll("nav button").forEach(b=>b.classList.remove("active"));
 if(!btn)btn=[...document.querySelectorAll("nav button")].find(b=>(b.getAttribute("onclick")||"").includes("showSection('"+id+"'"));
 btn?.classList?.add("active");
 render();
 if(id==="facturas")seleccionarContabilidadAMR(tabContabilidad||"facturas");
 if(id==="pacientes"&&document.getElementById("amrFichaClinica"))abrirFichaClinicaAMR(document.getElementById("pacienteId")?.value);
 if(id==="legal"){setTimeout(setupFirma,250);setTimeout(setupFirma,700);}
}

function render(){
 initResumenMensual();initPanelCobrosAMR();initCentroMutuaAMR();initCierreDiarioAMR();initRevisionAsistenciaAMR();initDocsAMR();initGastosAMR();initContabilidadAMR();initCobrosAgenda();actualizarCobrosAgenda();initQuitarCita();actualizarQuitarCita();initAgendaBloqueos();renderBloqueosAgenda();initMutuaUI();renderMutuaPaciente();initAnamnesisAMR();initFichaClinicaAMR();
 renderSesionesPaciente(document.getElementById("pacienteId")?.value);
 fillSelects(); renderDashboard(); renderCalendar(); renderToday(); renderCitas(); renderPacientes(); renderLegalHistory(); loadHistoriaToForm(); renderFacturas();
}
function fillSelects(){
 ["citaPaciente","histPaciente","legalPaciente","facPaciente"].forEach(id=>{const el=document.getElementById(id);if(!el)return;const old=el.value;
  const pacienteCita=citaEditId?citas.find(c=>c.id==citaEditId)?.paciente_id:null;
  const disponibles=pacientes.filter(p=>id!=="citaPaciente"||!p.archivado_at||p.id==pacienteCita);
  const opts=disponibles.map(p=>`<option value="${Number(p.id)}">${escapeFactura(p.nombre)}${p.archivado_at?" (archivado)":""}</option>`).join("");
  el.innerHTML='<option value="">Seleccionar paciente</option>'+opts;
  const elegido=old||selectedPacienteId;el.value=disponibles.some(p=>p.id==elegido)?String(elegido):"";
 });
 if(!citaFecha.value)citaFecha.value=selectedDate;
}
function renderDashboard(){
 const today=localISO(new Date());
 const weekDays=[0,1,2,3,4,5,6].map(i=>localISO(addDays(monday(new Date()),i)));
 kpiHoy.textContent=citas.filter(c=>c.estado!=="Cancelada"&&c.fecha===today).length;
 kpiPacientes.textContent=pacientes.filter(p=>!p.archivado_at).length;
 kpiIngresos.textContent=eur(citas.filter(c=>c.estado!=="Cancelada"&&weekDays.includes(c.fecha)).reduce((a,c)=>a+Number(c.precio||0),0));
 kpiFirmas.textContent=consentimientos.length+firmasSesiones.length;
}
function prevWeek(){weekOffset--;renderCalendar()}
function nextWeek(){weekOffset++;renderCalendar()}
function goToday(){weekOffset=0;selectedDate=localISO(new Date());renderCalendar();renderToday()}
/* ===== Festivos oficiales y cierres ===== */
function horaAgenda(h){return String(h||"").slice(0,5)}
function festivosDia(iso){const m=clinicaActiva?.municipio_festivos;return festivosOficiales.filter(f=>f.fecha===iso&&(f.ambito==="andalucia"||f.ambito===m))}
function anioFestivosCompleto(ano){const m=clinicaActiva?.municipio_festivos;const f=festivosOficiales.filter(x=>x.fecha.slice(0,4)===String(ano));return !!m&&f.filter(x=>x.ambito==="andalucia").length===12&&(m==="andalucia"||f.filter(x=>x.ambito===m).length===2)}
function bloqueosDia(iso){return bloqueosAgenda.filter(b=>b.activo&&b.fecha===iso)}
function bloqueoHora(iso,h){const hora=horaAgenda(h);return bloqueosDia(iso).find(b=>!b.desde||(hora>=horaAgenda(b.desde)&&hora<horaAgenda(b.hasta)))}
function bloqueoCelda(iso,h){const fin=String(Number(h.slice(0,2))+1).padStart(2,"0")+":00";return bloqueosDia(iso).find(b=>!b.desde||(horaAgenda(b.desde)<fin&&horaAgenda(b.hasta)>h))}
function puedeCerrarAgenda(){return ["admin","fisio"].includes(rolActual())}
function etiquetaBloqueo(b){return b.desde?horaAgenda(b.desde)+"–"+horaAgenda(b.hasta):"Día completo"}
function initAgendaBloqueos(){
 const agenda=document.getElementById("agenda");if(!agenda||document.getElementById("amrCierresAgenda"))return;
 const calendar=document.createElement("div");calendar.className="card";calendar.style.marginBottom="16px";
 calendar.innerHTML='<div class="cardHead"><h2>Calendario semanal</h2><div class="row"><button type="button" class="btn light" onclick="prevWeek()">←</button><b id="amrAgendaWeek"></b><button type="button" class="btn light" onclick="nextWeek()">→</button><button type="button" class="btn ghost" onclick="goToday()">Hoy</button><button type="button" class="btn light" onclick="abrirBloqueoAgenda()">Cerrar día / horas</button></div></div><div class="calendarWrap"><div id="amrAgendaCalendar" class="calendar"></div></div>';
 const panel=document.createElement("details");panel.id="amrCierresAgenda";panel.className="card";panel.style.marginBottom="16px";
 panel.innerHTML='<summary style="cursor:pointer;font-weight:700">Festivos y cierres de agenda</summary><div id="amrBloqueosContenido" style="margin-top:12px"></div>';
 agenda.prepend(calendar,panel);
 const top=document.getElementById("weekLabel")?.parentElement;
 if(top){const btn=document.createElement("button");btn.type="button";btn.className="btn light";btn.textContent="Cierres";btn.onclick=()=>abrirBloqueoAgenda();top.appendChild(btn)}
}
function actualizarModoBloqueo(){const el=document.getElementById("amrCierreHoras");if(el)el.hidden=document.getElementById("amrCierreModo")?.value!=="horas"}
function abrirBloqueoAgenda(iso=selectedDate){
 if(!puedeVerSeccion("agenda"))return;
 showSection("agenda");const panel=document.getElementById("amrCierresAgenda");if(!panel)return;
 panel.open=true;const el=document.getElementById("amrCierreFecha");if(el)el.value=iso||localISO(new Date());
 panel.scrollIntoView({block:"start",behavior:"smooth"});
}
function abrirCeldaAgenda(iso,h){
 if(bloqueoHora(iso,h)){abrirBloqueoAgenda(iso);return}
 newCita(iso,h);
}
function renderBloqueosAgenda(){
 const panel=document.getElementById("amrCierresAgenda"),box=document.getElementById("amrBloqueosContenido");if(!panel||!box)return;
 panel.hidden=!clinicaActiva;if(!clinicaActiva){box.replaceChildren();return}
 const oldFecha=document.getElementById("amrCierreFecha")?.value||selectedDate||localISO(new Date());
 const oldModo=document.getElementById("amrCierreModo")?.value||"dia";
 const oldDesde=document.getElementById("amrCierreDesde")?.value||"09:00",oldHasta=document.getElementById("amrCierreHasta")?.value||"13:00";
 const oldMotivo=document.getElementById("amrCierreMotivo")?.value||"";
 const municipios={padul:"Padul",lanjaron:"Lanjarón",granada:"Granada capital",andalucia:"Andalucía (sin fiestas locales)"};
 const m=clinicaActiva.municipio_festivos;
 const years=[...new Set(festivosOficiales.map(f=>f.fecha.slice(0,4)))].filter(anioFestivosCompleto).sort();
 let out='<p>Calendario laboral: <strong>'+escapeFactura(municipios[m]||"Sin configurar")+'</strong>'+(years.length?' · '+years.join(", "):'')+'. Las series de Fraternidad omiten festivos y cierres.</p>';
 if(!festivosCargados||!bloqueosCargados)out+='<p role="alert" style="color:#a12727">No se han podido cargar todos los festivos o cierres. Actualiza la página antes de agendar.</p>';
 if(esAdmin())out+='<div class="row"><label for="amrMunicipioFestivos">Municipio</label><select id="amrMunicipioFestivos"><option value="">Seleccionar</option>'+Object.entries(municipios).map(([v,n])=>'<option value="'+v+'" '+(m===v?'selected':'')+'>'+n+'</option>').join("")+'</select><button type="button" class="btn light" onclick="guardarMunicipioFestivos()">Guardar municipio</button></div>';
 if(puedeCerrarAgenda())out+='<div class="form" style="margin-top:12px"><label for="amrCierreFecha">Fecha</label><input id="amrCierreFecha" type="date"><label for="amrCierreModo">Cerrar</label><select id="amrCierreModo" onchange="actualizarModoBloqueo()"><option value="dia">Día completo</option><option value="horas">Tramo horario</option></select><div id="amrCierreHoras" hidden><div class="row"><label>Desde <input id="amrCierreDesde" type="time"></label><label>Hasta <input id="amrCierreHasta" type="time"></label></div></div><label for="amrCierreMotivo">Motivo (opcional)</label><input id="amrCierreMotivo" maxlength="100" placeholder="Vacaciones, consulta cerrada…"><button type="button" class="btn" onclick="guardarBloqueoAgenda()" '+(!bloqueosCargados?'disabled':'')+'>Cerrar agenda</button></div>';
 const activos=[...bloqueosAgenda].filter(b=>b.activo).sort((a,b)=>(a.fecha+(a.desde||"")).localeCompare(b.fecha+(b.desde||"")));
 out+='<h3 style="margin-top:18px">Cierres activos ('+activos.length+')</h3><div class="list">'+(activos.map(b=>'<div class="item"><b>'+escapeFactura(fechaFactura(b.fecha))+' · '+escapeFactura(etiquetaBloqueo(b))+'</b><p>'+escapeFactura(b.motivo)+'</p>'+(puedeCerrarAgenda()?'<button type="button" class="btn light" onclick="reabrirBloqueoAgenda('+Number(b.id)+')">Reabrir</button>':'')+'</div>').join("")||'<p>No hay cierres manuales.</p>')+'</div>';
 box.innerHTML=out;
 if(puedeCerrarAgenda()){document.getElementById("amrCierreFecha").value=oldFecha;document.getElementById("amrCierreModo").value=oldModo;document.getElementById("amrCierreDesde").value=oldDesde;document.getElementById("amrCierreHasta").value=oldHasta;document.getElementById("amrCierreMotivo").value=oldMotivo;actualizarModoBloqueo()}
}
async function guardarMunicipioFestivos(){
 if(!esAdmin()||guardandoBloqueo)return;const m=document.getElementById("amrMunicipioFestivos")?.value;
 if(!["padul","lanjaron","granada","andalucia"].includes(m))return alert("Selecciona municipio.");
 if(m===clinicaActiva?.municipio_festivos)return;
 if(!confirm("¿Cambiar el municipio de festivos para esta agenda? Las citas existentes no cambian."))return;
 const epoch=accessEpoch;guardandoBloqueo=true;
 try{const r=await sb.from("clinicas").update({municipio_festivos:m}).eq("id",clinicaId()).select("id").single();if(r.error)throw r.error;if(epoch===accessEpoch){await loadCloud();alert("Calendario laboral actualizado.")}}catch(e){if(epoch===accessEpoch)alert("No se pudo actualizar: "+e.message)}finally{guardandoBloqueo=false}
}
async function guardarBloqueoAgenda(){
 if(!puedeCerrarAgenda()||guardandoBloqueo||!bloqueosCargados)return;
 const v=id=>document.getElementById(id)?.value||"";
 const fecha=v("amrCierreFecha"),horas=v("amrCierreModo")==="horas",desde=horas?v("amrCierreDesde"):null,hasta=horas?v("amrCierreHasta"):null,motivo=v("amrCierreMotivo").trim()||"Cierre de agenda";
 if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha)||Number.isNaN(Date.parse(fecha+"T12:00:00"))||localISO(new Date(fecha+"T12:00:00"))!==fecha)return alert("Indica una fecha válida.");
 if(horas&&(!/^([01]\d|2[0-3]):[0-5]\d$/.test(desde)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(hasta)||desde>=hasta))return alert("La hora de fin debe ser posterior a la de inicio.");
 if(bloqueosDia(fecha).some(b=>!b.desde||!desde||(desde<horaAgenda(b.hasta)&&hasta>horaAgenda(b.desde))))return alert("Ya existe un cierre que coincide con ese tramo.");
 const afectadas=citas.filter(c=>c.fecha===fecha&&c.estado!=="Cancelada"&&(!desde||(horaAgenda(c.hora)>=desde&&horaAgenda(c.hora)<hasta))).length;
 if(!confirm("¿Cerrar "+fechaFactura(fecha)+" ("+(desde?desde+"–"+hasta:"día completo")+")?"+(afectadas?" Hay "+afectadas+" citas existentes: se conservarán. Revísalas por separado.":"")))return;
 const epoch=accessEpoch;guardandoBloqueo=true;let saved=false;
 try{const r=await sb.from("agenda_bloqueos").insert(withClinica({fecha,desde,hasta,motivo})).select("id").single();if(r.error)throw r.error;saved=true;if(epoch===accessEpoch){await loadCloud();alert("Cierre guardado. No se ha eliminado ninguna cita.")}}catch(e){if(epoch===accessEpoch)alert((saved?"Cierre guardado. Actualiza para verlo: ":"No se pudo cerrar: ")+e.message)}finally{guardandoBloqueo=false}
}
async function reabrirBloqueoAgenda(id){
 if(!puedeCerrarAgenda()||guardandoBloqueo)return;const b=bloqueosAgenda.find(x=>x.id==id&&x.activo);if(!b)return;
 if(!confirm("¿Reabrir "+fechaFactura(b.fecha)+" · "+etiquetaBloqueo(b)+"?"))return;
 const epoch=accessEpoch;guardandoBloqueo=true;let saved=false;
 try{const r=await sb.from("agenda_bloqueos").update({activo:false}).eq("id",Number(id)).eq("clinica_id",clinicaId()).eq("activo",true).select("id").single();if(r.error)throw r.error;saved=true;if(epoch===accessEpoch){await loadCloud();alert("Agenda reabierta. Los festivos oficiales se mantienen.")}}catch(e){if(epoch===accessEpoch)alert((saved?"Reabierto. Actualiza la página: ":"No se pudo reabrir: ")+e.message)}finally{guardandoBloqueo=false}
}
function editarCitaCalendario(id){
 if(guardandoCita)return;
 editCita(id);
 document.getElementById("citaFormTitulo")?.scrollIntoView?.({block:"start",behavior:"smooth"});
}
function accionesCitaCalendario(c){
 const id=Number(c.id);
 const puedeEditar=["admin","fisio","recepcion"].includes(rolActual())&&c.estado_pago!=="pagado"&&(!c.tratamiento_mutua_id||tratamientosMutua.some(t=>t.id==c.tratamiento_mutua_id&&t.estado==="activo"));
 return `<div class="event-actions"><button type="button" class="event-action event-edit" title="${puedeEditar?"Modificar cita":"Ver cita"}" aria-label="${puedeEditar?"Modificar cita":"Ver cita"}" onclick="event.stopPropagation();editarCitaCalendario(${id})">${puedeEditar?"Editar":"Ver"}</button>${citaPuedeQuitar(c)?`<button type="button" class="event-action event-cancel" title="Cancelar cita y liberar horario" aria-label="Cancelar cita" onclick="event.stopPropagation();retirarCita(${id},true)">Cancelar</button>`:""}</div>`;
}
/* ===== Identificación visual de citas ===== */
function aspectoCitaCalendario(c,p=paciente(c.paciente_id)){
 // An episode is the strongest evidence of the session's type. Do not infer a payment from its price.
 const tipo=c.tratamiento_mutua_id||p?.tipo_paciente==="fraternidad"?"fraternidad":p?.tipo_paciente==="privado"?"privado":"sin-clasificar";
 const tipoEtiqueta=tipo==="fraternidad"?"Fraternidad":tipo==="privado"?"Privado":"Sin clasificar";
 let clase=tipo;
 if(c.estado==="Realizada")clase=esRecepcion()?"realizada":c.estado_pago==="pagado"?"pagada":c.estado_pago==="pendiente"?"pendiente-pago":"sin-verificar";
 if(c.estado==="Cancelada")clase="cancelada";
 return {clase,tipo,tipoEtiqueta,estado:estadoSesion(c)};
}
function leyendaCalendario(cal,id){
 const wrap=cal?.parentElement;if(!wrap||!wrap.parentElement)return;
 let legend=document.getElementById(id);
 if(!legend){legend=document.createElement("div");legend.id=id;legend.className="calendar-legend";legend.setAttribute("aria-label","Leyenda de colores de las citas");wrap.parentElement.insertBefore(legend,wrap)}
 const items=[["privado","Privado"],["fraternidad","Fraternidad"],...(esRecepcion()?[["realizada","Realizada"]]:[["pagada","Realizada y pagada"],["pendiente-pago","Realizada pendiente de pago"],["sin-verificar","Pago sin verificar"]]),["cerrado","Horario cerrado"],["festivo","Festivo"]];
 legend.innerHTML=items.map(([clase,label])=>`<span class="calendar-legend-item"><i class="calendar-legend-dot event--${clase}" aria-hidden="true"></i>${label}</span>`).join("");
}
/* ===== Buscar y filtrar citas sin confundir ocupación con disponibilidad ===== */
function textoBusquedaAgenda(value){return String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim()}
function estadosFiltroAgenda(){
 const opciones=[["todos","Todos los estados"],["Confirmada","Confirmadas"],["Pendiente","Pendientes de confirmar"],["Realizada","Realizadas"]];
 if(["admin","fisio","supervisor"].includes(rolActual()))opciones.push(["pagada","Realizadas y pagadas"],["pendiente-pago","Realizadas pendientes de pago"],["sin-verificar","Realizadas · pago sin verificar"]);
 return opciones;
}
function filtrosAgendaActivos(){return !!(textoBusquedaAgenda(filtrosCalendario.busqueda)||filtrosCalendario.tipo!=="todos"||filtrosCalendario.estado!=="todos")}
function coincideFiltroAgenda(c){
 if(c.estado==="Cancelada")return false;
 const p=paciente(c.paciente_id),v=aspectoCitaCalendario(c,p),tokens=textoBusquedaAgenda(filtrosCalendario.busqueda).split(/\s+/).filter(Boolean);
 if(tokens.some(t=>!textoBusquedaAgenda(p.nombre).includes(t)))return false;
 if(filtrosCalendario.tipo!=="todos"&&v.tipo!==filtrosCalendario.tipo)return false;
 const estado=filtrosCalendario.estado;
 if(!estadosFiltroAgenda().some(([value])=>value===estado))return true;
 return estado==="todos"||c.estado===estado||v.clase===estado;
}
function cambiarFiltroAgenda(campo,valor){
 if(campo==="busqueda")filtrosCalendario.busqueda=String(valor||"").slice(0,120);
 else if(campo==="tipo"&&["todos","privado","fraternidad","sin-clasificar"].includes(valor))filtrosCalendario.tipo=valor;
 else if(campo==="estado"&&estadosFiltroAgenda().some(([v])=>v===valor))filtrosCalendario.estado=valor;
 else return;
 renderCalendar();
}
function limpiarFiltrosCalendario(){
 filtrosCalendario={busqueda:"",tipo:"todos",estado:"todos"};renderCalendar();
}
function irProximaCoincidenciaAgenda(){
 if(!filtrosAgendaActivos())return;
 const hoy=localISO(new Date()),c=citas.filter(c=>c.fecha&&c.fecha>=hoy&&coincideFiltroAgenda(c)&&/^([01]\d|2[0-3]):/.test(String(c.hora||""))).sort((a,b)=>(a.fecha+a.hora).localeCompare(b.fecha+b.hora))[0];
 if(!c){alert("No hay próximas citas que coincidan con los filtros.");return}
 const a=monday(new Date()),b=monday(new Date(c.fecha+"T12:00:00"));
 const serial=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate());
 weekOffset=Math.round((serial(b)-serial(a))/604800000);renderCalendar();
}
function renderFiltrosCalendario(cal,id,visibles,total){
 const wrap=cal?.parentElement;if(!wrap||!wrap.parentElement)return;
 let panel=document.getElementById(id);
 if(!panel){panel=document.createElement("div");panel.id=id;panel.className="calendar-filters";panel.setAttribute("aria-label","Filtros del calendario");
  panel.innerHTML='<div class="calendar-filter-controls"><label>Buscar paciente<input type="search" autocomplete="off" maxlength="120" data-filter="busqueda" placeholder="Nombre o apellidos" oninput="cambiarFiltroAgenda(\'busqueda\',this.value)"></label><label>Tipo de paciente<select data-filter="tipo" onchange="cambiarFiltroAgenda(\'tipo\',this.value)"><option value="todos">Todos los pacientes</option><option value="privado">Privado</option><option value="fraternidad">Fraternidad</option><option value="sin-clasificar">Sin clasificar</option></select></label><label>Estado<select data-filter="estado" onchange="cambiarFiltroAgenda(\'estado\',this.value)"></select></label><button type="button" class="btn light calendar-filter-next" onclick="irProximaCoincidenciaAgenda()">Ir a próxima</button><button type="button" class="btn ghost calendar-filter-clear" onclick="limpiarFiltrosCalendario()">Limpiar</button></div><p class="calendar-filter-count" role="status" aria-live="polite"></p>';
  const legend=document.getElementById(id==="amrFiltrosInicio"?"amrLeyendaInicio":"amrLeyendaAgenda");wrap.parentElement.insertBefore(panel,legend||wrap);
 }
 const estados=estadosFiltroAgenda(),estado=panel.querySelector('[data-filter="estado"]'),firma=estados.map(e=>e[0]).join("|");
 if(estado.dataset.opciones!==firma){estado.innerHTML=estados.map(([v,n])=>'<option value="'+v+'">'+n+'</option>').join("");estado.dataset.opciones=firma}
 for(const campo of ["busqueda","tipo","estado"]){const el=panel.querySelector('[data-filter="'+campo+'"]');if(el&&el.value!==filtrosCalendario[campo])el.value=filtrosCalendario[campo]}
 const activos=filtrosAgendaActivos();
 panel.querySelector(".calendar-filter-next").disabled=!activos;
 panel.querySelector(".calendar-filter-clear").disabled=!activos;
 panel.querySelector(".calendar-filter-count").textContent=activos?visibles+" de "+total+" citas en la semana"+(visibles<total?" · Las citas ocultas siguen ocupando su horario.":""):total+" citas en la semana";
}
function renderCalendar(){
 const start=monday(addDays(new Date(),weekOffset*7)); const days=[0,1,2,3,4,5,6].map(i=>addDays(start,i));
 weekLabel.textContent=`${days[0].toLocaleDateString("es-ES",{day:"2-digit",month:"short"})} - ${days[6].toLocaleDateString("es-ES",{day:"2-digit",month:"short",year:"numeric"})}`;
 const agendaWeek=document.getElementById("amrAgendaWeek");if(agendaWeek)agendaWeek.textContent=weekLabel.textContent;
 // Only statuses visible to the current role may filter.
 if(!estadosFiltroAgenda().some(([v])=>v===filtrosCalendario.estado))filtrosCalendario.estado="todos";
 const hours=[];let minHora=8,maxHora=20;
 const mapaHuecos=new Map(),diasSet=new Set(days.map(localISO));
 for(const c of citas){if(c.estado==="Cancelada"||!diasSet.has(c.fecha))continue;const hora=String(c.hora||"").slice(0,2);if(!/^([01]\d|2[0-3])$/.test(hora))continue;minHora=Math.min(minHora,Number(hora));maxHora=Math.max(maxHora,Number(hora));const key=c.fecha+"|"+hora;if(!mapaHuecos.has(key))mapaHuecos.set(key,[]);mapaHuecos.get(key).push(c)}
 for(let h=minHora;h<=maxHora;h++)hours.push(String(h).padStart(2,"0")+":00");
 let total=0,visibles=0;
 let out='<div class="calHead"></div>'; const today=localISO(new Date());
 days.forEach(d=>{const iso=localISO(d),fs=festivosDia(iso),bs=bloqueosDia(iso),full=bs.some(b=>!b.desde);const labels=[...fs.map(f=>f.nombre),...bs.map(b=>"Cerrado: "+etiquetaBloqueo(b)),...(!anioFestivosCompleto(iso.slice(0,4))?["Festivos sin actualizar"]:[])];out+=`<div class="calHead ${iso===today?'today':''}" style="${full?'background:#e4e8ec;color:#405263;':fs.length?'background:#fce6e5;color:#8f2d2d;':bs.length?'background:#eef1f4;color:#405263;':''}"><button type="button" title="Ver cierres de este día" onclick="abrirBloqueoAgenda('${iso}')" style="background:none;color:inherit;border:0;padding:0;cursor:pointer;font:inherit">${d.toLocaleDateString("es-ES",{weekday:"short",day:"2-digit",month:"short"})}</button><small>${iso}</small>${labels.map(x=>'<small style="white-space:normal;font-weight:650">'+escapeFactura(x)+'</small>').join('')}</div>`});
 hours.forEach(h=>{out+=`<div class="time">${h}</div>`; days.forEach(d=>{const iso=localISO(d),fs=festivosDia(iso),b=bloqueoCelda(iso,h);const todas=mapaHuecos.get(iso+"|"+h.slice(0,2))||[],arr=todas.filter(coincideFiltroAgenda),ocultas=todas.length-arr.length;total+=todas.length;visibles+=arr.length;out+=`<div class="cell${ocultas?' cell-occupied-filtered':''}" style="${b?'background:repeating-linear-gradient(135deg,#dce1e699,#dce1e699 7px,#f7f8f999 7px,#f7f8f999 14px);':fs.length?'background:#fce6e566;':''}" onclick="${ocultas?'limpiarFiltrosCalendario()':"abrirCeldaAgenda('"+iso+"','"+h+"')"}">`;if(b&&!arr.length)out+=`<small style="color:#405263;font-weight:600">${escapeFactura(b.desde?etiquetaBloqueo(b):"Cerrado")}</small>`;if(ocultas)out+=`<button type="button" class="calendar-hidden-event" onclick="event.stopPropagation();limpiarFiltrosCalendario()" title="Mostrar todas las citas">↳ ${ocultas} cita${ocultas===1?"":"s"} oculta${ocultas===1?"":"s"}<small>Hueco ocupado</small></button>`;arr.forEach(c=>{const p=paciente(c.paciente_id),v=aspectoCitaCalendario(c,p);out+=`<div class="event event--${v.clase}" onclick="event.stopPropagation();editarCitaCalendario(${Number(c.id)})"><b>${escapeFactura(c.hora)} · ${escapeFactura(p.nombre||'Paciente')}</b><div class="event-type event-type--${v.tipo}">${v.tipoEtiqueta}</div><span class="event-status">${v.estado}</span><span class="event-reason">${escapeFactura(c.motivo||'Tratamiento')}</span>${accionesCitaCalendario(c)}</div>`});out+='</div>'})});
 weeklyCalendar.innerHTML=out;leyendaCalendario(weeklyCalendar,"amrLeyendaInicio");renderFiltrosCalendario(weeklyCalendar,"amrFiltrosInicio",visibles,total);const ag=document.getElementById('amrAgendaCalendar');if(ag){ag.innerHTML=out;leyendaCalendario(ag,"amrLeyendaAgenda");renderFiltrosCalendario(ag,"amrFiltrosAgenda",visibles,total)}
}
function renderToday(){const today=selectedDate; const arr=citas.filter(c=>c.estado!=="Cancelada"&&c.fecha===today).sort((a,b)=>String(a.hora).localeCompare(String(b.hora))); todayList.innerHTML=[...festivosDia(today).map(f=>"Festivo: "+f.nombre),...bloqueosDia(today).map(b=>"Cierre: "+etiquetaBloqueo(b)+" · "+b.motivo)].map(s=>`<div class="item" style="background:#fce6e5;color:#743b45">${escapeFactura(s)}</div>`).join("")+(arr.map(c=>citaItem(c)).join("")||"<p>No hay citas.</p>")}
function estadoSesion(c){
 if(c.estado!=="Realizada")return escapeFactura(c.estado||"Sin confirmar");
 if(esRecepcion())return "Realizada";
 return c.estado_pago==="pagado"?"Realizada · Pagada":c.estado_pago==="pendiente"?"Realizada · Pendiente de pago":"Realizada · Pago sin verificar";
}
function citaItem(c){
 const p=paciente(c.paciente_id),id=Number(c.id);
 const confirmar=["admin","fisio"].includes(rolActual())&&["Confirmada","Pendiente"].includes(c.estado);
 return `<div class="item"><b>${escapeFactura(c.hora)} · ${escapeFactura(p.nombre||"Paciente")}</b><p>${escapeFactura(c.fecha)} · ${escapeFactura(c.motivo||"")} · ${eur(c.precio)} · ${estadoSesion(c)}${c.tratamiento_mutua_id?" · Fraternidad":""}${c.estado!=="Cancelada"&&bloqueoHora(c.fecha,c.hora)?" · ⚠ Cierre de agenda":""}${festivosDia(c.fecha).length?" · Festivo":""}</p><div class="row"><button class="btn light" onclick="editCita(${id})">Editar</button>${confirmar?`<button class="btn light" onclick="confirmarSesion(${id})">Confirmar sesión</button>`:""}${citaPuedeQuitar(c)?`<button type="button" class="btn ghost" style="color:#9e3434" onclick="retirarCita(${id})">${c.tratamiento_mutua_id||!esAdmin()?"Cancelar cita":"Borrar cita"}</button>`:""}</div></div>`
}
function confirmarSesion(id){
 if(!["admin","fisio"].includes(rolActual())||guardandoCita)return;
 const c=citas.find(x=>x.id==id);if(!c||!["Confirmada","Pendiente"].includes(c.estado))return;
 editCita(id);citaEstado.value="Realizada";document.getElementById("amrPago").value="pendiente";actualizarCobrosAgenda();document.getElementById("amrCobros").scrollIntoView({block:"nearest",behavior:"smooth"});
}
function renderCitas(){
 const orden=[...citas].sort((a,b)=>(b.fecha+b.hora).localeCompare(a.fecha+a.hora)),activas=orden.filter(c=>c.estado!=="Cancelada"),canceladas=orden.filter(c=>c.estado==="Cancelada");
 allCitas.innerHTML=(activas.slice(0,80).map(citaItem).join("")||"<p>Sin citas activas.</p>")+(canceladas.length?`<details style="margin-top:16px"><summary style="cursor:pointer;font-weight:650">Historial de canceladas (${canceladas.length})</summary>${canceladas.slice(0,80).map(citaItem).join("")}</details>`:"");
}
let guardandoCita=false, citaEditId=null, citaOriginal=null;
function initCobrosAgenda(){
 const estado=document.getElementById("citaEstado");if(!estado||document.getElementById("amrCobros"))return;
 const box=document.createElement("fieldset");box.id="amrCobros";box.hidden=true;box.style.cssText="min-width:0;border:1px solid #9aafa7;border-radius:12px;padding:12px;margin:6px 0";
 box.innerHTML='<legend>Cobro de sesión</legend><label>Estado del pago<select id="amrPago"><option value="">Sin verificar</option><option value="pendiente">Pendiente de pago</option><option value="pagado">Pagada</option></select></label><label>Método<select id="amrMetodo"><option value="">Seleccionar</option><option value="efectivo">Efectivo</option><option value="tarjeta">Tarjeta</option><option value="bizum">Bizum</option><option value="transferencia">Transferencia</option><option value="mutua">Mutua</option></select></label><label>Fecha de cobro<input type="date" id="amrFechaPago"></label><p id="amrCobroAviso" role="status"></p><div id="amrSoftpayAyuda" hidden style="border-top:1px solid #9aafa7;padding-top:12px;margin-top:8px"><h4>Asistente de cobro con Softpay</h4><p id="amrSoftpayImporte"></p><p>Abre Softpay en tu móvil, introduce el importe y comprueba que el pago se ha aprobado. Esta ayuda no envía ningún cargo al terminal.</p><div class="row"><button type="button" class="btn light" onclick="copiarImporteSoftpayAMR()">Copiar importe</button><button type="button" class="btn" onclick="confirmarCobroSoftpayAMR()">He cobrado con Softpay</button></div><p id="amrSoftpayEstado" role="status" aria-live="polite"></p></div>';
 estado.insertAdjacentElement("afterend",box);
 estado.addEventListener("change",()=>{if(estado.value==="Realizada"&&!document.getElementById("amrPago").value)document.getElementById("amrPago").value="pendiente";actualizarCobrosAgenda();});
 document.getElementById("amrPago").addEventListener("change",()=>{const p=document.getElementById("amrPago"),f=document.getElementById("amrFechaPago");if(p.value==="pagado"&&!f.value)f.value=localISO(new Date());actualizarCobrosAgenda();});
 for(const id of ["citaPrecio","citaPaciente"])document.getElementById(id)?.addEventListener(id==="citaPrecio"?"input":"change",actualizarAsistenteSoftpayAMR);
}
function actualizarCobrosAgenda(){
 const box=document.getElementById("amrCobros");if(!box)return;
 const mayRead=!!clinicaActiva&&["admin","fisio","supervisor"].includes(rolActual());
 box.hidden=!mayRead||citaEstado.value!=="Realizada";
 const isMutua=!!citaOriginal?.tratamiento_mutua_id,t=tratamientosMutua.find(x=>x.id==citaOriginal?.tratamiento_mutua_id);
 const paid=document.getElementById("amrPago").value==="pagado",locked=citaOriginal?.estado_pago==="pagado"||t?.estado==="alta",corr=puedeCorregirCitaPagadaAMR(citaOriginal),readonly=esSupervisor()||locked&&!corr;
 document.getElementById("amrPago").disabled=readonly||isMutua;
 for(const id of ["amrMetodo","amrFechaPago"])document.getElementById(id).disabled=!paid||readonly||isMutua;
 for(const id of ["citaPaciente","citaFecha","citaHora","citaPrecio","citaEstado"])document.getElementById(id).disabled=readonly||(corr&&["citaPaciente","citaEstado"].includes(id))||(isMutua&&["citaPaciente","citaPrecio"].includes(id));
 document.getElementById("amrCobroAviso").textContent=isMutua?(locked?"Expediente cerrado. La sesión queda protegida.":"Fraternidad: se cobra la factura completa al terminar el tratamiento."):corr?"Puedes corregir el cobro a Pendiente si se registró por error. Se guarda el motivo en auditoría; no se realiza ninguna devolución bancaria.":locked?"Cobro registrado. Los datos económicos y de asistencia quedan protegidos.":"";
 actualizarAsistenteSoftpayAMR();
}
function importeAsistenteSoftpayAMR(){
 if(!clinicaActiva||![ "admin","fisio" ].includes(rolActual())||guardandoCita||!citaEditId||!citaOriginal||citaEstado.value!=="Realizada"||!["Confirmada","Pendiente","Realizada"].includes(citaOriginal.estado)||citaOriginal.tratamiento_mutua_id!=null||citaOriginal.estado_pago==="pagado"||document.getElementById("amrPago")?.value==="pagado"||String(citaPaciente.value)!==String(citaOriginal.paciente_id)||paciente(citaPaciente.value).tipo_paciente!=="privado")return null;
 const n=centimosResumenAMR(citaPrecio.value);
 return n!==null&&n>0?n:null;
}
function actualizarAsistenteSoftpayAMR(){
 const panel=document.getElementById("amrSoftpayAyuda");if(!panel)return;
 const n=importeAsistenteSoftpayAMR();
 panel.hidden=n===null;
 document.getElementById("amrSoftpayImporte").textContent=n===null?"":"Importe a cobrar: "+eurosResumenAMR(n)+". Comisión orientativa (0,95 %): "+eurosResumenAMR(comisionTarjetaAMR(n,95))+".";
 document.getElementById("amrSoftpayEstado").textContent="";
}
async function copiarImporteSoftpayAMR(){
 const n=importeAsistenteSoftpayAMR();if(n===null)return;
 const epoch=accessEpoch,id=citaEditId;
 let mensaje;
 try{await navigator.clipboard.writeText((n/100).toFixed(2).replace(".",","));mensaje="Importe copiado. Introdúcelo en Softpay."}
 catch{mensaje="No se pudo copiar. Introduce manualmente el importe mostrado."}
 if(accessEpoch===epoch&&citaEditId===id&&importeAsistenteSoftpayAMR()===n)document.getElementById("amrSoftpayEstado").textContent=mensaje;
}
function confirmarCobroSoftpayAMR(){
 const n=importeAsistenteSoftpayAMR();if(n===null)return;
 if(!confirm("¿Has comprobado en Softpay que se ha aprobado el cobro de "+eurosResumenAMR(n)+"? Esta acción no realiza un cargo. Después debes guardar la cita."))return;
 document.getElementById("amrPago").value="pagado";
 document.getElementById("amrMetodo").value="tarjeta";
 document.getElementById("amrFechaPago").value=localISO(new Date());
 actualizarCobrosAgenda();
 document.getElementById("amrCobroAviso").textContent="Pago confirmado manualmente. Pulsa Guardar cita para registrarlo; la app no ha consultado Softpay.";
}
function cargarCobroAgenda(c){
 initCobrosAgenda();const p=document.getElementById("amrPago");if(!p)return;
 p.value=c?.estado_pago||"";document.getElementById("amrMetodo").value=c?.metodo_pago||"";document.getElementById("amrFechaPago").value=c?.fecha_pago||"";actualizarCobrosAgenda();initQuitarCita();actualizarQuitarCita();
}

function newCita(fecha=localISO(new Date()), hora="09:00"){
 if(guardandoCita)return;
 citaEditId=null;citaOriginal=null;
 citaId.value="";
 const titulo=document.getElementById?.("citaFormTitulo");
 if(titulo)titulo.textContent="Nueva cita";
 citaFecha.value=fecha;citaHora.value=hora;citaPaciente.value=selectedPacienteId||"";
 citaMotivo.value="";citaPrecio.value=35;citaEstado.value="Confirmada";cargarCobroAgenda(null);
 showSection("agenda");
}
function editCita(id){
 if(guardandoCita)return;
 const c=citas.find(x=>x.id==id);if(!c)return;
 citaEditId=c.id;citaOriginal={...c};
 const titulo=document.getElementById?.("citaFormTitulo");
 if(titulo)titulo.textContent="Editando cita: "+c.fecha+" "+c.hora;
 showSection("agenda");citaId.value=c.id;citaPaciente.value=c.paciente_id;
 citaFecha.value=c.fecha;citaHora.value=c.hora;citaMotivo.value=c.motivo||"";
 citaPrecio.value=c.precio??35;citaEstado.value=c.estado||"Confirmada";cargarCobroAgenda(c);
}
async function saveCita(){
 if(guardandoCita)return;
 if(!["admin","fisio","recepcion"].includes(rolActual()))return alert("Tu perfil no permite guardar citas.");
 const id=citaEditId, original=citaOriginal, epoch=accessEpoch;
 const data={paciente_id:Number(citaPaciente.value),fecha:citaFecha.value,hora:citaHora.value,motivo:citaMotivo.value,precio:Number(citaPrecio.value||0),estado:citaEstado.value};
 if(paciente(data.paciente_id).archivado_at&&(!id||original?.paciente_id!=data.paciente_id||(["Confirmada","Pendiente"].includes(data.estado)&&data.fecha>=localISO(new Date()))))return alert("Recupera primero el paciente archivado desde su ficha.");
 if(!id&&paciente(data.paciente_id).tipo_paciente==="fraternidad")return alert("Programa las sesiones Fraternidad desde la ficha del paciente y su expediente.");
 const episodio=tratamientosMutua.find(x=>x.id==original?.tratamiento_mutua_id);if(episodio?.estado==="alta")return alert("Este expediente está de alta; no se puede modificar la sesión.");
 if(original?.tratamiento_mutua_id)data.precio=19;
 initCobrosAgenda();
 if(!esRecepcion()&&document.getElementById("amrPago")){
 const pago=data.estado==="Realizada"?(original?.tratamiento_mutua_id?"pendiente":document.getElementById("amrPago").value||(original?.estado==="Realizada"?null:"pendiente")):null;
 const metodo=pago==="pagado"?document.getElementById("amrMetodo").value:null;
 const fecha=pago==="pagado"?document.getElementById("amrFechaPago").value:null;
 if(pago==="pagado"&&(!metodo||!fecha))return alert("Indica método y fecha de cobro.");
 if(pago==="pagado"&&fecha<data.fecha)return alert("La fecha de cobro no puede ser anterior a la sesión.");
 Object.assign(data,{estado_pago:pago,metodo_pago:metodo,fecha_pago:fecha});
 }
 if(!data.paciente_id)return alert("Selecciona paciente");
 if(original?.estado_pago==="pagado"&&["fecha","hora","motivo","precio","estado_pago","metodo_pago","fecha_pago"].some(k=>String(data[k]??"")!==String(original[k]??""))){
  if(!puedeCorregirCitaPagadaAMR(original))return alert("Solo administración puede corregir una sesión privada cobrada.");
  if(data.paciente_id!=original.paciente_id||data.estado!==original.estado||!["pagado","pendiente"].includes(data.estado_pago))return alert("Mantén el paciente y la asistencia. Selecciona Pagado o Pendiente.");
  if(data.estado_pago==="pendiente"&&!confirm("¿Corregir a Pendiente de pago? Se retirará el cobro registrado del balance; no se devuelve dinero ni se modifica una factura."))return;
  if(data.fecha>hoyCierreAMR()||data.fecha_pago>hoyCierreAMR())return alert("La fecha de sesión y de cobro deben ser de hoy o anteriores.");
  const motivo=prompt("Motivo de corrección del registro ya cobrado (se guarda en auditoría):");if(!motivo||motivo.trim().length<3||motivo.trim().length>500)return;
  data.correccion_motivo=motivo.trim();data.correccion_at=new Date().toISOString();
 }
 if(original&&original.estado!=="Cancelada"&&data.estado==="Cancelada"&&(original.estado==="Realizada"||original.estado_pago!=null||firmasSesiones.some(f=>f.cita_id==id)))return alert("No se puede cancelar una sesión realizada, firmada o con cobro registrado.");
 if(!data.fecha||!data.hora)return alert("Indica fecha y hora");
 const nuevoTramo=!original||original.fecha!==data.fecha||horaAgenda(original.hora)!==horaAgenda(data.hora)||original.estado==="Cancelada";
 if(nuevoTramo&&data.estado!=="Cancelada"){
   if(!bloqueosCargados||!festivosCargados)return alert("No se ha podido comprobar el calendario. Actualiza la página antes de agendar.");
   const b=bloqueoHora(data.fecha,data.hora);if(b)return alert("Agenda cerrada: "+etiquetaBloqueo(b)+" · "+b.motivo+". Elige otra fecha/hora o reabre el cierre.");
   const fs=festivosDia(data.fecha);if(fs.length&&!confirm("Es festivo: "+fs.map(f=>f.nombre).join(", ")+". ¿Quieres agendar esta cita excepcionalmente?"))return;
 }
 if(!Number.isFinite(data.precio)||data.precio<0)return alert("Indica un precio válido.");
 if(data.estado_pago==="pagado"&&original?.estado_pago!=="pagado"&&!confirm("¿Registrar esta sesión como pagada? El cobro quedará protegido."))return;
 guardandoCita=true;
 let saved;
 try{
   let r;
   if(esRecepcion()){
     const {motivo,...allowed}=data;
     r=await sb.rpc("amr_recepcion_citas",{p_clinica_id:clinicaId(),p_accion:id?"modificar":"crear",p_datos:{...allowed,...(id?{id:Number(id)}:{})}});
   }else{
     let query=id?sb.from("citas").update(data).eq("id",Number(id)).eq("clinica_id",clinicaId()):sb.from("citas").insert(withClinica(data));
     if(id&&original){for(const key of ["estado","estado_pago","metodo_pago","fecha_pago","paciente_id","fecha","hora","precio","tratamiento_mutua_id",...(data.correccion_at?["correccion_at"]:[])]){query=original[key]==null?query.is(key,null):query.eq(key,original[key]);}}
     r=await query.select("id").single();
   }
   if(r.error){
     if(r.error.code==="PGRST116")throw new Error(id?"No se pudo actualizar la cita: no se ha confirmado una única fila. Recarga la agenda y vuelve a abrir la cita. Para crear otra, pulsa + Nueva cita.":"No se pudo confirmar el alta. Recarga la agenda antes de intentarlo otra vez.");
     throw r.error;
   }
   if(!r.data?.id)throw new Error("No se ha confirmado la cita guardada");
   saved=r.data;
 }catch(e){
   alert("Error guardando cita: "+e.message);
 }finally{
   guardandoCita=false;
 }
 if(!saved||epoch!==accessEpoch)return;
 // Once persisted, the next save must create a new appointment, even if reload fails.
 newCita(data.fecha,data.hora);
 try{
   await registrarLog(id?"modificar":"crear","citas",saved.id,`Cita ${data.fecha} ${data.hora} · ${data.motivo||""}`);
 }catch(e){
   alert("Cita guardada, pero no se pudo registrar la actividad: "+e.message);
 }
 try{
   await loadCloud();
 }catch(e){
   alert("Cita guardada, pero no se pudo recargar la agenda. Recarga la página antes de volver a guardarla: "+e.message);
 }
}

function citaPuedeQuitar(c){
 return !!c&&["admin","fisio"].includes(rolActual())&&["Confirmada","Pendiente"].includes(c.estado)&&c.estado_pago==null
 &&!firmasSesiones.some(f=>f.cita_id==c.id)
 &&(!c.tratamiento_mutua_id||tratamientosMutua.some(t=>t.id==c.tratamiento_mutua_id&&t.estado==="activo"));
}
function initQuitarCita(){
 if(document.getElementById("amrQuitarCita"))return;
 const guardar=document.querySelector?.('[onclick="saveCita()"]');if(!guardar)return;
 const box=document.createElement("div");box.id="amrQuitarCita";box.hidden=true;
 box.innerHTML='<button type="button" class="btn ghost" style="color:#9e3434;border:1px solid #bc7373;width:100%;margin-top:8px" id="amrQuitarCitaBtn" onclick="retirarCita(citaEditId)">Borrar cita</button><p id="amrQuitarCitaAviso" style="font-size:13px;margin:6px 0"></p>';
 guardar.insertAdjacentElement("afterend",box);
}
function actualizarQuitarCita(){
 const box=document.getElementById("amrQuitarCita");if(!box)return;
 const c=citaEditId?citas.find(x=>x.id==citaEditId):null;
 box.hidden=!c||!["admin","fisio"].includes(rolActual());
 const btn=document.getElementById("amrQuitarCitaBtn"),aviso=document.getElementById("amrQuitarCitaAviso");
 if(!btn||!aviso)return;
 btn.hidden=!citaPuedeQuitar(c);btn.textContent=c?.tratamiento_mutua_id||!esAdmin()?"Cancelar cita y liberar hueco":"Borrar cita";
 aviso.textContent=box.hidden?"":!citaPuedeQuitar(c)?(c.estado==="Cancelada"?"Cita cancelada; no ocupa hueco en la agenda.":"Las sesiones realizadas, firmadas, con cobro o de expediente cerrado quedan protegidas."):(c.tratamiento_mutua_id||!esAdmin()?"Se conserva como cancelada en el historial; el hueco queda libre.":"Se borra si no tiene recordatorios asociados; si los tiene, se conserva como cancelada.");
}
async function retirarCita(id,soloCancelar=false){
 if(guardandoCita)return;
 const c=citas.find(x=>x.id==id);if(!citaPuedeQuitar(c))return alert("No se puede retirar esta cita: está realizada, firmada, con cobro o no tienes permiso.");
 const cancelar=soloCancelar||c.tratamiento_mutua_id||!esAdmin();
 const pregunta=cancelar?"¿Cancelar esta cita y liberar su hueco?\nSe conservará en el historial.":"¿Borrar esta cita de la agenda?\nSi tiene recordatorios asociados, se conservará como cancelada.";
 if(!confirm(pregunta+"\n"+fechaFactura(c.fecha)+" · "+c.hora))return;
 const epoch=accessEpoch;guardandoCita=true;let resultado=null;
 try{
  const r=await sb.rpc(soloCancelar?"amr_cancelar_cita_calendario":"amr_retirar_cita",{p_clinica_id:clinicaId(),p_cita_id:Number(c.id),p_paciente_id:c.paciente_id,p_fecha:c.fecha,p_hora:c.hora,p_estado:c.estado});
  if(r.error)throw r.error;if(!(soloCancelar?["cancelada"]:["borrada","cancelada"]).includes(r.data))throw Error("No se confirmó la operación");
  resultado=r.data;if(epoch!==accessEpoch)return;
  // Actualizar de inmediato, incluso si falla la recarga posterior.
  if(resultado==="borrada")citas=citas.filter(x=>x.id!=id);else citas=citas.map(x=>x.id==id?{...x,estado:"Cancelada"}:x);
  if(citaEditId==id){citaEditId=null;citaOriginal=null;citaId.value="";citaEstado.value="Confirmada";citaPaciente.value="";citaMotivo.value="";citaPrecio.value=35;const titulo=document.getElementById("citaFormTitulo");if(titulo)titulo.textContent="Nueva cita";cargarCobroAgenda(null)}
  render();
  await loadCloud();if(epoch===accessEpoch)alert(resultado==="borrada"?"Cita borrada. El hueco queda libre.":"Cita cancelada. El hueco queda libre; el historial se conserva.");
 }catch(e){if(epoch===accessEpoch)alert((resultado?"La cita ya está retirada. Actualiza la página: ":"No se pudo retirar la cita: ")+e.message)}
 finally{guardandoCita=false}
}
// Compatibilidad con llamadas anteriores.
async function deleteCita(id){return retirarCita(id)}

/* ===== Workspace paciente: listado a la izquierda, ficha integral a la derecha ===== */
function initDistribucionPacientesAMR(){
 const lista=document.getElementById("pacientesList"),field=document.getElementById("pacienteId");
 const lateral=lista?.closest?.(".card"),ficha=field?.closest?.(".card"),grid=ficha?.parentElement;
 if(!grid||!lateral||lateral===ficha||lateral.parentElement!==grid||grid.id==="amrPacientesLayout")return;
 // Move the existing cards, never clone a form or its event handlers.
 grid.id="amrPacientesLayout";lateral.id="amrPacientesListado";ficha.id="amrPacienteFicha";
 grid.insertBefore(lateral,ficha);
 const titulo=document.getElementById("pacienteFormTitulo"),buscar=document.getElementById("buscarPaciente");
 if(titulo){titulo.setAttribute("aria-live","polite");ficha.setAttribute("aria-labelledby","pacienteFormTitulo")}
 if(buscar){buscar.placeholder="Buscar nombre, teléfono o NIF";buscar.setAttribute("aria-label","Buscar pacientes")}
 const alta=ficha.querySelector('button[onclick="newPaciente()"]');
 if(alta&&buscar){alta.id="amrNuevoPacienteLista";alta.type="button";alta.onclick=nuevoPacienteDesdeListaAMR;alta.textContent="+ Nuevo paciente";lateral.insertBefore(alta,buscar)}
 const atajos=document.createElement("div");atajos.id="amrPacienteAtajos";atajos.className="amr-paciente-atajos";atajos.hidden=true;atajos.setAttribute("aria-label","Apartados de la ficha");
 for(const [label,destino,clinico] of [["Datos","amrPacienteFicha",false],["Sesiones","amrSesionesPanel",true],["Anamnesis y pruebas","amrAnamPanel",true],["Historial","amrFichaHistoria",true],["Documentos legales","amrFichaLegal",true],["WhatsApp PRO","amrWhatsAppFicha",false],["Fraternidad","amrMutuaPanel",true]]){
  const btn=document.createElement("button");btn.type="button";btn.className="btn light";btn.textContent=label;btn.dataset.destino=destino;btn.dataset.clinico=clinico?"1":"0";btn.onclick=()=>irApartadoFichaAMR(destino);atajos.append(btn);
 }
 titulo?.after?.(atajos);
 if(!document.getElementById("amrEstiloDistribucionPacientes")){
  const style=document.createElement("style");style.id="amrEstiloDistribucionPacientes";
  style.textContent=`
#pacientes #amrPacientesLayout{display:grid;grid-template-columns:minmax(235px,310px) minmax(0,1fr);align-items:start;gap:18px}
#pacientes #amrPacientesListado,#pacientes #amrPacienteFicha{min-width:0;margin-bottom:18px}
#pacientes #amrPacientesListado{padding:18px;position:sticky;top:12px}
#pacientes #amrPacientesListado h2{margin-bottom:14px}
#pacientes #amrNuevoPacienteLista{display:block;width:100%;margin-bottom:12px}
#pacientes #pacientesList{display:grid;gap:8px;max-height:clamp(240px,66vh,780px);overflow-y:auto;overflow-x:hidden;padding:0 4px 4px 0;overscroll-behavior:contain}
#pacientes .amr-paciente-opcion{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:5px;width:100%;text-align:left;color:var(--ink);font:inherit;padding:12px 13px;border-radius:13px;border:1px solid rgba(255,255,255,.7);background:rgba(255,255,255,.38);overflow-wrap:anywhere;min-height:60px}
#pacientes .amr-paciente-opcion b{font-size:14px;line-height:1.35}
#pacientes .amr-paciente-opcion .amr-paciente-meta{font-size:12px;color:#526373;line-height:1.4}
#pacientes .amr-paciente-opcion:hover{border-color:#7bbab4;background:rgba(255,255,255,.66)}
#pacientes .amr-paciente-opcion[aria-pressed="true"]{border-color:#0f9386;background:linear-gradient(115deg,rgba(20,184,166,.18),rgba(124,58,237,.09));box-shadow:inset 4px 0 #0f9386}
#pacientes .amr-paciente-opcion:focus-visible,#pacientes #amrPacienteAtajos button:focus-visible{outline:2px solid #0f766e;outline-offset:2px}
#pacientes #amrPacienteFicha{padding:24px;overflow-wrap:anywhere}
#pacientes #pacienteFormTitulo{font-size:clamp(21px,2.1vw,30px);margin:0 0 16px}
#pacientes #amrPacienteAtajos:not([hidden]){display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px;padding-bottom:14px;border-bottom:1px solid rgba(148,163,184,.35)}
#pacientes #amrPacienteAtajos .btn{font-size:13px;padding:8px 12px}
#pacientes #amrPacienteFicha>.form{display:grid;grid-template-columns:minmax(90px,130px) minmax(0,1fr);align-items:center;gap:10px 14px}
#pacientes #amrPacienteFicha>.form>label{margin:0}
#pacientes #amrPacienteFicha>.form>input:not([type="hidden"]),#pacientes #amrPacienteFicha>.form>textarea{min-width:0}
#pacientes #amrPacienteFicha>.form>#amrTipoPacienteBox:not([hidden]){grid-column:1/-1;display:grid;grid-template-columns:minmax(90px,130px) minmax(0,1fr);align-items:center;gap:14px}
#pacientes #amrPacienteFicha>.form>button{grid-column:2;justify-self:end}
#pacientes #amrPacienteFicha details{max-width:100%;min-width:0;scroll-margin-top:16px}
#pacientes #amrPacienteFicha #amrSesionesPanel:not([hidden]){margin:16px 0;padding:14px;border:1px solid #8da99e;border-radius:14px}
#pacientes #amrSesionesPanel summary{cursor:pointer;font-weight:700}
#pacientes #amrPacienteFicha [hidden],#pacientes #amrPacientesListado [hidden]{display:none!important}
@media(max-width:1100px){
 .app:has(#pacientes.active){min-width:0;grid-template-columns:210px minmax(0,1fr)}
 .app:has(#pacientes.active) .main{min-width:0;padding:16px}
 #pacientes #amrPacientesLayout{grid-template-columns:minmax(190px,255px) minmax(0,1fr);gap:12px}
 #pacientes #amrPacienteFicha{padding:16px}
}
@media(max-width:780px){
 .app:has(#pacientes.active){display:block;min-width:0}
 .app:has(#pacientes.active) .sidebar{position:relative;height:auto;padding:10px}
 .app:has(#pacientes.active) .sidebar .logo{width:64px;height:64px;margin:0 auto 10px}
 .app:has(#pacientes.active) .sidebar nav{display:flex;overflow-x:auto;gap:6px;padding-bottom:4px}
 .app:has(#pacientes.active) .sidebar nav button{flex:0 0 auto;white-space:nowrap;padding:9px 12px}
 .app:has(#pacientes.active) .main{padding:10px}
 #pacientes #amrPacientesLayout{grid-template-columns:minmax(0,1fr)}
 #pacientes #amrPacientesListado{position:static;padding:14px;margin-bottom:0}
 #pacientes #pacientesList{max-height:32vh}
 #pacientes #amrPacienteFicha>.form,#pacientes #amrPacienteFicha>.form>#amrTipoPacienteBox:not([hidden]){grid-template-columns:minmax(0,1fr);gap:8px}
 #pacientes #amrPacienteFicha>.form>button{grid-column:1;justify-self:stretch}
}
`;
  document.head.append(style);
 }
}
document.addEventListener("DOMContentLoaded",initDistribucionPacientesAMR);
function marcarPacienteActivoAMR(){
 sincronizarWaFichaAMR();
 const pid=String(document.getElementById("pacienteId")?.value||"");
 actualizarArchivoPacienteAMR(pid);
 const listado=document.getElementById("pacientesList");
 for(const btn of listado?.querySelectorAll?.("[data-paciente-ficha]")||[])btn.setAttribute("aria-pressed",String(btn.dataset.pacienteFicha===pid));
 const alta=document.getElementById("amrNuevoPacienteLista");if(alta)alta.hidden=![ "admin","fisio","recepcion"].includes(rolActual());
 const atajos=document.getElementById("amrPacienteAtajos");
 if(atajos){
  atajos.hidden=!pid||!paciente(pid).id;
  for(const btn of atajos.querySelectorAll("button")){
   const destino=document.getElementById(btn.dataset.destino);
   const clinico=btn.dataset.clinico==="1";
   btn.hidden=atajos.hidden||!destino||destino.hidden||(clinico&&!puedeAnamnesisAMR());
  }
 }
}
function irApartadoFichaAMR(id){
 if(!puedeVerSeccion("pacientes"))return;
 const el=document.getElementById(id);
 if(!el||el.hidden||!document.getElementById("pacienteId")?.value)return;
 // Clinical quick links are never usable by reception.
 if(id==="amrWhatsAppFicha"){if(!puedeWaFichaAMR())return;}else if(id!=="amrPacienteFicha"&&!puedeAnamnesisAMR())return;
 if(el.tagName==="DETAILS")el.open=true;
 el.scrollIntoView?.({block:"start",behavior:"smooth"});
}
function puedeSalirDatosPacienteAMR(){
 if(guardandoPaciente||gestionArchivoPacienteAMR){alert("Espera a que termine el guardado del paciente.");return false}
 if(!["admin","fisio","recepcion"].includes(rolActual()))return true;
 const pid=document.getElementById("pacienteId")?.value||"",p=paciente(pid);
 const ids=[["pacNombre","nombre"],["pacTelefono","telefono"],["pacNif","nif"],["pacDireccion","direccion"],...(!esRecepcion()?[["pacNotas","notas"]]:[])];
 const cambiado=ids.some(([id,col])=>{const el=document.getElementById(id);return el&&String(el.value??"")!==String(p[col]??"")});
 const tipo=document.getElementById("amrTipoPaciente");
 const cambiaTipo=!!p.id&&!esRecepcion()&&tipo&&String(tipo.value??"")!==String(p.tipo_paciente??"");
 return !(cambiado||cambiaTipo)||confirm("Hay datos administrativos del paciente sin guardar. ¿Descartarlos y cambiar de ficha?");
}
function desplazarPacienteDetalleAMR(){
 const card=document.getElementById("amrPacienteFicha");
 if(!card?.getBoundingClientRect)return;
 const rect=card.getBoundingClientRect();
 if(rect.top<0||rect.top>window.innerHeight-120)card.scrollIntoView?.({block:"start",behavior:"smooth"});
}
function abrirPacienteDetalleAMR(id){
 if(!puedeVerSeccion("pacientes")||!paciente(id).id)return;
 if(String(document.getElementById("pacienteId")?.value)===String(id)){desplazarPacienteDetalleAMR();return}
 if(!puedeSalirDatosPacienteAMR())return;
 if(editPaciente(id))desplazarPacienteDetalleAMR();
}
function nuevoPacienteDesdeListaAMR(){
 if(!["admin","fisio","recepcion"].includes(rolActual())||!puedeSalirDatosPacienteAMR())return;
 if(newPaciente())desplazarPacienteDetalleAMR();
}
function renderPacientes(){
 initDistribucionPacientesAMR();
 const normalizar=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const q=normalizar(buscarPaciente?.value||"").trim(),pid=String(document.getElementById("pacienteId")?.value||"");
 const vista=document.getElementById("amrVistaPaciente")?.value||"activos";
 pacientesList.innerHTML=pacientes.filter(p=>(vista==="archivados"?!!p.archivado_at:vista==="todos"?true:!p.archivado_at)&&[p.nombre,p.telefono,p.nif].some(v=>normalizar(v).includes(q))).map(p=>{
  const id=Number(p.id);if(!Number.isSafeInteger(id)||id<1)return "";
  const tipo=esRecepcion()?"":p.tipo_paciente==="fraternidad"?"Fraternidad-Muprespa":p.tipo_paciente==="privado"?"Privado":"Sin clasificar";
  const meta=[p.telefono,p.nif,tipo,p.archivado_at?"Archivado":""].filter(Boolean).map(escapeFactura).join(" · ");
  return `<button type="button" class="item amr-paciente-opcion" data-paciente-ficha="${id}" aria-pressed="${String(id)===pid}" aria-controls="amrPacienteFicha" onclick="abrirPacienteDetalleAMR(${id})"><b>${escapeFactura(p.nombre||"Paciente sin nombre")}</b>${meta?`<span class="amr-paciente-meta">${meta}</span>`:""}</button>`;
 }).join("")||"<p>No hay pacientes que coincidan.</p>";
 marcarPacienteActivoAMR();
}

// Sessions derived from the existing appointment history; payment status is not inferred.
function renderSesionesPaciente(id){
 const box=document.getElementById("amrSesionesPaciente");if(!box)return;
 box.replaceChildren();const allowed=!!clinicaActiva&&["admin","fisio","supervisor"].includes(rolActual());const panel=document.getElementById("amrSesionesPanel");if(panel)panel.hidden=!allowed;if(!allowed||!id||!pacientes.some(p=>String(p.id)===String(id))){box.hidden=true;return;}box.hidden=false;
 if(["admin","fisio"].includes(rolActual())&&!paciente(id).archivado_at){const add=document.createElement("button");add.type="button";add.className="btn";add.textContent="+ Registrar / agendar sesión";add.onclick=()=>abrirEditorSesionFichaAMR(id);box.append(add);}
 const rows=citas.filter(c=>String(c.paciente_id)===String(id)).sort((a,b)=>(b.fecha+b.hora).localeCompare(a.fecha+a.hora));
 const totals=document.createElement("p");const sum=items=>items.reduce((n,c)=>n+Number(c.precio||0),0).toFixed(2);const done=rows.filter(c=>c.estado==="Realizada");totals.textContent="Realizadas: "+done.length+" · Total: "+sum(done)+" € · Pagado: "+sum(done.filter(c=>c.estado_pago==="pagado"))+" € · Pendiente: "+sum(done.filter(c=>c.estado_pago==="pendiente"))+" €";box.append(totals);
 const groups=[["Realizadas y pagadas",c=>c.estado==="Realizada"&&c.estado_pago==="pagado"],["Realizadas pendientes de pago",c=>c.estado==="Realizada"&&c.estado_pago==="pendiente"],["No realizadas",c=>!["Realizada","Cancelada"].includes(c.estado)],["Realizadas · pago sin verificar",c=>c.estado==="Realizada"&&!["pagado","pendiente"].includes(c.estado_pago)],["Canceladas",c=>c.estado==="Cancelada"]];
 for(const [label,filter] of groups){const list=rows.filter(filter);const title=document.createElement("h4");title.textContent=label+" ("+list.length+")";box.append(title);for(const c of list){const row=document.createElement("div");row.className="item";const desc=document.createElement("span");desc.textContent=c.fecha+" · "+c.hora+" · "+Number(c.precio||0).toFixed(2)+" €"+(c.tratamiento_mutua_id?" · Fraternidad":"")+(c.estado_pago==="pagado"?" · Cobrado el "+c.fecha_pago+" ("+c.metodo_pago+")":"");const button=document.createElement("button");button.type="button";button.className="btn light";button.textContent="Editar sesión";button.onclick=()=>abrirEditorSesionFichaAMR(id,c.id);row.append(desc,button);box.append(row);}}
}
document.addEventListener("DOMContentLoaded",()=>{const field=document.getElementById("pacienteId");if(!field)return;const parent=field.closest(".card")||field.parentElement;const panel=document.createElement("details");panel.id="amrSesionesPanel";panel.hidden=true;const summary=document.createElement("summary");summary.textContent="Sesiones";const body=document.createElement("div");body.id="amrSesionesPaciente";body.hidden=true;panel.append(summary,body);parent.append(panel);panel.addEventListener("toggle",()=>{if(panel.open)renderSesionesPaciente(field.value);});});

function newPaciente(){
  if(guardandoPaciente||gestionArchivoPacienteAMR||!puedeSalirVolanteMutuaAMR()||!puedeCambiarAnamnesisAMR()||!puedeCambiarWaFichaAMR())return false;
  limpiarAnamnesisAMR();limpiarFichaClinicaAMR();
  const titulo=document.getElementById?.("pacienteFormTitulo");
  if(titulo)titulo.textContent="Nuevo paciente";
  pacienteId.value="";renderSesionesPaciente(null);const panel=document.getElementById("amrSesionesPanel");if(panel)panel.open=false;
  pacNombre.value="";
  pacTelefono.value="";
  pacNif.value="";
  pacDireccion.value="";
  pacNotas.value="";mutuaSeleccionada=null;initMutuaUI();if(document.getElementById('amrTipoPaciente'))document.getElementById('amrTipoPaciente').value='privado';renderMutuaPaciente();
  marcarPacienteActivoAMR();return true;
}
function editPaciente(id){
  if(guardandoPaciente||gestionArchivoPacienteAMR||!puedeSalirVolanteMutuaAMR()||!puedeCambiarAnamnesisAMR()||!puedeCambiarWaFichaAMR())return false;
  const p=paciente(id);
  if(!p.id)return false;
  const titulo=document.getElementById?.("pacienteFormTitulo");
  if(titulo)titulo.textContent="Ficha de "+p.nombre;
  selectedPacienteId=id;
  pacienteId.value=p.id;renderSesionesPaciente(p.id);const panel=document.getElementById("amrSesionesPanel");if(panel&&!panel.hidden)panel.open=true;
  pacNombre.value=p.nombre||"";
  pacTelefono.value=p.telefono||"";
  pacNif.value=p.nif||"";
  pacDireccion.value=p.direccion||"";
  pacNotas.value=p.notas||"";mutuaSeleccionada=null;initMutuaUI();if(document.getElementById('amrTipoPaciente'))document.getElementById('amrTipoPaciente').value=p.tipo_paciente||'';renderMutuaPaciente();
  abrirAnamnesisAMR(p.id);abrirFichaClinicaAMR(p.id);
  marcarPacienteActivoAMR();return true;
}
let guardandoPaciente=false;
async function savePaciente(){
  if(guardandoPaciente||gestionArchivoPacienteAMR)return;
  if(guardandoWa)return alert("Espera a que termine el registro de WhatsApp.");
  if(waFichaTieneBorradorAMR()&&telefonoLimpio(pacTelefono.value)!==waFichaAMR?.tel)return alert("Antes de cambiar el teléfono, guarda el permiso o descarta el borrador de WhatsApp.");
  if(volantePendienteMutuaAMR())return alert("Adjunta primero el volante pendiente o quita el archivo seleccionado.");
  const anam=fichaAnamnesisAMR;if(vigenteAnamnesisAMR(anam)&&(anam.guardando||anam.subiendo||anam.cargada&&!igualesAnamnesisAMR(anam.base,valoresAnamnesisAMR())||anamElAMR("Archivo")?.files?.length))return alert("Guarda primero la anamnesis o el archivo pendiente antes de guardar los datos administrativos.");
  const id=pacienteId.value,epoch=accessEpoch;
  const data={
    nombre:pacNombre.value.trim(),
    telefono:pacTelefono.value,
    nif:pacNif.value,
    direccion:pacDireccion.value,
    notas:pacNotas.value
  };

  if(!["admin","fisio","recepcion"].includes(rolActual()))return alert("Tu perfil no permite guardar pacientes.");
  if(!data.nombre) return alert("Escribe el nombre del paciente");
  if(!esRecepcion()){initMutuaUI();data.tipo_paciente=document.getElementById("amrTipoPaciente")?.value||null;}

  const original=id?paciente(id):null;
  if(id && !original?.id)return alert("No se encuentra el paciente. Recarga la página.");
  if(id && data.nombre!==original.nombre && !confirm(`¿Cambiar el nombre de "${original.nombre}" a "${data.nombre}"? Si quieres dar de alta a otra persona, pulsa Cancelar y después Nuevo paciente.`))return;

  guardandoPaciente=true;
  let r;
  try{
  if(esRecepcion()){
    const {notas,...allowed}=data;
    r=await sb.rpc("amr_recepcion_pacientes",{p_clinica_id:clinicaId(),p_accion:id?"modificar":"crear",p_datos:{...allowed,...(id?{id:Number(id)}:{})}});
  }else if(id){
    r=await sb
      .from("pacientes")
      .update(data)
      .eq("id",Number(id)).eq("clinica_id",clinicaId()).select("id").single();
  }else{
    r=await sb
      .from("pacientes")
      .insert(withClinica(data)).select("id").single();
  }

  if(r.error)throw r.error;if(!r.data?.id)throw new Error("No se confirmó el paciente.");
  }catch(e){
    if(epoch===accessEpoch)alert("Error guardando paciente: "+e.message);
    return;
  }finally{
    guardandoPaciente=false;
  }

  if(epoch!==accessEpoch)return;
  newPaciente();

  try{await loadCloud()}catch(e){if(epoch===accessEpoch)alert("Paciente guardado, pero no se pudo recargar la lista. Recarga la página antes de volver a guardarlo: "+e.message);return;}
  if(epoch!==accessEpoch)return;
  alert(data.tipo_paciente==="fraternidad"?"Paciente guardado. Ábrelo en el listado para crear o gestionar su expediente.":"Paciente guardado");
}
// Solo un administrador activo gestiona el ciclo de vida de una ficha.
let gestionArchivoPacienteAMR=false;
function actualizarArchivoPacienteAMR(id){
 const p=paciente(id),box=document.getElementById("amrArchivoPaciente"),estado=document.getElementById("amrArchivoEstado"),btn=document.getElementById("amrArchivarPacienteBtn"),borrar=document.getElementById("amrEliminarPacienteBtn");
 if(!box)return;box.hidden=!p.id||!esAdmin();
 if(estado)estado.textContent=p.archivado_at?"Ficha archivada. Puedes recuperarla para asignar citas.":"Archivar oculta de la lista activa sin perder historia, documentos ni cobros.";
 if(btn){btn.textContent=p.archivado_at?"Recuperar paciente":"Archivar paciente";btn.disabled=gestionArchivoPacienteAMR;}
 if(borrar)borrar.disabled=gestionArchivoPacienteAMR;
}
function pacienteTieneActividadAMR(id){
 const p=paciente(id);return !!String(p.notas||"").trim()||[consentimientos,firmasSesiones,historias,facturas,tratamientosMutua].some(arr=>Array.isArray(arr)&&arr.some(x=>x.paciente_id==id));
}
function citasParaBorrarPacienteAMR(id){return citas.filter(c=>c.paciente_id==id).sort((a,b)=>Number(a.id)-Number(b.id))}
function citaProtegidaBorradoPacienteAMR(c){return !["Confirmada","Pendiente","Cancelada"].includes(c.estado)||c.estado_pago!=null||c.metodo_pago!=null||c.fecha_pago!=null||c.tratamiento_mutua_id!=null||firmasSesiones.some(f=>f.cita_id==c.id)}
async function gestionarArchivoPacienteAMR(accion,id=document.getElementById("pacienteId")?.value){
 const p=paciente(id);if(gestionArchivoPacienteAMR||guardandoPaciente||!esAdmin()||!p.id||String(p.id)!==String(document.getElementById("pacienteId")?.value))return;
 if(!["archivo","borrar"].includes(accion))return;
 if(!puedeSalirDatosPacienteAMR()||!puedeSalirVolanteMutuaAMR()||!puedeCambiarAnamnesisAMR()||!puedeCambiarWaFichaAMR())return;
 if(accion==="borrar")return borrarFichaErrorV28(p);
 const restaurar=!!p.archivado_at,vinculadas=citasParaBorrarPacienteAMR(p.id),futuras=vinculadas.filter(c=>["Confirmada","Pendiente"].includes(c.estado)&&c.fecha>=hoyCierreAMR());
 if(!Number.isSafeInteger(Number(p.id))||vinculadas.some(c=>!Number.isSafeInteger(Number(c.id))||Number(c.id)<1))return alert("No se pudo identificar la ficha o sus citas. Actualiza la lista.");
 const aviso=!restaurar&&futuras.length?"\nSe cancelarán "+futuras.length+" citas de hoy o futuras y se liberarán sus huecos. Las citas canceladas se conservan.":"";
 if(!confirm((restaurar?"¿Recuperar paciente? Las citas canceladas no se reactivan automáticamente.":"¿Archivar paciente? Se conserva toda su documentación y expediente.")+"\n"+p.nombre+aviso))return;
 const cid=clinicaId(),epoch=accessEpoch,pid=Number(p.id);let confirmado=false,r;
 gestionArchivoPacienteAMR=true;actualizarArchivoPacienteAMR(pid);
 try{
  if(!restaurar){
   r=await sb.rpc("amr_archivar_paciente_con_citas",{p_clinica_id:cid,p_paciente_id:pid,p_nombre:p.nombre,p_citas:futuras.map(c=>Number(c.id))});
   if(r.error)throw r.error;if(r.data?.id!=pid||!r.data.archivado_at||r.data.canceladas!==futuras.length)throw Error("No se confirmó el archivo.");
  }else{
   r=await sb.from("pacientes").update({archivado_at:null}).eq("id",pid).eq("clinica_id",cid).eq("archivado_at",p.archivado_at).select("id,archivado_at").single();
   if(r.error)throw r.error;if(r.data?.id!=pid||r.data.archivado_at!==null)throw Error("No se confirmó la recuperación.");
  }
  confirmado=true;if(epoch!==accessEpoch||clinicaId()!==cid)return;
  pacientes=pacientes.map(x=>x.id==pid?{...x,archivado_at:r.data.archivado_at}:x);
  const ids=new Set(futuras.map(c=>String(c.id)));
  if(!restaurar)citas=citas.map(c=>ids.has(String(c.id))?{...c,estado:"Cancelada"}:c);
  if(selectedPacienteId==pid)selectedPacienteId=null;
  const vista=document.getElementById("amrVistaPaciente");if(vista)vista.value="activos";
  if(document.getElementById("pacienteId")?.value==pid){limpiarAnamnesisAMR();limpiarFichaClinicaAMR();limpiarWaFichaAMR();pacienteId.value="";pacNombre.value="";pacTelefono.value="";pacNif.value="";pacDireccion.value="";pacNotas.value="";mutuaSeleccionada=null;const titulo=document.getElementById("pacienteFormTitulo");if(titulo)titulo.textContent="Nuevo paciente";const tipo=document.getElementById("amrTipoPaciente");if(tipo)tipo.value="privado";}
  render();await loadCloud();if(epoch===accessEpoch)alert(restaurar?"Paciente recuperado.":"Paciente archivado. "+futuras.length+" citas canceladas. Puedes recuperarlo en Archivados.");
 }catch(e){if(epoch===accessEpoch)alert((confirmado?"La operación se ha guardado, pero no se pudo actualizar la vista. Recarga la página. ":"No se pudo completar la operación. ")+(e.message||""))}
 finally{gestionArchivoPacienteAMR=false;if(epoch===accessEpoch)actualizarArchivoPacienteAMR(document.getElementById("pacienteId")?.value)}
}
async function deletePaciente(id){return gestionarArchivoPacienteAMR("borrar",id)}

function loadHistoriaToForm(){const pid=Number(histPaciente.value||selectedPacienteId||0); const h=historias.find(x=>x.paciente_id==pid)||{}; histMotivo.value=h.motivo||"";histExploracion.value=h.exploracion||"";histDiagnostico.value=h.diagnostico||"";histObjetivos.value=h.objetivos||"";histEjercicios.value=h.ejercicios||"";renderEvoluciones(h.evoluciones||[])}
function renderEvoluciones(evos){evolucionesList.innerHTML=(evos||[]).map(e=>`<div class="item"><b>${new Date(e.fecha).toLocaleString("es-ES")}</b><p>${escapeFactura(e.texto)}</p></div>`).join("")||"<p>Sin evoluciones.</p>"}
let guardandoHistoria=false;
async function guardarHistoriaPaciente(pid, campos={}, evolucion=null){
 if(guardandoHistoria)return null;
 if(!pid)return alert("Selecciona paciente");
 if(!["admin","fisio"].includes(rolActual()))return alert("Tu perfil no permite guardar historias clínicas.");
 const epoch=accessEpoch, clinic=clinicaId();
 guardandoHistoria=true;
 try{
   // Read the latest persisted history; never mutate the cached evolutions before confirmation.
   const current=await sb.from("historias_clinicas").select("*").eq("clinica_id",clinic).eq("paciente_id",pid).maybeSingle();
   if(current.error)throw current.error;
   if(epoch!==accessEpoch)return null;
   const anterior=current.data;
   const data={...campos,updated_at:new Date().toISOString()};
   if(evolucion){
     if(anterior?.evoluciones!=null && !Array.isArray(anterior.evoluciones))throw new Error("El formato de las evoluciones requiere revisión.");
     data.evoluciones=[{fecha:new Date().toISOString(),texto:evolucion},...(anterior?.evoluciones||[])];
   }
   let query;
   if(anterior){
     query=sb.from("historias_clinicas").update(data).eq("id",anterior.id).eq("clinica_id",clinic).eq("paciente_id",pid);
     query=anterior.updated_at==null?query.is("updated_at",null):query.eq("updated_at",anterior.updated_at);
   }else{
     query=sb.from("historias_clinicas").insert({...data,paciente_id:pid,clinica_id:clinic});
   }
   const result=await query.select("*").single();
   if(result.error){
     if(result.error.code==="PGRST116")throw new Error("No se pudo confirmar el guardado. La historia puede haber cambiado en otra sesión; vuelve a consultarla antes de reintentar.");
     throw result.error;
   }
   if(!result.data?.id)throw new Error("El servidor no ha confirmado la historia guardada.");
   if(epoch!==accessEpoch)return null;
   const index=historias.findIndex(h=>h.id==result.data.id);
   if(index<0)historias.push(result.data);else historias[index]=result.data;
   if(Number(histPaciente.value)===pid){
     try{renderEvoluciones(result.data.evoluciones||[]);}catch(e){alert("Historia guardada, pero no se pudo actualizar la pantalla. Recarga la historia para verla.");}
   }
   renovarFichaClinicaAMR(pid);
   return result.data;
 }catch(e){
   if(epoch===accessEpoch)alert("No se pudo guardar la historia: "+e.message+" El texto se conserva para que puedas revisarlo.");
   return null;
 }finally{
   guardandoHistoria=false;
 }
}
async function saveHistoria(){
 const pid=Number(histPaciente.value||0);
 const data={motivo:histMotivo.value,exploracion:histExploracion.value,diagnostico:histDiagnostico.value,objetivos:histObjetivos.value,ejercicios:histEjercicios.value};
 const saved=await guardarHistoriaPaciente(pid,data);
 if(saved)alert("Historia guardada");
}
async function addEvolucion(){
 const pid=Number(histPaciente.value||0), original=nuevaEvolucion.value, texto=original.trim();
 if(!pid||!texto)return alert("Selecciona paciente y escribe evolución");
 const saved=await guardarHistoriaPaciente(pid,{},texto);
 if(!saved)return;
 // Do not erase text typed while the request was running, or a different patient's draft.
 if(Number(histPaciente.value)===pid && nuevaEvolucion.value===original)nuevaEvolucion.value="";
 alert("Evolución guardada");
}

function renderLegalDoc(){const d=legalDocs[legalTipo.value]||legalDocs.rgpd; legalTitulo.textContent=d[0]; legalTexto.textContent=d[1];}
function setupFirma(){
 const c=document.getElementById("firmaCanvas");
 if(!c)return;

 const ctx=c.getContext("2d");

 function resize(){
   const r=c.getBoundingClientRect();
   const w=Math.max(300, Math.floor(r.width || c.parentElement?.clientWidth || 500));
   const h=230;
   if(c.width===w&&c.height===h&&c.dataset.ready)return;
   let old=null;
   if(c.width>0&&c.height>0){
     old=document.createElement("canvas");old.width=c.width;old.height=c.height;old.getContext("2d").drawImage(c,0,0);
   }
   c.width=w;
   c.height=h;

   ctx.lineWidth=3;
   ctx.lineCap="round";
   ctx.lineJoin="round";
   ctx.strokeStyle="#111827";

   if(old)ctx.drawImage(old,0,0,w,h);
 }

 resize();

 if(c.dataset.ready)return;
 c.dataset.ready="1";

 let drawing=false;

 function pos(e){
   const r=c.getBoundingClientRect();
   const p=e.touches?e.touches[0]:e;
   return {
     x:(p.clientX-r.left)*(c.width/r.width),
     y:(p.clientY-r.top)*(c.height/r.height)
   };
 }

 function start(e){
   drawing=true;
   const p=pos(e);
   ctx.beginPath();
   ctx.moveTo(p.x,p.y);
   e.preventDefault();
 }

 function move(e){
   if(!drawing)return;
   const p=pos(e);
   ctx.lineTo(p.x,p.y);
   ctx.stroke();
   e.preventDefault();
 }

 function end(){
   drawing=false;
 }

 c.addEventListener("mousedown",start);
 c.addEventListener("mousemove",move);
 window.addEventListener("mouseup",end);

 c.addEventListener("touchstart",start,{passive:false});
 c.addEventListener("touchmove",move,{passive:false});
 c.addEventListener("touchend",end,{passive:false});
 c.addEventListener("touchcancel",end,{passive:false});

 window.addEventListener("resize",()=>setTimeout(resize,150));
}
function clearFirma(){const c=firmaCanvas;c.getContext("2d").clearRect(0,0,c.width,c.height)}
function firmaData(){return firmaCanvas.toDataURL("image/png")}
let guardandoLegal=false;
async function saveLegal(){
 if(guardandoLegal)return;
 const epoch=accessEpoch;
 let confirmado=false;
 try{
  const clinica=clinicaId();
  if(!["admin","fisio"].includes(rolActual()))throw new Error("Tu perfil no permite guardar documentos firmados.");
  const pid=Number(legalPaciente.value),tipo=legalTipo.value;
  if(!pid || !paciente(pid).id)throw new Error("Selecciona paciente.");
  if(!Object.prototype.hasOwnProperty.call(legalDocs,tipo))throw new Error("Selecciona un tipo de documento válido.");
  if(!legalAcepta.checked)throw new Error("Marca aceptación.");
  const firma=firmaData(),notas=legalNotas.value;
  const tabla=tipo==="sesion"?"firmas_sesiones":"consentimientos";
  const data=tipo==="sesion"
   ?{paciente_id:pid,fecha:localISO(new Date()),hora:"",motivo:"Firma de sesión",importe:0,notas,firma,confirmado:true,created_at:new Date().toISOString()}
   :{paciente_id:pid,tipo,profesional:"Antonio Javier Martí Romero",centro:clinicaActiva?.nombre||"Clínica",notas,firma,aceptado:true,fecha:new Date().toISOString()};
  guardandoLegal=true;
  const result=await sb.from(tabla).insert(withClinica(data)).select("*").single();
  if(epoch!==accessEpoch)return;
  if(result.error)throw result.error;
  if(!result.data?.id || result.data.clinica_id!==clinica || result.data.paciente_id!==pid)throw new Error("El servidor no ha confirmado el documento.");
  confirmado=true;
  if(tipo==="sesion")firmasSesiones=[result.data,...firmasSesiones.filter(d=>d.id!==result.data.id)];
  else consentimientos=[result.data,...consentimientos.filter(d=>d.id!==result.data.id)];
  // A pending response must never erase a changed signature or another document's draft.
  if(Number(legalPaciente.value)===pid && legalTipo.value===tipo && legalNotas.value===notas && legalAcepta.checked && firmaData()===firma){
   clearFirma();legalAcepta.checked=false;
  }
  limpiarDocsAMR();renderLegalHistory();renovarFichaClinicaAMR(pid);
  alert("Documento guardado.");
 }catch(e){
  if(epoch===accessEpoch)alert(confirmado?"Documento guardado, pero no se pudo actualizar la pantalla. Recarga para consultarlo.":"No se pudo confirmar el documento: "+(e.message||e)+" La firma y las observaciones se conservan. Consulta el historial antes de reintentar.");
 }finally{guardandoLegal=false}
}

function renderLegalHistory(){const pid=Number(legalPaciente.value||0); const docs=[...consentimientos.filter(x=>x.paciente_id==pid&&!x.anulado_at),...firmasSesiones.filter(x=>x.paciente_id==pid&&!x.anulado_at).map(x=>({...x,tipo:"sesion"}))]; legalHistory.innerHTML=docs.map(d=>`<div class="item"><b>${escapeFactura(nombreDocumentoFichaAMR(d.tipo))}</b><p>${new Date(d.created_at||d.fecha).toLocaleString("es-ES")}</p></div>`).join("")||"<p>Sin documentos.</p>"}
function printLegal(){const p=paciente(Number(legalPaciente.value)); const d=legalDocs[legalTipo.value]; printArea.innerHTML=`<h1>AMR Clínicas Fisioterapia</h1><h2>${d[0]}</h2><p><b>Paciente:</b> ${p.nombre||""}</p><p>${d[1]}</p><p><b>Observaciones:</b> ${legalNotas.value}</p><img src="${firmaData()}" style="width:360px;border:1px solid #ddd;border-radius:12px">`; window.print();}



let guardandoFactura=false, facturaVisible=null, revisionFacturas=0;
function escapeFactura(value){
 return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function dineroFactura(value){
 return Number(value||0).toLocaleString("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2});
}
function fechaFactura(value){
 const match=String(value||"").match(/^(\d{4})-(\d{2})-(\d{2})$/);
 return match?match[3]+"/"+match[2]+"/"+match[1]:"Sin fecha registrada";
}
function accesoFacturas(escritura=false){
 const id=clinicaId();
 if(!(escritura?["admin","recepcion"]:["admin","recepcion","supervisor"]).includes(rolActual()))throw new Error("Tu perfil no permite esta operación de facturación.");
 return id;
}
async function crearFactura(){
 if(guardandoFactura)return;
 const epoch=accessEpoch;
 let confirmada=false;
 try{
  const clinica=accesoFacturas(true);
  const p=paciente(Number(facPaciente.value));
  const numero=facNumero.value.trim(),concepto=facConcepto.value.trim();
  const cantidad=Number(facCantidad.value),precio=Number(facPrecio.value);
  const total=Math.round((cantidad*precio+Number.EPSILON)*100)/100;
  if(!numero)throw new Error("Introduce el número de factura.");
  if(!p.id)throw new Error("Selecciona un paciente.");
   if(p.tipo_paciente==="fraternidad")throw new Error("Emite la factura de Fraternidad desde el expediente en la ficha del paciente, tras el alta.");
  if(!concepto)throw new Error("Introduce el concepto.");
  if(!facCantidad.value.trim() || !facPrecio.value.trim() || !Number.isFinite(cantidad) || cantidad<=0 || !Number.isFinite(precio) || precio<0 || Math.abs(precio*100-Math.round(precio*100))>0.000001 || !Number.isSafeInteger(Math.round(total*100)))throw new Error("Revisa cantidad y precio: cantidad mayor que cero y precio no negativo con hasta dos decimales.");
  guardandoFactura=true;
  facturaVisible=null;facturaPreview.innerHTML="";
  const previa=await sb.from("facturas").select("id").eq("clinica_id",clinica).eq("numero",numero).limit(1).maybeSingle();
  if(epoch!==accessEpoch)return;
  if(previa.error)throw previa.error;
  if(previa.data)throw new Error("Ese número ya está guardado. Actualiza el listado para consultarlo.");
  const result=await sb.from("facturas").insert(withClinica({numero,paciente_id:p.id,fecha:localISO(new Date()),concepto,cantidad,precio,total})).select("*").single();
  if(epoch!==accessEpoch)return;
  if(result.error){
   if(result.error.code==="23505")throw new Error("Ese número ya se ha guardado, posiblemente desde otro dispositivo. Actualiza el listado");
   throw result.error;
  }
  if(!result.data?.id || result.data.clinica_id!==clinica)throw new Error("El servidor no ha confirmado el registro.");
  confirmada=true;
  revisionFacturas++;
  facturas=[result.data,...facturas.filter(f=>f.id!==result.data.id)];
  if(facNumero.value.trim()===numero)facNumero.value="";
  renderFacturas();verFactura(result.data.id);
  alert("Factura guardada.");
 }catch(e){
  if(epoch===accessEpoch)alert(confirmada?"Factura guardada, pero no se pudo mostrar. Actualiza el listado.":"No se pudo confirmar la factura: "+(e.message||e)+". El formulario se conserva. Actualiza el listado antes de reintentar.");
 }finally{guardandoFactura=false}
}
async function cargarFacturas(){
 const epoch=accessEpoch,revision=++revisionFacturas;
 try{
  const clinica=accesoFacturas();
  const result=await sb.from("facturas").select("*").eq("clinica_id",clinica).order("id",{ascending:false});
  if(epoch!==accessEpoch || revision!==revisionFacturas)return;
  if(result.error)throw result.error;
  facturas=result.data||[];
  renderFacturas();
 }catch(e){if(epoch===accessEpoch)alert("No se pudo cargar el listado: "+(e.message||e))}
}
function renderFacturas(){
 const list=document.getElementById("facturasList");if(!list)return;
 if(!["admin","recepcion","supervisor"].includes(rolActual())){list.innerHTML="";return}
 const rows=facturas.filter(f=>f.clinica_id===clinicaActiva?.id);
 list.innerHTML=rows.length?rows.map(f=>`<div class="item"><b>Factura ${escapeFactura(f.numero||"Sin número")}</b><div>${escapeFactura(fechaFactura(f.fecha))} · ${escapeFactura((f.datos_fiscales?.receptor||paciente(f.paciente_id)).nombre||"Paciente no disponible")} · ${dineroFactura(f.total_liquido??f.total)} €</div><p>${escapeFactura(f.concepto)}${f.tratamiento_mutua_id?" · "+(f.estado_cobro==="pagada"?"Pagada":"Pendiente de cobro"):""}</p><button class="btn light" onclick="verFactura('${escapeFactura(String(f.id))}')">Ver / imprimir</button>${f.tratamiento_mutua_id&&f.estado_cobro==="pendiente"&&esAdmin()?`<button class="btn" onclick="cobrarFacturaMutua(${Number(f.id)})">Registrar cobro</button>`:""}</div>`).join(""):"<p>No hay facturas guardadas.</p>";
}
function verFactura(id){
 try{
  const clinica=accesoFacturas();
  const f=facturas.find(row=>String(row.id)===String(id) && row.clinica_id===clinica);
  if(!f)throw new Error("La factura no está en el listado. Actualízalo.");
  const p=f.datos_fiscales?.receptor||paciente(f.paciente_id);
  const emisor=f.datos_fiscales?.emisor;
  const empresa=emisor?`<b>${escapeFactura(emisor.nombre)}</b><br>${escapeFactura(emisor.comercial)}<br>${escapeFactura(emisor.direccion).replace(/\n/g,"<br>")}<br>Teléfonos: ${escapeFactura(emisor.telefono)}<br>NIF: ${escapeFactura(emisor.nif)}`:null;
  const {numero,concepto,cantidad,precio,total}=f;
   const mutua=f.datos_fiscales?.mutua,esMutua=!!f.tratamiento_mutua_id;
  const fecha=fechaFactura(f.fecha);
  const html = `
  <div id="facturaAMR" class="facturaAMR">
    ${f.datos_fiscales?"":'<p>Factura antigua sin copia de datos fiscales: se muestran los datos actuales del paciente.</p>'}
    <div class="facturaHeader">
      <div>
        <img src="${escapeFactura(window.AMR_LOGO || "")}" class="facturaLogo">
      </div>
      <div class="facturaEmpresa">
        ${empresa||`        <b>Antonio Javier Martí Romero</b><br>
        AMR Clínicas de Fisioterapia<br>
        Calle Pósito, 14. Padul. Granada<br>
        Calle Ruiseñor, 9 Bajo. Granada<br>
        Calle Señor de la Expiración 6, Bajo. Lanjarón<br>
        Teléfonos: 958773665 - 698344334<br>
        NIF: 74671815S`}

      </div>
    </div>

    <div class="facturaBar"></div>

    <div class="facturaDatos">
      <div>
        <b>${escapeFactura(p.nombre || "Paciente")}</b><br>
        NIF: ${escapeFactura(p.nif || "")}<br>
        ${escapeFactura(p.direccion || "")}
      </div>
      <div class="facturaNumero">
        <h1>FACTURA Nº ${escapeFactura(numero)}</h1>
        <p>${fecha}</p>
      </div>
    </div>

    <table class="facturaTabla">
      <thead>
        <tr>
          <th>Descripción</th>
          <th>Cantidad</th>
          <th>Precio unitario</th>
          <th>Total</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>${escapeFactura(concepto)}${esMutua&&mutua?`<br>Paciente: ${escapeFactura(mutua.paciente)}<br>Fecha de alta: ${escapeFactura(fechaFactura(mutua.fecha_alta))}<br>Sesiones: ${escapeFactura((mutua.sesiones||[]).map(fechaFactura).join(", "))}`:""}</td>
          <td>${escapeFactura(cantidad)}</td>
          <td>${dineroFactura(precio)}€</td>
          <td><b>${dineroFactura(total)}€</b></td>
        </tr>
      </tbody>
    </table>

    <div class="facturaTotales">
      <div><span>Subtotal:</span><b>${dineroFactura(total)} €</b></div>
      ${esMutua?`<div><span>IVA exento (art. 20.Uno.3º LIVA):</span><b>0,00 €</b></div><div><span>Retención IRPF (15%):</span><b>−${dineroFactura(f.retencion_irpf)} €</b></div>`:`<div><span>IRPF (0%):</span><b>0 €</b></div>`}
      <div class="facturaTotalFinal"><span>Total a pagar:</span><b>${dineroFactura(f.total_liquido??total)} €</b></div>
    </div>

    <div class="facturaFooter">
      <img src="${escapeFactura(window.AMR_LOGO || "")}">
      <div>AMR<br><span>Clínicas de Fisioterapia</span></div>
    </div>
  </div>

  <div class="row facturaActions">
    <button class="btn" onclick="imprimirFacturaAMR()">Imprimir / PDF</button>
    <button class="btn light" onclick="descargarFacturaAMR()">Guardar archivo</button>
  </div>
  `;


  facturaVisible={id:f.id,numero:f.numero,html:html.slice(0,html.indexOf('<div class="row facturaActions">'))};
  facturaPreview.innerHTML=html;
 }catch(e){alert(e.message||e)}
}
function documentoFactura(imprimir=false){
 if(!facturaVisible){alert("Selecciona una factura guardada.");return null}
 return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Factura ${escapeFactura(facturaVisible.numero)}</title><style>${estilosFactura}</style></head><body>${facturaVisible.html}${imprimir?'<script>window.onload=function(){window.print();}</script>':""}</body></html>`;
}
function imprimirFacturaAMR(){
 const html=documentoFactura(true);if(!html)return;
 const ventana=window.open("","_blank");
 if(!ventana)return alert("Permite las ventanas emergentes para imprimir.");
 ventana.document.write(html);ventana.document.close();
}
function descargarFacturaAMR(){
 const html=documentoFactura();if(!html)return;
 const blob=new Blob([html],{type:"text/html;charset=utf-8"}),url=URL.createObjectURL(blob);
 const a=document.createElement("a");a.href=url;
 a.download="Factura_AMR_"+String(facturaVisible.numero||facturaVisible.id).replace(/[^a-zA-Z0-9._-]/g,"_")+".html";
 document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}

const estilosFactura="body{margin:0;background:white}*{box-sizing:border-box}.facturaAMR{\n  background:white!important;\n  color:#1f2937!important;\n  max-width:900px;\n  margin:22px auto;\n  padding:38px 44px;\n  border-radius:22px;\n  box-shadow:0 18px 45px rgba(15,23,42,.08);\n  font-family:Arial,Helvetica,sans-serif;\n}\n.facturaHeader{\n  display:flex;\n  justify-content:space-between;\n  gap:24px;\n  align-items:flex-start;\n}\n.facturaLogo{\n  width:165px;\n  height:165px;\n  object-fit:contain;\n}\n.facturaEmpresa{\n  text-align:right;\n  color:#4b5563;\n  font-size:14px;\n  line-height:1.55;\n}\n.facturaEmpresa b{\n  color:#111827;\n  font-size:16px;\n}\n.facturaBar{\n  height:11px;\n  border-radius:999px;\n  margin:26px 0 30px;\n  background:linear-gradient(90deg,#0f8f94 0 36%,#9ca3af 36% 70%,#111827 70%);\n}\n.facturaDatos{\n  display:flex;\n  justify-content:space-between;\n  gap:24px;\n  align-items:flex-start;\n  font-size:16px;\n  line-height:1.5;\n}\n.facturaNumero{\n  text-align:right;\n}\n.facturaNumero h1{\n  margin:0;\n  font-size:30px;\n  color:#0f8f94;\n}\n.facturaNumero p{\n  margin:6px 0 0;\n  color:#4b5563;\n}\n.facturaTabla{\n  width:100%;\n  border-collapse:collapse;\n  margin-top:34px;\n  font-size:15px;\n}\n.facturaTabla th{\n  background:#0f8f94;\n  color:white;\n  padding:12px;\n  text-align:center;\n}\n.facturaTabla th:first-child{\n  text-align:left;\n}\n.facturaTabla td{\n  padding:20px 12px;\n  border-bottom:1px solid #e5e7eb;\n  text-align:center;\n}\n.facturaTabla td:first-child{\n  text-align:left;\n}\n.facturaTotales{\n  width:320px;\n  margin:42px 0 0 auto;\n  font-size:17px;\n  line-height:1.9;\n}\n.facturaTotales div{\n  display:flex;\n  justify-content:space-between;\n}\n.facturaTotalFinal{\n  border-top:2px solid #0f8f94;\n  margin-top:8px;\n  padding-top:8px;\n  font-size:20px;\n}\n.facturaFooter{\n  margin-top:54px;\n  display:flex;\n  align-items:center;\n  justify-content:center;\n  gap:12px;\n  color:#0f8f94;\n  font-weight:900;\n}\n.facturaFooter img{\n  width:70px;\n  height:70px;\n  object-fit:contain;\n}\n.facturaFooter span{\n  font-size:13px;\n  letter-spacing:2px;\n  font-weight:600;\n}\n.facturaActions{\n  justify-content:center;\n  margin-bottom:20px;\n}\n@media print{\n  body *{visibility:hidden!important}\n  .facturaAMR,.facturaAMR *{visibility:visible!important}\n  .facturaAMR{\n    position:absolute;\n    left:0;\n    top:0;\n    width:100%;\n    box-shadow:none!important;\n    border-radius:0!important;\n  }\n}\n\n\n";

/* ===== WhatsApp PRO ===== */
function telefonoLimpio(t){
  let x=String(t||"").replace(/\D/g,"");
  if(x.startsWith("00"))x=x.slice(2);
  if((x.startsWith("6")||x.startsWith("7"))&&x.length===9)x="34"+x;
  return x;
}

function fillProSelects(){
 const el=document.getElementById("iaPaciente");
 if(el){const old=el.value;el.innerHTML='<option value="">Seleccionar paciente</option>'+pacientes.map(p=>'<option value="'+Number(p.id)+'">'+escapeFactura(p.nombre)+'</option>').join("");el.value=old||selectedPacienteId||""}
 sincronizarWaFichaAMR();
}

function puedeWaFichaAMR(){return !!clinicaActiva?.id&&puedeVerSeccion("pacientes")&&puedeVerSeccion("whatsappPro")}
function idWaFichaAMR(){
 if(!puedeWaFichaAMR())return 0;
 const pid=Number(document.getElementById("pacienteId")?.value||0),p=paciente(pid);
 return Number.isSafeInteger(pid)&&pid>0&&p.id==pid&&(p.clinica_id==null||p.clinica_id==clinicaActiva.id)?pid:0;
}
function waPacienteActualAMR(){const pid=idWaFichaAMR();return pid&&Number(document.getElementById("waPaciente")?.value)===pid?pid:0}
function waElAMR(id){return document.getElementById("wa"+id)}
function limpiarWaFichaAMR(){
 revisionWa++;waFichaAMR=null;
 const panel=document.getElementById("amrWhatsAppFicha");if(panel){panel.hidden=true;panel.open=false}
 for(const k of ["Paciente","Cita"]){const el=waElAMR(k);if(el){el.innerHTML="";el.value=""}}
 for(const k of ["Mensaje","Fuente"]){const el=waElAMR(k);if(el)el.value=""}
 const tipo=waElAMR("Tipo");if(tipo)tipo.value="recordatorio";
 const permiso=waElAMR("Permiso");if(permiso){permiso.checked=false;permiso.disabled=true}
 for(const k of ["Fuente","GuardarPermiso","Simular","Enviar"]){const el=waElAMR(k);if(el)el.disabled=true}
 const registro=waElAMR("Registro");if(registro)registro.innerHTML="";
 const estado=waElAMR("AutoEstado");if(estado)estado.textContent="Envío automático desactivado. Conexión de Meta pendiente.";
}
function waFichaTieneBorradorAMR(){
 const s=waFichaAMR;if(!s||s.pid!==waPacienteActualAMR())return false;
 return (!!waElAMR("Mensaje")&&waElAMR("Mensaje").value!==s.mensajeBase)||
  (s.permisoCargado&&(!!waElAMR("Permiso")?.checked!==s.permisoBase||String(waElAMR("Fuente")?.value||"")!==s.fuenteBase));
}
function puedeCambiarWaFichaAMR(){
 if(guardandoWa){alert("Espera a que termine el registro de WhatsApp.");return false}
 return !waFichaTieneBorradorAMR()||confirm("Hay cambios de WhatsApp sin guardar. ¿Descartarlos y cambiar de ficha?");
}
function sincronizarWaFichaAMR(){
 const section=document.getElementById("whatsappPro"),card=document.getElementById("amrPacienteFicha");
 if(!section||!card)return;
 let panel=document.getElementById("amrWhatsAppFicha");
 if(!panel){
  panel=document.createElement("details");panel.id="amrWhatsAppFicha";panel.hidden=true;
  const summary=document.createElement("summary");summary.textContent="WhatsApp PRO";
  section.classList.remove("section","active");section.hidden=false;panel.append(summary,section);card.append(panel);
  panel.addEventListener("toggle",()=>{if(panel.open&&waPacienteActualAMR()&&!waFichaAMR?.permisoCargado&&!guardandoWa)cargarWaAutomatico()});
 }
 const pid=idWaFichaAMR();
 if(!pid){if(waFichaAMR||!panel.hidden)limpiarWaFichaAMR();return}
 const p=paciente(pid),cid=clinicaActiva.id,tel=telefonoLimpio(p.telefono);
 if(!waFichaAMR||waFichaAMR.pid!==pid||waFichaAMR.cid!==cid||waFichaAMR.tel!==tel||waFichaAMR.epoch!==accessEpoch){
  limpiarWaFichaAMR();waFichaAMR={pid,cid,tel,epoch:accessEpoch,mensajeBase:"",permisoBase:false,fuenteBase:"",permisoCargado:false};
  const sel=waElAMR("Paciente");sel.innerHTML='<option value="'+pid+'">'+escapeFactura(p.nombre)+'</option>';sel.value=String(pid);sel.disabled=true;
  panel.hidden=false;renderWaCitas();generarWhatsappPro();
 }else{panel.hidden=false;renderWaCitas()}
 const enviar=waElAMR("Enviar");if(enviar)enviar.disabled=esSupervisor();
}
function citasWaFichaAMR(pid){
 return pid?citas.filter(c=>c.paciente_id==pid&&c.estado!=="Cancelada"&&(c.clinica_id==null||c.clinica_id==clinicaActiva.id)).sort((a,b)=>(a.fecha+a.hora).localeCompare(b.fecha+b.hora)):[];
}
function renderWaCitas(){
 const sel=waElAMR("Cita");if(!sel)return;
 const pid=waPacienteActualAMR(),old=sel.value,arr=citasWaFichaAMR(pid);
 sel.innerHTML=arr.map(c=>'<option value="'+Number(c.id)+'">'+escapeFactura(c.fecha+" · "+c.hora)+'</option>').join("")||'<option value="">Sin citas</option>';
 sel.value=arr.some(c=>String(c.id)===old)?old:String((arr.find(c=>c.fecha>=localISO(new Date()))||arr.at(-1))?.id||"");
 const c=arr.find(x=>x.id==sel.value),clave=c?[c.id,c.fecha,c.hora].join("|"):"";
 if(waFichaAMR){
  if(waFichaAMR.citaClave!==undefined&&waFichaAMR.citaClave!==clave){
   const msg=waElAMR("Mensaje"),tipo=waElAMR("Tipo")?.value;
   if(msg&&["recordatorio","confirmacion"].includes(tipo)){msg.value="";waFichaAMR.mensajeBase=""}
  }
  waFichaAMR.citaClave=clave;
 }
}
function generarWhatsappPro(){
 const pid=waPacienteActualAMR();if(!pid)return;
 const p=paciente(pid),c=citasWaFichaAMR(pid).find(x=>x.id==waElAMR("Cita")?.value),tipo=waElAMR("Tipo")?.value||"recordatorio";
 const fecha=c?.fecha?new Date(c.fecha+"T12:00:00").toLocaleDateString("es-ES",{weekday:"long",day:"2-digit",month:"long"}):"",hora=c?.hora||"";
 const ubicacion="AMR Clínicas de Fisioterapia. Calle Pósito 14, Padul / Calle Ruiseñor 9 Bajo, Granada / Calle Señor de la Expiración 6 Bajo, Lanjarón.";
 const nombre=p.nombre||"",textos={
  recordatorio:c?`Hola ${nombre}, te recordamos tu cita en AMR Clínicas de Fisioterapia el ${fecha} a las ${hora}. Si necesitas cambiarla, avísanos con antelación. Gracias.`:"",
  confirmacion:c?`Hola ${nombre}, tu cita queda confirmada para el ${fecha} a las ${hora} en AMR Clínicas de Fisioterapia. Muchas gracias.`:"",
  ubicacion:`Hola ${nombre}, te enviamos la ubicación de AMR Clínicas de Fisioterapia: ${ubicacion}.`,
  seguimiento:`Hola ${nombre}, ¿cómo te encuentras tras la sesión? Si necesitas contactar con nosotros, estamos a tu disposición.`,
  ejercicios:`Hola ${nombre}, te enviamos las indicaciones de ejercicios pautados. Cualquier duda nos escribes.`,
  empresa:`Hola ${nombre}, desde AMR Clínicas nos ponemos en contacto contigo para el seguimiento acordado.`
 };
 const msg=waElAMR("Mensaje");if(msg){msg.value=textos[tipo]||"";if(waFichaAMR){waFichaAMR.mensajeBase=msg.value;waFichaAMR.citaClave=c?[c.id,c.fecha,c.hora].join("|"):""}}
}
function abrirWhatsappPro(){
 const pid=waPacienteActualAMR();if(!pid||!["admin","fisio","recepcion"].includes(rolActual()))return;
 const tel=telefonoLimpio(paciente(pid).telefono),msg=String(waElAMR("Mensaje")?.value||"").trim(),tipo=waElAMR("Tipo")?.value;
 if(!/^\d{8,15}$/.test(tel))return alert("Este paciente no tiene teléfono válido.");
 if(["recordatorio","confirmacion"].includes(tipo)&&!citasWaFichaAMR(pid).some(c=>c.id==waElAMR("Cita")?.value))return alert("Selecciona una cita válida de este paciente.");
 if(!msg)return alert("Genera o escribe el mensaje primero.");
 window.open("https://wa.me/"+tel+"?text="+encodeURIComponent(msg),"_blank","noopener,noreferrer");
}
function abrirWaFichaDesdeNavegacionAMR(){
 if(!puedeWaFichaAMR()||!idWaFichaAMR())return;
 showSection("pacientes");irApartadoFichaAMR("amrWhatsAppFicha");
}

/* ===== IA Clínica local ===== */
function historiaPaciente(pid){
  return (historias||[]).find(h=>h.paciente_id==pid)||{};
}

function generarIAClinica(){
  const pid=Number(document.getElementById("iaPaciente")?.value||selectedPacienteId||0);
  const p=paciente(pid);
  const h=historiaPaciente(pid);
  const tipo=document.getElementById("iaTipo")?.value||"evolucion";
  const notas=document.getElementById("iaNotas")?.value||"";
  let texto="";

  if(tipo==="evolucion"){
    texto=`Evolución de sesión - ${p.nombre||"Paciente"}\n\nMotivo principal: ${h.motivo||"No especificado"}.\nExploración/estado actual: ${h.exploracion||"Pendiente de completar"}.\nTratamiento realizado: ${notas||"Tratamiento de fisioterapia adaptado a la evolución del paciente."}\nRespuesta del paciente: buena tolerancia, sin incidencias relevantes salvo las indicadas.\nPlan: continuar progresión según tolerancia, reforzar ejercicios domiciliarios y reevaluar en próxima sesión.`;
  }

  if(tipo==="ejercicios"){
    texto=`Ejercicios domiciliarios - ${p.nombre||"Paciente"}\n\nObjetivo: ${h.objetivos||"mejorar función, dolor y movilidad"}.\n\n1. Movilidad suave de la zona afectada: 2 series de 10 repeticiones.\n2. Activación muscular controlada: 2-3 series de 8-12 repeticiones.\n3. Ejercicio funcional progresivo según tolerancia.\n4. Estiramiento suave si no aumenta dolor.\n\nIndicaciones: realizar sin dolor intenso, respiración controlada y parar si aparece mareo, dolor agudo o empeoramiento claro.\n\nNotas: ${notas}`;
  }

  if(tipo==="informe"){
    texto=`Informe clínico breve\n\nPaciente: ${p.nombre||""}\nMotivo de consulta: ${h.motivo||""}\nExploración: ${h.exploracion||""}\nDiagnóstico fisioterapéutico: ${h.diagnostico||""}\nTratamiento realizado / plan: ${notas||h.objetivos||""}\nEjercicios pautados: ${h.ejercicios||""}\n\nSe recomienda continuar seguimiento fisioterapéutico y reevaluación según evolución clínica.`;
  }

  if(tipo==="empresa"){
    texto=`Informe orientado a empresa\n\nTrabajador/paciente: ${p.nombre||""}\nObjetivo: favorecer recuperación funcional, reducir limitaciones y prevenir recaídas que puedan aumentar el riesgo de baja laboral.\n\nSituación funcional: ${h.motivo||"en seguimiento fisioterapéutico"}.\nIntervención realizada: ${notas||"tratamiento de fisioterapia, educación terapéutica y ejercicios de readaptación"}.\nRecomendación: continuar plan de recuperación, adaptar cargas si procede y mantener seguimiento hasta estabilización funcional.\n\nEste informe no sustituye valoración médica laboral.`;
  }

  if(tipo==="justificante"){
    texto=`Justificante de asistencia\n\nSe hace constar que ${p.nombre||"el paciente"} ha asistido a sesión de fisioterapia en AMR Clínicas de Fisioterapia en la fecha indicada.\n\nMotivo/sesión: ${notas||"tratamiento de fisioterapia"}.\n\nAMR Clínicas de Fisioterapia\nAntonio Javier Martí Romero`;
  }

  iaResultado.value=texto;
}

function copiarIA(){
  const t=document.getElementById("iaResultado")?.value||"";
  navigator.clipboard?.writeText(t);
  alert("Texto copiado.");
}

async function guardarIAComoEvolucion(){
 const pid=Number(document.getElementById("iaPaciente")?.value||selectedPacienteId||0);
 const texto=(document.getElementById("iaResultado")?.value||"").trim();
 if(!pid||!texto)return alert("Selecciona paciente y genera texto.");
 const saved=await guardarHistoriaPaciente(pid,{},texto);
 if(saved)alert("Guardado como evolución.");
}

const __oldRenderPro = render;
render = function(){
  __oldRenderPro();
  fillProSelects();
  aplicarPermisosVisuales();
};

/* ===== Usuarios / roles SaaS ===== */
function rolActual(){return usuarioClinica?.activo===true && rolesPermitidos.includes(usuarioClinica.rol)?usuarioClinica.rol:null;}
function esAdmin(){return rolActual()==="admin";}
function esFisio(){return rolActual()==="fisio";}
function esRecepcion(){return rolActual()==="recepcion";}
function esSupervisor(){return rolActual()==="supervisor";}

async function cargarUsuariosClinica(){
 if(!esAdmin()||!clinicaActiva?.id||recuperacionBloqueadaAMR())return false;
 const epoch=accessEpoch,cid=clinicaId();
 try{
  const r=await sb.from("usuarios_clinica").select("*").eq("clinica_id",cid).order("id",{ascending:true});
  if(epoch!==accessEpoch||!esAdmin()||clinicaActiva?.id!==cid)return false;
  if(r.error)throw r.error;
  usuariosClinica=r.data||[];renderUsuariosClinica();return true;
 }catch{if(epoch===accessEpoch)mensajeUsuariosAMR("No se pudo actualizar la lista. Puedes volver a intentarlo.");return false}
}

const seccionesRol={
 admin:["dashboard","agenda","revisionAsistenciaSec","pacientes","fraternidadSec","historia","legal","documentosSec","facturas","gastosSec","whatsappPro","iaClinica","configClinica","usuariosSec","auditoriaSec"],
 fisio:["dashboard","agenda","revisionAsistenciaSec","pacientes","historia","legal","documentosSec","whatsappPro","iaClinica"],
 recepcion:["dashboard","agenda","pacientes","facturas","whatsappPro"],
 supervisor:["dashboard","agenda","revisionAsistenciaSec","pacientes","fraternidadSec","historia","legal","documentosSec","facturas","gastosSec","whatsappPro","iaClinica","auditoriaSec"]
};
function puedeVerSeccion(id){return (seccionesRol[rolActual()]||[]).includes(id==="contabilidad"?"facturas":id)}
function aplicarPermisosVisuales(){
 const rol=rolActual();
 document.querySelectorAll("nav button").forEach(btn=>{
   const id=btn.getAttribute("onclick")?.match(/showSection\('([^']+)'/)?.[1];
   if(id)btn.style.display=puedeVerSeccion(id)?"":"none";
 });
 document.querySelectorAll("[data-role='admin']").forEach(el=>{el.style.display=esAdmin()?"":"none"});
 const adminOnly=!(esAdmin());
 document.querySelectorAll("[onclick^='deleteCita(']").forEach(el=>el.style.display=adminOnly?"none":"");
 document.querySelectorAll("[onclick^='deletePaciente(']").forEach(el=>el.style.display="none");
 // Notes and appointment reason are not part of the reception RPC projection.
 for(const id of ["pacNotas","citaMotivo"]){
   const el=document.getElementById(id);if(!el)continue;
   el.disabled=rol==="recepcion" || rol==="supervisor";
   el.style.display=rol==="recepcion"?"none":"";
   if(el.previousElementSibling?.tagName==="LABEL")el.previousElementSibling.style.display=el.style.display;
 }
 const readOnly=rol==="supervisor";
 document.querySelectorAll("[onclick='savePaciente()'],[onclick='saveCita()'],[onclick='saveHistoria()'],[onclick='addEvolucion()'],[onclick='saveLegal()'],[onclick='crearFactura()'],[onclick='guardarIAComoEvolucion()']").forEach(el=>el.disabled=readOnly);
}
let guardandoUsuarioAMR=false;
const rolesPersonalAMR=["fisio","recepcion","supervisor"];
const uuidPersonalAMR=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function mensajeUsuariosAMR(texto,ok=false){
 const el=document.getElementById("amrUsuariosMsg");if(el){el.textContent=texto;el.className=ok?"amr-auth-ok":"error"}
}
function usuarioGestionableAMR(u){
 return esAdmin()&&!recuperacionBloqueadaAMR()&&!!u&&u.clinica_id==clinicaActiva?.id&&rolesPersonalAMR.includes(u.rol)&&u.auth_user_id!==usuarioClinica?.auth_user_id;
}
function renderUsuariosClinica(){
 const box=document.getElementById("usuariosList");if(!box)return;
 if(!esAdmin()){box.textContent="Solo el administrador puede gestionar usuarios.";return}
 box.innerHTML=usuariosClinica.filter(u=>u.clinica_id==clinicaActiva?.id&&Number.isSafeInteger(Number(u.id))).map(u=>{
  const id=Number(u.id),protegido=!usuarioGestionableAMR(u),estado=u.activo===true;
  return '<div class="item"><b>'+escapeFactura(u.nombre||"Usuario")+'</b><p>Rol: '+escapeFactura(({admin:"Administrador",fisio:"Fisioterapeuta",recepcion:"Recepción",supervisor:"Supervisor"})[u.rol]||"Sin rol")+' · <span class="userBadge '+(estado?'':'off')+'">'+(estado?"Activo":"Inactivo")+'</span></p><p>'+escapeFactura(u.auth_user_id?"Cuenta de acceso vinculada":"Sin cuenta de acceso vinculada")+'</p>'+(protegido?'<p>Cuenta protegida</p>':'<div class="row"><button type="button" class="btn light" onclick="editarUsuarioClinica('+id+')" '+(guardandoUsuarioAMR?"disabled":"")+'>Editar</button><button type="button" class="btn ghost" onclick="toggleUsuarioClinica('+id+')" '+(guardandoUsuarioAMR?"disabled":"")+'>'+(estado?"Desactivar":"Activar")+'</button><button type="button" class="btn light" style="color:#a12727" onclick="eliminarUsuarioClinicaV28('+id+')" '+(guardandoUsuarioAMR?"disabled":"")+'>Eliminar usuario</button></div>')+'</div>';
 }).join("")||"<p>No hay usuarios registrados en esta clínica.</p>";
}
function modoUsuarioAMR(){
 const modo=document.getElementById("usrModo")?.value||"invitar",edit=!!document.getElementById("usrNombre")?.dataset.editId;
 const email=document.getElementById("amrUsrEmailBox"),uuid=document.getElementById("amrUsrUuidBox"),modoBox=document.getElementById("amrUsrModoBox");
 if(email)email.hidden=edit||modo!=="invitar";if(uuid)uuid.hidden=edit||modo!=="vincular";if(modoBox)modoBox.hidden=edit;
 const titulo=document.getElementById("amrUsrTitulo"),btn=document.getElementById("amrUsrGuardar");
 if(titulo)titulo.textContent=edit?"Editar trabajador":"Añadir trabajador";
 if(btn)btn.textContent=edit?"Guardar cambios":modo==="invitar"?"Enviar invitación":"Vincular cuenta";
}
function nuevoUsuarioClinicaAMR(){
 if(guardandoUsuarioAMR)return;
 for(const id of ["usrNombre","usrAuthId","usrEmail"]){const el=document.getElementById(id);if(el)el.value=""}
 const n=document.getElementById("usrNombre");if(n?.dataset)delete n.dataset.editId;
 for(const [id,v] of [["usrModo","invitar"],["usrRol","fisio"],["usrActivo","true"]]){const e=document.getElementById(id);if(e)e.value=v}
 modoUsuarioAMR();
}
function editarUsuarioClinica(id){
 if(guardandoUsuarioAMR)return;
 const u=usuariosClinica.find(x=>x.id==id);if(!usuarioGestionableAMR(u))return;
 usrNombre.value=u.nombre||"";usrAuthId.value=u.auth_user_id||"";usrRol.value=u.rol;usrActivo.value=String(u.activo===true);usrNombre.dataset.editId=String(id);modoUsuarioAMR();mensajeUsuariosAMR("");
}
function bloqueoUsuariosAMR(v){
 guardandoUsuarioAMR=v;
 for(const id of ["usrNombre","usrModo","usrEmail","usrAuthId","usrRol","usrActivo","amrUsrGuardar","amrUsrNuevo","amrUsrActualizar"]){const e=document.getElementById(id);if(e)e.disabled=v}
 renderUsuariosClinica();
}
async function guardarUsuarioClinica(){
 if(guardandoUsuarioAMR||!esAdmin()||recuperacionBloqueadaAMR())return;
 const cid=clinicaId(),epoch=accessEpoch,editId=usrNombre.dataset.editId,nombre=usrNombre.value.trim(),rol=usrRol.value,activo=usrActivo.value==="true",modo=document.getElementById("usrModo")?.value||"invitar";
 if(!nombre||nombre.length>120||!rolesPersonalAMR.includes(rol))return mensajeUsuariosAMR("Indica nombre y un rol de personal.");
 const target=editId?usuariosClinica.find(x=>x.id==editId):null;
 if(editId&&!usuarioGestionableAMR(target))return mensajeUsuariosAMR("Esta cuenta está protegida.");
 const email=String(document.getElementById("usrEmail")?.value||"").trim(),uuid=String(usrAuthId.value||"").trim();
 if(!editId&&modo==="invitar"&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254))return mensajeUsuariosAMR("Introduce un correo válido.");
 if(!editId&&modo==="vincular"&&!uuidPersonalAMR.test(uuid))return mensajeUsuariosAMR("Introduce el UUID de una cuenta existente de Supabase Auth.");
 if(!editId&&modo==="vincular"&&usuariosClinica.some(u=>u.clinica_id==cid&&u.auth_user_id?.toLowerCase()===uuid.toLowerCase()))return mensajeUsuariosAMR("Esta cuenta ya está vinculada. Edítala o actívala desde la lista.");
 const vigente=()=>epoch===accessEpoch&&esAdmin()&&!recuperacionBloqueadaAMR()&&clinicaActiva?.id===cid;
 bloqueoUsuariosAMR(true);mensajeUsuariosAMR("Guardando…");
 try{
  let miembro;
  if(editId){
   const r=await sb.from("usuarios_clinica").update({nombre,rol,activo}).eq("id",Number(editId)).eq("clinica_id",cid).select("id,clinica_id,auth_user_id,rol,activo").single();
   if(r.error)throw Error("No se pudo guardar. Comprueba los permisos y vuelve a intentarlo.");
   miembro=r.data;
  }else{
   const body={modo,clinica_id:cid,nombre,rol,activo,...(modo==="invitar"?{email}:{auth_user_id:uuid})};
   const r=await sb.functions.invoke("amr-usuarios",{body});
   if(!vigente())return;
   if(r.error||!r.data?.ok){
    let detalle=r.data;try{if(r.error?.context?.json)detalle=await r.error.context.json()}catch{}
    if(!vigente())return;
    if(detalle?.codigo==="enviado_sin_vinculo"&&uuidPersonalAMR.test(detalle.auth_user_id||"")){
     document.getElementById("usrModo").value="vincular";usrAuthId.value=detalle.auth_user_id;modoUsuarioAMR();
     throw Error("Invitación solicitada, pero no se pudo asignar el acceso. Pulsa Vincular cuenta para completar el alta; no reenvíes la invitación.");
    }
    const mensajes={correo_existente:"La cuenta ya existe. Usa Vincular cuenta existente.",correo_no_enviado:"No se pudo enviar la invitación. Revisa la configuración del correo de Supabase.",ya_vinculado:"La cuenta ya está vinculada a esta clínica.",cuenta_invalida:"No se encontró una cuenta válida con ese UUID.",no_autorizado:"Tu cuenta no tiene autorización para esta operación."};
    throw Error(mensajes[detalle?.codigo]||"No se pudo crear el acceso. Comprueba la conexión y la configuración de usuarios.");
   }
   miembro=r.data.member;
  }
  if(!vigente())return;
  if(!miembro?.id||miembro.clinica_id!=cid||miembro.rol!==rol||miembro.activo!==activo||(editId&&(miembro.id!=editId||miembro.auth_user_id!==target.auth_user_id)))throw Error("La operación no está confirmada. Actualiza la lista antes de repetirla.");
  bloqueoUsuariosAMR(false);nuevoUsuarioClinicaAMR();
  const actualizada=await cargarUsuariosClinica();
  if(vigente())mensajeUsuariosAMR((editId?"Cambios guardados.":modo==="invitar"?"Invitación solicitada y acceso asignado.":"Cuenta vinculada.")+(actualizada?"":" No se pudo actualizar la lista; pulsa Actualizar."),true);
 }catch(e){if(vigente())mensajeUsuariosAMR(e.message||"No se pudo guardar el usuario.")}
 finally{if(vigente())bloqueoUsuariosAMR(false)}
}
async function toggleUsuarioClinica(id){
 if(guardandoUsuarioAMR||!esAdmin()||recuperacionBloqueadaAMR())return;
 const u=usuariosClinica.find(x=>x.id==id);if(!usuarioGestionableAMR(u))return mensajeUsuariosAMR("La cuenta de administración está protegida.");
 const activo=u.activo!==true,epoch=accessEpoch,cid=clinicaId();
 if(!confirm((activo?"¿Activar":"¿Desactivar")+" el acceso de "+(u.nombre||"este trabajador")+"?"))return;
 const vigente=()=>epoch===accessEpoch&&esAdmin()&&!recuperacionBloqueadaAMR()&&clinicaActiva?.id===cid;
 bloqueoUsuariosAMR(true);mensajeUsuariosAMR("Actualizando estado…");
 try{
  const r=await sb.from("usuarios_clinica").update({activo}).eq("id",Number(id)).eq("clinica_id",cid).select("id,clinica_id,activo").single();
  if(!vigente())return;
  if(r.error||r.data?.id!=id||r.data.clinica_id!=cid||r.data.activo!==activo)throw Error("No se ha confirmado el cambio. Revisa los permisos y actualiza la lista.");
  u.activo=activo;
  const actualizada=await cargarUsuariosClinica();if(vigente())mensajeUsuariosAMR((activo?"Usuario activado.":"Usuario desactivado; ya no tendrá acceso a esta clínica.")+(actualizada?"":" Actualiza la lista para comprobar el estado."),true);
 }catch(e){if(vigente())mensajeUsuariosAMR(e.message||"No se pudo cambiar el estado.")}
 finally{if(vigente())bloqueoUsuariosAMR(false)}
}

/* ===== Auditoría SaaS ===== */
async function usuarioActualUUID(){
  try{
    const {data}=await sb.auth.getSession();
    return data?.session?.user?.id || null;
  }catch(e){return null;}
}

async function registrarLog(accion, tabla, registro_id, detalle){
  // La auditoría se registra en Supabase mediante triggers de PostgreSQL.
  // Se conserva esta función para compatibilidad con llamadas antiguas.
  return true;
}

async function cargarLogsSistema(){
  if(!esAdmin()&&!esSupervisor()){logsSistema=[];return;}
  const box=document.getElementById("logsList");
  try{
    const id=clinicaId();
    const r=await sb.from("logs_sistema")
      .select("*")
      .eq("clinica_id",id)
      .order("created_at",{ascending:false})
      .limit(150);
    if(r.error) throw r.error;
    logsSistema=r.data||[];
    renderLogsSistema();
  }catch(e){
    logsSistema=[];
    if(box) box.innerHTML=`<p><b>No se pudo cargar la auditoría.</b><br>${e?.message||e}</p>`;
  }
}

function logIcono(tabla,accion){
  if(accion==="firmar")return "✍️";
  if(accion==="facturar")return "💶";
  if(tabla==="pacientes")return "👤";
  if(tabla==="citas")return "📅";
  if(tabla==="historias_clinicas")return "📋";
  if(tabla==="usuarios_clinica")return "🔐";
  if(accion==="borrar")return "🗑️";
  return "📝";
}

function renderLogsSistema(){
  const box=document.getElementById("logsList");
  if(!box)return;

  const accion=document.getElementById("logFiltroAccion")?.value||"";
  const tabla=document.getElementById("logFiltroTabla")?.value||"";
  const q=(document.getElementById("logBuscar")?.value||"").toLowerCase();

  let arr=[...(logsSistema||[])];
  if(accion)arr=arr.filter(x=>x.accion===accion);
  if(tabla)arr=arr.filter(x=>x.tabla===tabla);
  if(q)arr=arr.filter(x=>String(x.detalle||"").toLowerCase().includes(q) || String(x.tabla||"").toLowerCase().includes(q));

  box.innerHTML=arr.map(l=>`
    <div class="item logItem">
      <div class="logIcon">${logIcono(l.tabla,l.accion)}</div>
      <div>
        <b>${l.detalle||"Acción registrada"} <span class="logAction">${l.accion||""}</span></b>
        <div class="logMeta">${new Date(l.created_at).toLocaleString("es-ES")} · ${l.tabla||""} · ID ${l.registro_id||"-"}</div>
      </div>
    </div>
  `).join("") || "<p>No hay actividad registrada todavía.</p>";
}

function exportarLogsSistema(){
  const accion=document.getElementById("logFiltroAccion")?.value||"";
  const tabla=document.getElementById("logFiltroTabla")?.value||"";
  const q=(document.getElementById("logBuscar")?.value||"").toLowerCase();

  let arr=[...(logsSistema||[])];
  if(accion)arr=arr.filter(x=>x.accion===accion);
  if(tabla)arr=arr.filter(x=>x.tabla===tabla);
  if(q)arr=arr.filter(x=>String(x.detalle||"").toLowerCase().includes(q) || String(x.tabla||"").toLowerCase().includes(q));

  if(!arr.length){
    alert("No hay registros de auditoría para exportar.");
    return;
  }

  const cabecera="Fecha y hora | Acción | Módulo | Registro | Detalle\n";
  const txt=cabecera+arr.map(l =>
    `${new Date(l.created_at).toLocaleString("es-ES")} | ${l.accion||""} | ${l.tabla||""} | ${l.registro_id||""} | ${l.detalle||""}`
  ).join("\n");

  const blob=new Blob([txt],{type:"text/plain;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;
  a.download=`auditoria_clinica_${new Date().toISOString().slice(0,10)}.txt`;
  a.style.display="none";
  document.body.appendChild(a);
  a.click();
  setTimeout(()=>{
    a.remove();
    URL.revokeObjectURL(url);
  },1000);
}


/* Preparación únicamente: no conecta con Meta ni envía mensajes. */
let revisionWa=0,guardandoWa=false,waFichaAMR=null;
async function cargarWaAutomatico(conservarBorrador=false){
 const box=document.getElementById("waAutoEstado");if(!box)return;
 const pid=waPacienteActualAMR();if(!pid)return;
 const epoch=accessEpoch,revision=++revisionWa,clinic=clinicaId();
 const s=waFichaAMR;
 const vigenteContexto=()=>epoch===accessEpoch&&revision===revisionWa&&clinic===clinicaActiva?.id&&waPacienteActualAMR()===pid;
 if(s?.permisoCargado&&!conservarBorrador&&(waPermiso.checked!==s.permisoBase||waFuente.value!==s.fuenteBase)&&!confirm("¿Descartar los cambios de permiso sin guardar?"))return;
 if(!conservarBorrador){waPermiso.checked=false;waFuente.value=""}
 waPermiso.disabled=true;waFuente.disabled=true;waGuardarPermiso.disabled=true;
 waSimular.disabled=!esAdmin();waRegistro.innerHTML="";
 box.textContent="Envío automático desactivado. Conexión de Meta pendiente.";
 try{
  const [permiso,registro]=await Promise.all([
   pid?sb.from("whatsapp_permisos").select("*").eq("clinica_id",clinic).eq("paciente_id",pid).maybeSingle():Promise.resolve({data:null}),
   sb.from("whatsapp_recordatorios").select("clinica_id,paciente_id,estado,mensaje,programado_para").eq("clinica_id",clinic).eq("paciente_id",pid).order("created_at",{ascending:false}).limit(50)
  ]);
  if(!vigenteContexto())return;
  if(permiso.error)throw permiso.error;if(registro.error)throw registro.error;
  const p=paciente(pid),a=permiso.data;
  if(a&&(a.clinica_id!=null&&a.clinica_id!=clinic||a.paciente_id!=null&&a.paciente_id!=pid))throw Error("El permiso no corresponde a esta ficha.");
  const vigente=a?.permitido===true && a.telefono===telefonoLimpio(p.telefono);
  if(!conservarBorrador){waPermiso.checked=vigente;waFuente.value=a?.fuente||""}
  if(s){s.permisoBase=vigente;s.fuenteBase=a?.fuente||"";s.permisoCargado=true}
  const editable=!!p.id && ["admin","fisio","recepcion"].includes(rolActual());
  waPermiso.disabled=!editable;waFuente.disabled=!editable;waGuardarPermiso.disabled=!editable;
  if(a?.permitido && !vigente)box.textContent+=" El teléfono ha cambiado: registra de nuevo el permiso.";
  waRegistro.innerHTML=(registro.data||[]).filter(r=>r.paciente_id==pid&&r.clinica_id==clinic).map(r=>'<div class="item"><b>'+(r.estado==="simulado"?"Simulación · no enviado":"Cancelado · no enviado")+'</b><p>'+escapeFactura(r.mensaje)+'</p><p>Recordatorio previsto: '+escapeFactura(new Date(r.programado_para).toLocaleString("es-ES",{timeZone:"Europe/Madrid"}))+'</p></div>').join("")||"<p>No hay simulaciones ni envíos registrados.</p>";
 }catch(e){if(vigenteContexto())box.textContent="Envío desactivado. No se pudo cargar la preparación: "+(e.message||e)}
}
async function guardarWaPermiso(){
 if(guardandoWa)return;
 const epoch=accessEpoch,pid=waPacienteActualAMR(),permitido=waPermiso.checked,fuente=waFuente.value.trim();
 try{
  if(!["admin","fisio","recepcion"].includes(rolActual()))throw new Error("Tu perfil no permite registrar permisos.");
  if(!pid || !paciente(pid).id)throw new Error("Selecciona paciente.");
  if(!fuente)throw new Error("Indica cómo y cuándo se obtuvo o retiró el permiso.");
  guardandoWa=true;
  const result=await sb.rpc("amr_whatsapp_permiso",{p_clinica_id:clinicaId(),p_paciente_id:pid,p_permitido:permitido,p_fuente:fuente});
  if(epoch!==accessEpoch)return;
  if(result.error)throw result.error;
  if(!result.data || result.data.paciente_id!==pid || result.data.permitido!==permitido)throw new Error("No se ha confirmado el permiso.");
  if(waPacienteActualAMR()!==pid)return;
  if(waFichaAMR){waFichaAMR.permisoBase=permitido;waFichaAMR.fuenteBase=fuente;waFichaAMR.permisoCargado=true;}
  alert("Permiso registrado. El envío automático continúa desactivado.");
  if(waPermiso.checked===permitido && waFuente.value.trim()===fuente){waFuente.value=fuente;await cargarWaAutomatico(true)}
 }catch(e){if(epoch===accessEpoch)alert("No se pudo registrar el permiso: "+(e.message||e))}
 finally{guardandoWa=false}
}
async function simularWaRecordatorios(){
 if(guardandoWa)return;
 const epoch=accessEpoch;
 try{
  if(!esAdmin()||!waPacienteActualAMR())throw new Error("Solo administración puede generar la simulación desde una ficha.");
  guardandoWa=true;
  const result=await sb.rpc("amr_whatsapp_simular",{p_clinica_id:clinicaId()});
  if(epoch!==accessEpoch)return;
  if(result.error)throw result.error;
  alert("Simulación terminada: "+result.data+" recordatorios nuevos. No se ha enviado ningún WhatsApp.");
  await cargarWaAutomatico(true);
 }catch(e){if(epoch===accessEpoch)alert("No se pudo completar la simulación: "+(e.message||e))}
 finally{guardandoWa=false}
}


/* ===== Fraternidad-Muprespa ===== */
function mutuaPuedeEditar(){return !!clinicaActiva&&["admin","fisio"].includes(rolActual())}

function mutuaSeleccion(){const pid=Number(document.getElementById("pacienteId")?.value||0);return tratamientosMutua.find(t=>t.id==mutuaSeleccionada&&t.paciente_id==pid&&t.clinica_id==clinicaActiva?.id)||null}

function initMutuaUI(){
 const field=document.getElementById("pacNombre");if(!field||document.getElementById("amrTipoPacienteBox"))return;
 const box=document.createElement("div");box.id="amrTipoPacienteBox";box.hidden=true;
 box.innerHTML='<label for="amrTipoPaciente">Tipo de paciente</label><select id="amrTipoPaciente"><option value="">Sin clasificar</option><option value="privado" selected>Privado</option><option value="fraternidad">Fraternidad-Muprespa</option></select>';
 field.insertAdjacentElement("afterend",box);
 const panel=document.createElement("div");panel.id="amrMutuaPanel";panel.hidden=true;panel.style.cssText="margin:16px 0;padding:16px;border:1px solid #8da99e;border-radius:14px;min-width:0";
 const card=field.closest(".card")||field.parentElement;card.append(panel);
 document.getElementById("amrTipoPaciente").addEventListener("change",()=>{if(!puedeSalirVolanteMutuaAMR()){document.getElementById("amrTipoPaciente").value=paciente(Number(document.getElementById("pacienteId")?.value||0)).tipo_paciente||"fraternidad";return}mutuaSeleccionada=null;renderMutuaPaciente()});
}

function renderMutuaPaciente(){
 const panel=document.getElementById("amrMutuaPanel"),box=document.getElementById("amrTipoPacienteBox"),type=document.getElementById("amrTipoPaciente");if(!panel||!box||!type)return;
 const allowed=!!clinicaActiva&&["admin","fisio","supervisor"].includes(rolActual()),editable=mutuaPuedeEditar();
 box.hidden=!allowed;type.disabled=!editable;panel.replaceChildren();panel.hidden=true;mutuaPlan=null;if(!allowed){limpiarVolanteMutuaAMR();hojaMutuaAMR=null;return}
 const pid=Number(document.getElementById("pacienteId")?.value||0),p=paciente(pid),episodes=tratamientosMutua.filter(t=>t.paciente_id==pid&&t.clinica_id==clinicaActiva?.id);
 if(type.value!=="fraternidad"&&p.tipo_paciente!=="fraternidad"&&!episodes.length){limpiarVolanteMutuaAMR();hojaMutuaAMR=null;return}
 panel.hidden=false;
 if(!p.id||p.tipo_paciente!=="fraternidad"&&!episodes.length){panel.innerHTML="<h3>Fraternidad-Muprespa</h3><p>Guarda primero el paciente con el tipo Fraternidad. Después abre su ficha para crear el expediente.</p>";limpiarVolanteMutuaAMR();hojaMutuaAMR=null;return}
 const active=episodes.find(t=>t.estado==="activo");
 let t=mutuaSeleccion();
 if(mutuaSeleccionada!=="nuevo"&&!t){t=active||episodes[0]||null;mutuaSeleccionada=t?.id??"nuevo";}
 if(mutuaSeleccionada==="nuevo"&&active){t=active;mutuaSeleccionada=active.id;}
 const canCreate=editable&&p.tipo_paciente==="fraternidad"&&!active,canEdit=editable&&(!t||t.estado==="activo")&&p.tipo_paciente==="fraternidad";
 const rows=t?citas.filter(c=>c.tratamiento_mutua_id==t.id):[],done=rows.filter(c=>c.estado==="Realizada"),pending=rows.filter(c=>["Confirmada","Pendiente"].includes(c.estado)),remaining=t&&t.estado==="activo"?Math.max(0,Number(t.sesiones_autorizadas)-rows.filter(c=>c.estado!=="Cancelada").length):0;
 const invoice=t?facturas.find(f=>f.tratamiento_mutua_id==t.id):null;
 const options=episodes.map(x=>`<option value="${Number(x.id)}"${t?.id==x.id?" selected":""}>${escapeFactura(x.expediente)} — ${x.estado==="alta"?"Alta":"En tratamiento"}</option>`).join("");
 const total=done.length*19,irpf=Math.round(total*15)/100,net=total-irpf;
 panel.innerHTML=`<h3>Fraternidad-Muprespa</h3>
 ${episodes.length?`<label for="amrMutuaSelector">Expediente</label><select id="amrMutuaSelector" onchange="mutuaCambiar(this.value)">${options}${canCreate?`<option value="nuevo"${!t?" selected":""}>+ Nuevo expediente</option>`:""}</select>`:""}
 ${!t&&!canCreate?"<p>No hay expediente disponible.</p>":`<div class="form"><label for="amrExpediente">Número de expediente</label><input id="amrExpediente" maxlength="100" value="${escapeFactura(t?.expediente||"")}" ${canEdit?"":"disabled"}><label for="amrAutorizadas">Sesiones autorizadas</label><input type="number" id="amrAutorizadas" min="1" max="100" step="1" value="${Number(t?.sesiones_autorizadas||10)}" ${canEdit?"":"disabled"}>${canEdit?`<button type="button" class="btn light" onclick="guardarExpedienteMutua()">${t?"Guardar expediente":"Crear expediente"}</button>`:""}</div>`}
 ${t?`<p><b>Estado: ${t.estado==="alta"?"Alta · "+fechaFactura(t.fecha_alta):"En tratamiento"}</b></p>
 <div id="amrVolanteMutuaSlot"></div>
 <p>Realizadas: <b>${done.length}</b> · Programadas: <b>${pending.length}</b> · Por agendar: <b>${remaining}</b></p>
 <p>Importe realizado: <b>${dineroFactura(total)} €</b> · Neto previsto: <b>${dineroFactura(net)} €</b></p>
 ${rows.length?`<details><summary>Ver sesiones de este expediente (${rows.length})</summary><div class="list">${rows.slice().sort((a,b)=>a.fecha.localeCompare(b.fecha)||String(a.hora).localeCompare(String(b.hora))).map(c=>`<div class="item"><b>${escapeFactura(fechaFactura(c.fecha))} · ${escapeFactura(c.hora)}</b><p>${estadoSesion(c)}</p><button class="btn light" type="button" onclick="editCita(${Number(c.id)})">Abrir en agenda</button></div>`).join("")}</div></details>`:""}
 ${canEdit&&t.estado==="activo"?`<hr><h4>Programar sesiones</h4>${remaining>0?`<div class="form"><label>Primera fecha<input type="date" id="amrMutuaInicio" value="${localISO(new Date())}"></label><label>Hora de cada cita<input type="time" id="amrMutuaHora" value="09:00"></label><label>Número de sesiones<input type="number" id="amrMutuaCantidad" min="1" max="${remaining}" value="${remaining}"></label><label>Festivos o cierres que se excluyen<input id="amrMutuaExcluir" placeholder="AAAA-MM-DD, AAAA-MM-DD"></label><p>Se saltan sábados, domingos, festivos oficiales del municipio, cierres en esa hora y fechas que indiques.</p><button type="button" class="btn light" onclick="previsualizarMutua()">Previsualizar fechas</button><div id="amrMutuaPreview" role="status"></div><button type="button" class="btn" id="amrMutuaAgendar" onclick="programarMutua()" disabled>Agendar sesiones</button></div>`:"<p>Todas las sesiones autorizadas están programadas o realizadas.</p>"}<hr><button type="button" class="btn" onclick="altaMutua()">Dar alta al tratamiento</button><p>Puedes dar el alta en cualquier momento. Se conservarán las sesiones realizadas y, tras confirmar, se cancelarán las citas pendientes del expediente.</p>`:""}
 ${t.estado==="alta"?(done.length===0&&!invoice?`<hr><p>No hay sesiones realizadas en el listado. Si el expediente se cerró sin asistencia, no procede factura ni hoja de firmas.</p><button id="amrMutuaHojaFirmas" class="btn light" type="button" onclick="descargarHojaMutuaAMR()">Comprobar sesiones y hoja de firmas</button><p id="amrMutuaHojaEstado" role="status" aria-live="polite"></p>`:`<hr><h4>Hoja de asistencia y firmas</h4><p>Fechas de las sesiones realizadas, con casillas para firma manuscrita.</p><button id="amrMutuaHojaFirmas" type="button" class="btn light" onclick="descargarHojaMutuaAMR()">Descargar hoja de firmas (PDF)</button><p id="amrMutuaHojaEstado" role="status" aria-live="polite"></p><hr><h4>Factura del tratamiento</h4>${invoice?`<p>Factura ${escapeFactura(invoice.numero)} · ${invoice.estado_cobro==="pagada"?"Pagada":"Pendiente de cobro"} · ${dineroFactura(invoice.total_liquido)} €</p><button class="btn light" type="button" onclick="abrirFacturaMutua(${Number(invoice.id)})">Ver factura</button>`:esAdmin()?`<p>${done.length} × 19,00 € = ${dineroFactura(total)} €<br>Retención 15 %: −${dineroFactura(irpf)} €<br><b>Total a cobrar: ${dineroFactura(net)} €</b></p><label>Número de factura<input id="amrMutuaNumero" maxlength="100" placeholder="Número correlativo"></label><button class="btn" type="button" onclick="crearFacturaMutua()">Emitir factura</button>`:"<p>Administración puede emitir la factura.</p>"}`):""}`:""}
 `;
 if(t)montarVolanteMutuaAMR(panel,t);else limpiarVolanteMutuaAMR();
 if(hojaMutuaAMR&&!contextoMutuaVigenteAMR(hojaMutuaAMR))hojaMutuaAMR=null;
 if(hojaMutuaAMR){const b=document.getElementById("amrMutuaHojaFirmas");if(b)b.disabled=true}
}

function mutuaCambiar(v){
 const destino=v==="nuevo"?"nuevo":Number(v);if(String(destino)===String(mutuaSeleccionada))return;
 if(!puedeSalirVolanteMutuaAMR()){const select=document.getElementById("amrMutuaSelector");if(select)select.value=String(mutuaSeleccionada??"");return}
 mutuaSeleccionada=destino;renderMutuaPaciente();
}

async function guardarExpedienteMutua(){
 if(guardandoMutua||!mutuaPuedeEditar())return;
 const p=paciente(Number(document.getElementById("pacienteId").value)),t=mutuaSeleccion(),exp=document.getElementById("amrExpediente")?.value.trim(),n=Number(document.getElementById("amrAutorizadas")?.value);
 if(p.tipo_paciente!=="fraternidad"||!exp||exp.length>100||!Number.isInteger(n)||n<1||n>100)return alert("Indica un expediente y entre 1 y 100 sesiones autorizadas.");
 const epoch=accessEpoch;guardandoMutua=true;
 try{const data={expediente:exp,sesiones_autorizadas:n},r=await(t?sb.from("tratamientos_mutua").update(data).eq("id",t.id).eq("clinica_id",clinicaId()).eq("estado","activo"):sb.from("tratamientos_mutua").insert(withClinica({...data,paciente_id:p.id}))).select("id").single();if(r.error||!r.data?.id)throw r.error||Error("No se confirmó el expediente");if(epoch!==accessEpoch)return;mutuaSeleccionada=r.data.id;await loadCloud();alert("Expediente guardado.");}catch(e){if(epoch===accessEpoch)alert("No se pudo confirmar el expediente: "+e.message);}finally{guardandoMutua=false}
}

function fechasMutua(inicio,n,excluir,hora){
 if(!festivosCargados||!bloqueosCargados||!clinicaActiva?.municipio_festivos)throw Error('Configura o actualiza el calendario laboral en Agenda.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(inicio)||!Number.isInteger(n)||n<1||n>100)throw Error("Revisa la fecha y el número de sesiones.");
 let d=new Date(inicio+"T12:00:00");if(Number.isNaN(d.getTime())||localISO(d)!==inicio)throw Error("Fecha de inicio inválida.");
 const omit=new Set(excluir);const result=[];
 for(let i=0;i<730&&result.length<n;i++,d=addDays(d,1)){const iso=localISO(d);if(!anioFestivosCompleto(d.getFullYear()))throw Error("Calendario oficial de "+d.getFullYear()+" aún no disponible.");if(d.getDay()!==0&&d.getDay()!==6&&!omit.has(iso)&&!festivosDia(iso).length&&!bloqueoHora(iso,hora))result.push(iso)}
 if(result.length!==n)throw Error("No hay suficientes días disponibles.");
 return result;
}

function leerPlanMutua(){
 const t=mutuaSeleccion();if(!t||t.estado!=="activo")throw Error("Selecciona un expediente activo.");
 const val=id=>document.getElementById(id)?.value||"";
 const inicio=val("amrMutuaInicio"),hora=val("amrMutuaHora"),n=Number(val("amrMutuaCantidad")),excluir=[...new Set(val("amrMutuaExcluir").split(/[\s,;]+/).filter(Boolean))];
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)||excluir.length>400||excluir.some(x=>!/^\d{4}-\d{2}-\d{2}$/.test(x)||Number.isNaN(Date.parse(x+"T12:00:00"))||localISO(new Date(x+"T12:00:00"))!==x))throw Error("Revisa fecha, hora y exclusiones (AAAA-MM-DD).");
 const resto=Number(t.sesiones_autorizadas)-citas.filter(c=>c.tratamiento_mutua_id==t.id&&c.estado!=="Cancelada").length;if(n>resto)throw Error("Superas las sesiones autorizadas restantes.");
 const fechas=fechasMutua(inicio,n,excluir,hora);
 const choque=citas.find(c=>c.estado!=="Cancelada"&&fechas.includes(c.fecha)&&(String(c.hora||"").slice(0,5)===hora||c.tratamiento_mutua_id==t.id));
 if(choque)throw Error("Hay una cita que coincide el "+fechaFactura(choque.fecha)+". Cambia la hora o excluye ese día.");
 return {tid:t.id,inicio,hora,n,excluir,fechas};
}

function previsualizarMutua(){
 const preview=document.getElementById("amrMutuaPreview"),btn=document.getElementById("amrMutuaAgendar");if(!preview||!btn)return;
 mutuaPlan=null;btn.disabled=true;try{const plan=leerPlanMutua();mutuaPlan=plan;preview.textContent=plan.n+" sesiones a las "+plan.hora+": "+plan.fechas.map(fechaFactura).join(", ");btn.disabled=false;}catch(e){preview.textContent=e.message;}
}

async function programarMutua(){
 if(guardandoMutua||!mutuaPuedeEditar())return;
 let plan;try{plan=leerPlanMutua();if(!mutuaPlan||JSON.stringify(mutuaPlan)!==JSON.stringify(plan))throw Error("Previsualiza las fechas antes de agendar.");}catch(e){alert(e.message);return}
 if(!confirm("¿Agendar "+plan.n+" sesiones? Del "+fechaFactura(plan.fechas[0])+" al "+fechaFactura(plan.fechas.at(-1))+" a las "+plan.hora+"."))return;
 const epoch=accessEpoch;guardandoMutua=true;
 try{const r=await sb.rpc("amr_programar_mutua_festivos",{p_clinica_id:clinicaId(),p_tratamiento_id:plan.tid,p_inicio:plan.inicio,p_hora:plan.hora,p_cantidad:plan.n,p_excluir:plan.excluir,p_fechas_previstas:plan.fechas});if(r.error)throw r.error;if(!Array.isArray(r.data)||r.data.length!==plan.n)throw Error("No se confirmó la serie");if(epoch!==accessEpoch)return;await loadCloud();alert(plan.n+" sesiones guardadas en la agenda.");}catch(e){if(epoch===accessEpoch)alert("No se pudo confirmar la serie: "+e.message+". Actualiza antes de reintentar.");}finally{guardandoMutua=false}
}

// Read the actual server state before asking for confirmation. The RPC validates
// the exact same IDs again and closes/cancels in a single transaction.
async function altaMutua(){
 if(guardandoMutua||!mutuaPuedeEditar())return;
 if(volantePendienteMutuaAMR())return alert("Adjunta primero el volante pendiente o quita el archivo seleccionado.");
 const t=mutuaSeleccion();if(!t||t.estado!=="activo")return;
 const epoch=accessEpoch,cid=clinicaId(),pid=t.paciente_id,tid=t.id;
 const vigente=()=>epoch===accessEpoch&&mutuaPuedeEditar()&&clinicaId()===cid&&String(mutuaSeleccion()?.id)===String(tid)&&String(mutuaSeleccion()?.paciente_id)===String(pid);
 guardandoMutua=true;let altaConfirmada=false,mensaje="";
 try{
  const q=await sb.from("citas").select("id,clinica_id,paciente_id,tratamiento_mutua_id,estado,fecha,estado_pago").eq("clinica_id",cid).eq("paciente_id",pid).eq("tratamiento_mutua_id",tid).neq("estado","Cancelada").order("id",{ascending:true}).limit(101);
  if(!vigente())return;
  if(q.error)throw q.error;
  const rows=q.data;if(!Array.isArray(rows)||rows.length>100)throw Error("No se pudo verificar el listado completo de sesiones.");
  const hechas=[],pendientes=[],ids=new Set();let anteriores=0;
  const hoy=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  for(const c of rows){
   const id=Number(c.id);if(!Number.isSafeInteger(id)||id<1||ids.has(id)||String(c.clinica_id)!==String(cid)||String(c.paciente_id)!==String(pid)||String(c.tratamiento_mutua_id)!==String(tid))throw Error("Hay sesiones de otro expediente o duplicadas.");
   ids.add(id);
   if(c.estado==="Realizada"){if(!fechaHojaMutuaValidaAMR(c.fecha)||c.fecha>hoy)throw Error("Revisa las fechas de las sesiones realizadas.");hechas.push(id)}
   else if(["Confirmada","Pendiente"].includes(c.estado)){if(c.estado_pago==="pagado")throw Error("Revisa los cobros de las citas pendientes.");pendientes.push(id);if(c.fecha<=hoy)anteriores++}
   else throw Error("Hay un estado de sesión no reconocido.");
  }
  hechas.sort((a,b)=>a-b);pendientes.sort((a,b)=>a-b);
  if(volantePendienteMutuaAMR())return alert("Adjunta primero el volante pendiente o quita el archivo seleccionado.");
  const msg="¿Dar el alta al expediente "+t.expediente+"?\n\nSesiones realizadas que se conservan: "+hechas.length+".\nCitas pendientes que se cancelarán y liberarán en agenda: "+pendientes.length+
   (anteriores?" (incluye "+anteriores+" citas de hoy o anteriores sin confirmar; revisa si se realizaron).":".")+
   "\n"+(hechas.length?"Solo se facturarán las sesiones realizadas.":"Se cerrará sin factura ni firmas de sesiones.")+"\nEl expediente quedará cerrado; no se borrará ninguna cita.";
  if(!confirm(msg)||!vigente())return;
  const r=await sb.rpc("amr_alta_mutua_anticipada",{p_clinica_id:cid,p_tratamiento_id:tid,p_paciente_id:pid,p_realizadas:hechas,p_cancelar:pendientes});
  if(r.error)throw r.error;
  const d=r.data;
  if(!d||String(d.id)!==String(tid)||String(d.clinica_id)!==String(cid)||String(d.paciente_id)!==String(pid)||d.estado!=="alta"||!fechaHojaMutuaValidaAMR(d.fecha_alta)||Number(d.realizadas)!==hechas.length||Number(d.canceladas)!==pendientes.length)throw Error("El servidor no confirmó el resultado de forma completa.");
  altaConfirmada=true;mensaje="Alta registrada. "+hechas.length+" sesiones realizadas conservadas y "+pendientes.length+" citas canceladas."+(hechas.length?" Ya puedes descargar la hoja de firmas y emitir la factura.":" No hay sesiones que facturar.");
  if(epoch!==accessEpoch||clinicaActiva?.id!==cid)return;
  // Actualiza el expediente local inmediatamente, incluso si falla la recarga.
  tratamientosMutua=tratamientosMutua.map(x=>String(x.id)===String(tid)&&String(x.clinica_id)===String(cid)&&String(x.paciente_id)===String(pid)?{...x,estado:"alta",fecha_alta:d.fecha_alta}:x);
  const cancellable=new Set(pendientes.map(String));citas=citas.map(x=>String(x.tratamiento_mutua_id)===String(tid)&&String(x.clinica_id)===String(cid)&&String(x.paciente_id)===String(pid)&&cancellable.has(String(x.id))?{...x,estado:"Cancelada"}:x);
  await loadCloud();if(epoch===accessEpoch)alert(mensaje);
 }catch(e){if(epoch===accessEpoch)alert(altaConfirmada?mensaje+" Actualiza la ficha para consultar el resultado.":"No se pudo confirmar el alta: "+(e.message||e)+". Actualiza y revisa antes de reintentar.")}
 finally{guardandoMutua=false}
}

async function crearFacturaMutua(){
 if(guardandoMutua||guardandoFactura||!esAdmin())return;const t=mutuaSeleccion(),numero=document.getElementById("amrMutuaNumero")?.value.trim();
 if(!t||t.estado!=="alta"||!numero||numero.length>100)return alert("Indica el número de factura de un expediente de alta.");
 if(facturas.some(f=>f.tratamiento_mutua_id==t.id))return alert("Este expediente ya está facturado.");
 const done=citas.filter(c=>c.tratamiento_mutua_id==t.id&&c.estado==="Realizada").length;
 if(!confirm("¿Emitir la factura "+numero+" para "+done+" sesiones de Fraternidad? El importe se calcula y protege en el servidor."))return;
 const epoch=accessEpoch;guardandoMutua=true;let guardada=false;
 try{const r=await sb.from("facturas").insert(withClinica({paciente_id:t.paciente_id,tratamiento_mutua_id:t.id,numero})).select("*").single();if(r.error||!r.data?.id)throw r.error||Error("Factura no confirmada");guardada=true;if(epoch!==accessEpoch)return;await loadCloud();abrirFacturaMutua(r.data.id);alert("Factura de Fraternidad emitida.");}catch(e){if(epoch===accessEpoch)alert(guardada?"Factura emitida. Actualiza el listado para consultarla.":"No se pudo confirmar la factura: "+e.message+". Actualiza el listado antes de reintentar.");}finally{guardandoMutua=false}
}

function abrirFacturaMutua(id){if(!puedeVerSeccion("facturas"))return;showSection("facturas");verFactura(id)}

async function cobrarFacturaMutua(id){
 if(guardandoMutua||!esAdmin())return;const f=facturas.find(x=>x.id==id&&x.tratamiento_mutua_id&&x.estado_cobro==="pendiente");if(!f)return alert("Factura no disponible o ya cobrada.");
 const fecha=prompt("Fecha de cobro (AAAA-MM-DD)",localISO(new Date()));if(fecha===null)return;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha)||fecha<f.fecha||fecha>localISO(new Date())||Number.isNaN(Date.parse(fecha+"T12:00:00"))||localISO(new Date(fecha+"T12:00:00"))!==fecha)return alert("Fecha de cobro inválida.");
 if(!confirm("¿Registrar el cobro de "+dineroFactura(f.total_liquido)+" € de la factura "+f.numero+"? Todas sus sesiones quedarán pagadas."))return;
 const epoch=accessEpoch;guardandoMutua=true;
 try{const r=await sb.from("facturas").update({estado_cobro:"pagada",fecha_cobro:fecha}).eq("id",f.id).eq("clinica_id",clinicaId()).eq("estado_cobro","pendiente").select("id").single();if(r.error||!r.data?.id)throw r.error||Error("Cobro no confirmado");if(epoch!==accessEpoch)return;await loadCloud();alert("Factura y sesiones marcadas como pagadas.");}catch(e){if(epoch===accessEpoch)alert("No se pudo confirmar el cobro: "+e.message+". Actualiza el listado antes de reintentar.");}finally{guardandoMutua=false}
}


/* ===== Informe mensual de actividad y cobros (lectura, sin datos identificativos de pacientes) ===== */
const metodosResumenAMR=[["efectivo","Efectivo"],["bizum","Bizum"],["tarjeta","Tarjeta"],["transferencia","Transferencia"],["otros","Otros / sin método"],["mutua","Fraternidad (líquido)"]];
function puedeResumenMensual(){return !!clinicaActiva&&["admin","supervisor"].includes(rolActual())}
function mesActualAMR(){return localISO(new Date()).slice(0,7)}
function limitesMesAMR(mes){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes))throw Error("Selecciona un mes válido.");
 const [y,m]=mes.split("-").map(Number);
 if(y<1900||y>9998)throw Error("Selecciona un año válido.");
 const siguiente=m===12?(y+1)+"-01":y+"-"+String(m+1).padStart(2,"0");
 return {mes,inicio:mes+"-01",fin:siguiente+"-01",titulo:new Date(y,m-1,1,12).toLocaleDateString("es-ES",{month:"long",year:"numeric"})};
}
function centimosResumenAMR(v){if(v===null||v===undefined||v==="")return null;const n=Number(v);return Number.isFinite(n)&&n>=0&&Number.isSafeInteger(Math.round(n*100))?Math.round(n*100):null}
function eurosResumenAMR(n){return (n/100).toLocaleString("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2})+" €"}
function cifraResumenAMR(n){return (n/100).toLocaleString("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2})}
function nuevoGrupoAMR(){return {n:0,centimos:0}}
function comisionTarjetaAMR(bruto,tasaBps){return Math.round(bruto*tasaBps/10000)}
function tasaTarjetaAMR(v){
 if(v===null||v===undefined||String(v).trim()==="")throw Error("Indica la comisión de tarjeta.");
 const n=Number(v);
 if(!Number.isFinite(n)||n<0||n>100||Math.abs(n*100-Math.round(n*100))>1e-7)throw Error("Indica una comisión entre 0 y 100 %, con hasta dos decimales.");
 return Math.round(n*100);
}
function etiquetaTasaTarjetaAMR(bps){return (bps/100).toLocaleString("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2})+" %"}
function resumenContableAMR(mes,sesiones,cobros,mutua,clinica="AMR Clínicas de Fisioterapia",generado=new Date(),tasaBps=95,periodo=null){
 const l=periodo||limitesMesAMR(mes),g={confirmadas:nuevoGrupoAMR(),pendientesConfirmar:nuevoGrupoAMR(),realizadas:nuevoGrupoAMR(),pagadas:nuevoGrupoAMR(),pendientes:nuevoGrupoAMR(),sinVerificar:nuevoGrupoAMR(),canceladas:nuevoGrupoAMR(),otros:nuevoGrupoAMR()};
 const metodos=Object.fromEntries(metodosResumenAMR.map(([key])=>[key,nuevoGrupoAMR()]));
 const dias={}, incidencias={sinPrecio:0,sinFechaPago:0,sinImporteCobro:0,sinImporteMutua:0},fm={n:0,bruto:0,irpf:0,liquido:0};
 const enMes=d=>typeof d==="string"&&d>=l.inicio&&d<l.fin;
 function sumar(grupo,valor=0){grupo.n++;grupo.centimos+=valor??0}
 function dia(iso){return dias[iso]||(dias[iso]=Object.fromEntries(metodosResumenAMR.map(([key])=>[key,0])))}
 for(const c of sesiones){
  if(!enMes(c.fecha))continue;
  if(c.estado==="Cancelada"){sumar(g.canceladas);continue}
  if(c.estado==="Confirmada"){sumar(g.confirmadas);continue}
  if(c.estado==="Pendiente"){sumar(g.pendientesConfirmar);continue}
  if(c.estado!=="Realizada"){sumar(g.otros);continue}
  const precio=centimosResumenAMR(c.precio);if(precio===null)incidencias.sinPrecio++;
  sumar(g.realizadas,precio);
  if(c.estado_pago==="pagado"){sumar(g.pagadas,precio);if(!c.fecha_pago)incidencias.sinFechaPago++}
  else if(c.estado_pago==="pendiente")sumar(g.pendientes,precio);
  else sumar(g.sinVerificar,precio);
 }
 // Cash uses payment date, not appointment date. Mutua sessions are excluded here: the invoice is paid as one amount.
 for(const c of cobros){
  if(!enMes(c.fecha_pago)||c.estado_pago!=="pagado"||c.estado!=="Realizada"||c.tratamiento_mutua_id!=null)continue;
  const precio=centimosResumenAMR(c.precio);if(precio===null){incidencias.sinImporteCobro++;continue}
  const metodo=String(c.metodo_pago||"").toLowerCase(),clave=["efectivo","bizum","tarjeta","transferencia"].includes(metodo)?metodo:"otros";
  sumar(metodos[clave],precio);dia(c.fecha_pago)[clave]+=precio;
 }
 for(const f of mutua){
  if(!enMes(f.fecha_cobro)||f.estado_cobro!=="pagada"||f.tratamiento_mutua_id==null)continue;
  const bruto=centimosResumenAMR(f.total),irpf=centimosResumenAMR(f.retencion_irpf),liquido=centimosResumenAMR(f.total_liquido);
  if(bruto===null||irpf===null||liquido===null||bruto-irpf!==liquido){incidencias.sinImporteMutua++;continue}
  fm.n++;fm.bruto+=bruto;fm.irpf+=irpf;fm.liquido+=liquido;
  sumar(metodos.mutua,liquido);dia(f.fecha_cobro).mutua+=liquido;
 }
 const totalCobrado=Object.values(metodos).reduce((s,v)=>s+v.centimos,0);
 // Fee estimate on the monthly card total. Actual settlement/transaction rounding may differ.
 const bruto=metodos.tarjeta.centimos,comision=comisionTarjetaAMR(bruto,tasaBps);
 const tarjeta={n:metodos.tarjeta.n,tasaBps,bruto,comision,neto:bruto-comision,totalTrasComision:totalCobrado-comision};
 return {...l,clinica:String(clinica||"AMR Clínicas de Fisioterapia"),generado:generado.toLocaleString("es-ES",{timeZone:"Europe/Madrid"}),grupos:g,metodos,dias:Object.entries(dias).sort(([a],[b])=>a.localeCompare(b)),facturasMutua:fm,totalCobrado,tarjeta,incidencias};
}
async function filasResumenAMR(tabla,columnas,filtros,epoch,cid){
 const filas=[];let ultimo=null;
 for(;;){
  if(epoch!==accessEpoch||!puedeResumenMensual()||clinicaId()!==cid)throw Error("La sesión de clínica ha cambiado.");
  let q=sb.from(tabla).select(columnas).eq("clinica_id",cid);
  for(const [op,...args] of filtros)q=q[op](...args);
  if(ultimo!==null)q=q.gt("id",ultimo);
  const r=await q.order("id",{ascending:true}).limit(500);if(r.error)throw r.error;
  const lote=r.data||[];if(!lote.length)break;
  filas.push(...lote);const siguiente=lote.at(-1).id;if(siguiente===ultimo||siguiente==null)throw Error("No se pudo completar la lectura paginada.");
  ultimo=siguiente;
 }
 return filas;
}
async function consultarResumenAMR(mes,epoch,cid,tasaBps=95){
 const l=limitesMesAMR(mes);
 const cols="id,fecha,estado,precio,estado_pago,metodo_pago,fecha_pago,tratamiento_mutua_id";
 const [sesiones,cobros,mutua]=await Promise.all([
  filasResumenAMR("citas",cols,[["gte","fecha",l.inicio],["lt","fecha",l.fin]],epoch,cid),
  filasResumenAMR("citas",cols,[["eq","estado_pago","pagado"],["eq","estado","Realizada"],["is","tratamiento_mutua_id",null],["gte","fecha_pago",l.inicio],["lt","fecha_pago",l.fin]],epoch,cid),
  filasResumenAMR("facturas","id,tratamiento_mutua_id,estado_cobro,fecha_cobro,total,retencion_irpf,total_liquido",[["eq","estado_cobro","pagada"],["gte","fecha_cobro",l.inicio],["lt","fecha_cobro",l.fin]],epoch,cid)
 ]);
 if(epoch!==accessEpoch||!puedeResumenMensual()||clinicaId()!==cid)throw Error("La sesión de clínica ha cambiado.");
 return resumenContableAMR(mes,sesiones,cobros,mutua,clinicaActiva?.nombre,new Date(),tasaBps);
}
function initResumenMensual(){
 const sec=document.getElementById("facturas"),dash=document.getElementById("dashboard");if(!sec)return;
 if(!puedeResumenMensual()){document.getElementById("amrResumenMensual")?.remove();document.getElementById("amrResumenInicio")?.remove();return}
 if(!document.getElementById("amrResumenMensual")){
  const card=document.createElement("div");card.id="amrResumenMensual";card.className="card amr-monthly-report";
  card.innerHTML='<div class="cardHead"><div><h2>Resumen mensual de citas y cobros</h2><p>Actividad por fecha de sesión y cobros por fecha de pago.</p></div></div><div class="amr-monthly-controls"><label>Mes<input id="amrMesResumen" type="month" onchange="cambiarMesResumenAMR()"></label><label>Comisión tarjeta (%)<input type="number" id="amrComisionTarjeta" min="0" max="100" step="0.01" value="0.95" oninput="cambiarMesResumenAMR()"></label><button type="button" class="btn light" onclick="ejecutarResumenAMR(false)" id="amrVerResumen">Ver resumen</button><button type="button" class="btn" onclick="ejecutarResumenAMR(true)" id="amrPdfResumen">Descargar PDF</button></div><p id="amrEstadoResumen" role="status" aria-live="polite"></p><div id="amrVistaResumen"></div>';
  sec.prepend(card);document.getElementById("amrMesResumen").value=mesActualAMR();document.getElementById("amrComisionTarjeta").value="0.95";
 }
 if(dash&&!document.getElementById("amrResumenInicio")){
  const top=dash.querySelector(".topbar");
  if(top){const btn=document.createElement("button");btn.type="button";btn.className="btn light";btn.id="amrResumenInicio";btn.textContent="Resumen mensual";btn.onclick=()=>{abrirContabilidadAMR("resumen")};top.appendChild(btn)}
 }
}
function cambiarMesResumenAMR(){
 revisionResumenMensual++;resumenMensualEnCurso=false;
 document.getElementById("amrVistaResumen")?.replaceChildren();
 const estado=document.getElementById("amrEstadoResumen");if(estado)estado.textContent="";
 for(const id of ["amrVerResumen","amrPdfResumen"])if(document.getElementById(id))document.getElementById(id).disabled=false;
}
function vistaResumenAMR(r){
 const g=r.grupos,f=r.facturasMutua,i=r.incidencias,t=r.tarjeta;
 const lineas=[["Confirmadas (programadas)",g.confirmadas,false],["Pendientes de confirmar",g.pendientesConfirmar,false],["Realizadas (asistencia confirmada)",g.realizadas,true],["Realizadas y pagadas",g.pagadas,true],["Realizadas pendientes de pago",g.pendientes,true],["Realizadas sin verificar",g.sinVerificar,true],["Canceladas",g.canceladas,false],["Otros estados",g.otros,false]];
 const table=(headers,rows)=>'<div class="amr-report-table-wrap"><table class="amr-report-table"><thead><tr>'+headers.map(h=>'<th>'+escapeFactura(h)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+escapeFactura(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
 const problemas=Object.values(i).reduce((a,b)=>a+b,0);
 return '<div class="amr-report-kpis"><div><small>Cobrado en el mes</small><b>'+eurosResumenAMR(r.totalCobrado)+'</b></div><div><small>Realizadas pendientes de pago</small><b>'+eurosResumenAMR(g.pendientes.centimos)+'</b></div><div><small>Sesiones realizadas</small><b>'+g.realizadas.n+'</b></div></div><div class="amr-report-grid"><div><h3>Actividad del mes</h3>'+table(["Estado actual","Citas","Valor"],lineas.map(([n,x,importe])=>[n,x.n,importe?eurosResumenAMR(x.centimos):"-"]))+'</div><div><h3>Cobros por fecha de pago</h3>'+table(["Método","Registros","Importe"],metodosResumenAMR.map(([key,n])=>[n,r.metodos[key].n,eurosResumenAMR(r.metodos[key].centimos)]).concat([["Total cobrado","",eurosResumenAMR(r.totalCobrado)]]))+'<p>Fraternidad: '+f.n+' facturas cobradas. Bruto '+eurosResumenAMR(f.bruto)+' · IRPF '+eurosResumenAMR(f.irpf)+' · Líquido '+eurosResumenAMR(f.liquido)+'.</p></div></div><h3>Tarjeta · comisiones Softpay (estimación)</h3>'+table(["Concepto","Importe"],[["Cobros brutos con tarjeta ("+t.n+" registros)",eurosResumenAMR(t.bruto)],["Comisión estimada ("+etiquetaTasaTarjetaAMR(t.tasaBps)+")",eurosResumenAMR(t.comision)],["Neto estimado de tarjeta",eurosResumenAMR(t.neto)],["Total cobrado tras comisión de tarjeta",eurosResumenAMR(t.totalTrasComision)]])+'<p class="amr-report-note">Se aplica el porcentaje indicado a todos los cobros con tarjeta del mes. Es una estimación; verifica la liquidación real de Softpay (puede variar por redondeo, otras tarifas o proveedores).</p><p class="amr-report-note">El valor de sesiones refleja el estado actual al emitir el informe, no el saldo histórico a cierre de mes. Las facturas privadas no se suman aparte para evitar duplicidades.</p>'+(problemas?'<p role="alert" class="amr-report-warning">Revisar datos incompletos: sesiones sin precio '+i.sinPrecio+', pagadas sin fecha '+i.sinFechaPago+', cobros sin importe '+i.sinImporteCobro+', facturas mutua con importes incompletos '+i.sinImporteMutua+'.</p>':"");
}
async function ejecutarResumenAMR(descargar){
 if(!puedeResumenMensual()||resumenMensualEnCurso)return;
 const mes=document.getElementById("amrMesResumen")?.value||"",epoch=accessEpoch,cid=clinicaId(),revision=++revisionResumenMensual;
 const estado=document.getElementById("amrEstadoResumen"),vista=document.getElementById("amrVistaResumen");
 const vigente=()=>epoch===accessEpoch&&revision===revisionResumenMensual&&puedeResumenMensual()&&clinicaId()===cid;
 resumenMensualEnCurso=true;const botones=["amrVerResumen","amrPdfResumen"].map(id=>document.getElementById(id));botones.forEach(el=>{if(el)el.disabled=true});
 if(estado)estado.textContent="Consultando los registros del mes...";if(vista)vista.replaceChildren();
 try{
  const tasa=tasaTarjetaAMR(document.getElementById("amrComisionTarjeta")?.value??"0.95");
  const r=await consultarResumenAMR(mes,epoch,cid,tasa);if(!vigente())return;
  if(vista)vista.innerHTML=vistaResumenAMR(r);
  if(descargar){const pdf=pdfResumenMensualAMR(r),url=URL.createObjectURL(new Blob([pdf],{type:"application/pdf"}));const link=document.createElement("a");link.href=url;link.download="AMR-resumen-mensual-"+mes+".pdf";document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)}
  if(estado)estado.textContent=descargar?"PDF generado. Revisa las descargas del navegador.":"Resumen actualizado: "+r.titulo+".";
 }catch(e){if(vigente()&&estado)estado.textContent="No se pudo generar el resumen: "+e.message}
 finally{if(vigente()){resumenMensualEnCurso=false;botones.forEach(el=>{if(el)el.disabled=false})}}
}
/* Small self-contained PDF 1.4 writer: standard Helvetica/WinAnsi, no external service or patient identifiers. */
function pdfResumenMensualAMR(r,arqueo=null,balance=null){
 const W=595.28,H=841.89,M=42,ancho=W-2*M,teal="0.05 0.39 0.40",ink="0.12 0.20 0.25",muted="0.30 0.37 0.42",pale="0.91 0.96 0.96",stripe="0.96 0.97 0.98";
 const pages=[];let ops=[];
 const esc=s=>String(s??"").normalize("NFC").replace(/\u20ac/g,"\x80").replace(/[\u2013\u2014]/g,"-").replace(/[^\x20-\xff]/g,"?").replace(/([\\()])/g,"\\$1");
 const width=(s,size,bold)=>String(s).split("").reduce((w,c)=>w+(c===" "?0.278:"ilI.,:;'!|".includes(c)?0.27:"mwMW@%".includes(c)?0.84:/[0-9]/.test(c)?0.556:/[A-ZÁÉÍÓÚÑ]/.test(c)?0.66:0.51),0)*size*(bold?1.04:1);
 const txt=(s,x,y,size=10,bold=false,color=ink,align="left")=>{if(align==="right")x-=width(s,size,bold);ops.push("BT /"+(bold?"F2":"F1")+" "+size+" Tf "+color+" rg "+x.toFixed(2)+" "+(H-y).toFixed(2)+" Td ("+esc(s)+") Tj ET")};
 const rect=(x,y,w,h,color)=>ops.push(color+" rg "+x.toFixed(2)+" "+(H-y-h).toFixed(2)+" "+w.toFixed(2)+" "+h.toFixed(2)+" re f");
 const rule=(y)=>rect(M,y,ancho,0.65,"0.78 0.83 0.86");
 const header=(titulo,sub)=>{rect(0,0,W,7,teal);txt(String(r.clinica).slice(0,76),M,32,12,true,teal);txt(titulo,M,65,23,true);txt(sub,M,85,11,false,muted);rule(96)};
 const footer=(n,total)=>{rule(808);txt("AMR · Informe interno de gestión",M,824,8,false,muted);txt(n+" / "+total,W-M,824,8,false,muted,"right");pages.push(ops.join("\n"));ops=[]};
 const table=(headers,rows,widths,y,rowH=20,size=10)=>{
  rect(M,y,ancho,rowH,teal);let x=M;
  headers.forEach((v,i)=>{txt(v,i===0?x+7:x+widths[i]-7,y+rowH-6,size,true,"1 1 1",i===0?"left":"right");x+=widths[i]});
  y+=rowH;
  rows.forEach((row,n)=>{if(n%2===0)rect(M,y,ancho,rowH,stripe);let x=M;row.forEach((v,i)=>{txt(v,i===0?x+7:x+widths[i]-7,y+rowH-6,size,false,ink,i===0?"left":"right");x+=widths[i]});y+=rowH});
  rule(y);return y;
 };
 const g=r.grupos,i=r.incidencias,f=r.facturasMutua,t=r.tarjeta,format=n=>cifraResumenAMR(n);
 if(balance?.periodo){
  const b=balance,t=b.total,l=b.periodo;
  const sub=l.titulo+(l.parcial?" · hasta "+fechaFactura(l.corte):"")+" | "+r.generado;
  header("Balance "+(l.tipo==="anual"?"anual":"trimestral")+" de tesorería",sub);
  rect(M,110,ancho,58,pale);
  [["Cobros registrados",r.totalCobrado],["Gastos pagados",t.pagado],["Balance registrado",b.balance]].forEach(([label,n],j)=>{const x=M+10+j*ancho/3;txt(label,x,130,9,true,teal);txt(eurosResumenAMR(n),x,152,14,true,ink)});
  txt("Sesiones pendientes de cobro: "+eurosResumenAMR(g.pendientes.centimos),M,188,10,true);
  txt("Gastos pendientes de pago: "+eurosResumenAMR(t.pendiente),M,204,10,true);
  txt("1. Balance por meses (EUR)",M,230,13,true,teal);
  const filas=b.meses.map(m=>[m.mes,format(m.cobros),format(m.gastos),format(m.balance),format(m.pendienteCobro),format(m.pendienteGasto)]);
  filas.push(["TOTAL",format(r.totalCobrado),format(t.pagado),format(b.balance),format(g.pendientes.centimos),format(t.pendiente)]);
  let y=table(["Mes","Cobros","Gastos pag.","Balance","Pend. cobro","Pend. gasto"],filas,[ancho-450,90,90,90,90,90],240,18,8.5);
  txt("2. Cobros por método (EUR)",M,y+27,13,true,teal);
  y=table(["Método","Registros","Importe"],metodosResumenAMR.map(([key,n])=>[n,r.metodos[key].n,format(r.metodos[key].centimos)]).concat([["TOTAL","",format(r.totalCobrado)]]),[ancho-175,65,110],y+37,18,9);
  txt("Importes según fechas de cobro y pago registradas, no beneficio fiscal.",M,y+20,9,false,muted);
  txt("Pendientes: estado actual de los registros del periodo, no deuda total.",M,y+34,9,false,muted);
  footer(1,2);
  header("Detalle económico y actividad",sub);
  txt("3. Gastos por categoría (EUR)",M,116,13,true,teal);
  table(["Categoría","Registrados","Pagados","Pendientes"],categoriasGastoAMR.map(([k,n])=>[n,format(b.grupos[k].registrado),format(b.grupos[k].pagado),format(b.grupos[k].pendiente)]).concat([["TOTAL",format(t.registrado),format(t.pagado),format(t.pendiente)]]),[ancho-255,85,85,85],126,18,9);
  txt("4. Actividad por fecha de cita",M,400,13,true,teal);
  table(["Estado actual","Citas","Valor (EUR)"],[["Confirmadas (programadas)",g.confirmadas.n,"-"],["Realizadas",g.realizadas.n,format(g.realizadas.centimos)],["Realizadas pagadas",g.pagadas.n,format(g.pagadas.centimos)],["Realizadas pendientes de pago",g.pendientes.n,format(g.pendientes.centimos)],["Realizadas sin verificar",g.sinVerificar.n,format(g.sinVerificar.centimos)]],[ancho-175,65,110],410,18,9);
  txt("5. Fraternidad y Softpay",M,540,13,true,teal);
  txt("Facturas Fraternidad cobradas: "+f.n+" · Bruto "+eurosResumenAMR(f.bruto),M,559,10);
  txt("IRPF "+eurosResumenAMR(f.irpf)+" · Líquido "+eurosResumenAMR(f.liquido)+" incluido en cobros.",M,575,10);
  txt("Comisión Softpay estimada (0,95 %): "+eurosResumenAMR(r.tarjeta.comision)+"; no deducida.",M,591,10);
  txt("Criterios del balance",M,621,11,true,teal);
  ["Fraternidad se cobra por líquido de factura; el pendiente de sesiones es bruto.",
   "Gastos pendientes: por fecha del gasto; pagados: por fecha de pago.",
   "Las facturas privadas no se suman aparte. Gastos anulados excluidos.",
   "Pendientes: estado actual, no saldo histórico ni deuda total de la clínica.",
   "Solo incluye movimientos registrados en AMR; no sustituye la contabilidad oficial.",
   "Registra las comisiones reales como gasto; verifica las liquidaciones de tarjeta."].forEach((line,j)=>txt(line,M,639+j*14,9,false,muted));
  if(t.incidencias||Object.values(i).some(Boolean))txt("Hay incidencias de datos: revisa los informes mensuales antes de utilizarlo.",M,740,9,true,"0.60 0.18 0.12");
  footer(2,2);
 }else if(balance!==null){
  const b=balance,t=b.total;
  header("Balance mensual de cobros y gastos",r.titulo+"  |  Consulta: "+r.generado);
  rect(M,110,ancho,58,pale);
  const kpis=[["Cobros registrados",r.totalCobrado],["Gastos pagados",t.pagado],["Balance registrado",b.balance]];
  kpis.forEach(([label,n],j)=>{const x=M+10+j*ancho/3;txt(label,x,130,9,true,teal);txt(eurosResumenAMR(n),x,152,16,true,ink)});
  txt("Gastos del mes pendientes de pago: "+eurosResumenAMR(t.pendiente),M,192,11,true);
  txt("Gastos por categoría (EUR)",M,221,13,true,teal);
  const rows=categoriasGastoAMR.map(([k,n])=>[n,format(b.grupos[k].registrado),format(b.grupos[k].pagado),format(b.grupos[k].pendiente)]);
  rows.push(["TOTAL",format(t.registrado),format(t.pagado),format(t.pendiente)]);
  table(["Categoría","Registrados","Pagados mes","Pendientes"],rows,[ancho-255,85,85,85],232,20,9);
  txt("Criterios del balance",M,540,12,true,teal);
  ["Balance de tesorería registrado: cobros por fecha de pago menos gastos pagados.",
   "Fraternidad se incluye por el líquido de las facturas cobradas; no se duplica.",
   "Registrados y pendientes: gastos del mes según fecha de registro y estado actual.",
   "Pagados: por fecha de pago, incluidos gastos de meses anteriores.",
   "Anulados excluidos. Comisiones de tarjeta: registra el gasto real en su categoría.",
   "No se deduce automáticamente una comisión estimada. No es el beneficio fiscal.",
   "Solo incluye movimientos registrados en AMR, no sustituye la contabilidad oficial."].forEach((line,j)=>txt(line,M,561+j*15,9,false,muted));
  if(t.incidencias||Object.values(i).some(Boolean))txt("Hay registros con datos por revisar; revisa el informe mensual de cobros.",M,693,9,true,"0.60 0.18 0.12");
  footer(1,1);
 }else if(arqueo!==null){
  header("Cierre diario de cobros",r.titulo+"  |  Consulta: "+r.generado);
  rect(M,110,ancho,49,pale);txt("COBRADO EN LA FECHA",M+12,127,9,true,teal);txt(eurosResumenAMR(r.totalCobrado),M+12,149,20,true,teal);
  txt("Sesiones realizadas: "+g.realizadas.n,W-M-12,128,9,false,muted,"right");txt("Pendientes de pago: "+g.pendientes.n+" · "+eurosResumenAMR(g.pendientes.centimos),W-M-12,149,10,true,ink,"right");
  txt("1. Cobros por fecha de pago",M,185,13,true,teal);
  const cobros=metodosResumenAMR.map(([key,n])=>[n,r.metodos[key].n,format(r.metodos[key].centimos)]);
  cobros.push(["TOTAL COBRADO","",format(r.totalCobrado)]);
  table(["Método / ingreso","Registros","Importe (EUR)"],cobros,[ancho-175,65,110],195,19,10);
  txt("2. Comprobación manual (EUR)",M,371,13,true,teal);
  table(["Método","Registrado","Comprobado","Diferencia"],arqueo.map(a=>[a.nombre,a.esperado===null?"-":format(a.esperado),a.comprobado===null?"Sin comprobar":format(a.comprobado),a.diferencia===null?"-":(a.diferencia>0?"+":"")+format(a.diferencia)]),[ancho-282,94,105,83],382,22,10);
  const comprobados=arqueo.filter(a=>a.comprobado!==null).length,descuadres=arqueo.filter(a=>a.diferencia!==null&&a.diferencia!==0).length;
  txt(comprobados+" de 3 métodos comprobados · "+descuadres+" con diferencia.",M,484,10,true,muted);
  txt("3. Actividad y tarjeta",M,511,13,true,teal);
  txt("Realizadas pagadas: "+g.pagadas.n+" | Pendientes de pago: "+g.pendientes.n+" | Sin verificar: "+g.sinVerificar.n,M,531,10);
  txt("Confirmadas: "+g.confirmadas.n+" | Pendientes de confirmar: "+g.pendientesConfirmar.n+" | Canceladas: "+g.canceladas.n,M,547,9.5);
  txt("Comisión tarjeta estimada ("+etiquetaTasaTarjetaAMR(t.tasaBps)+"): "+eurosResumenAMR(t.comision)+" | Neto estimado: "+eurosResumenAMR(t.neto),M,570,10,true);
  txt("Fraternidad: "+f.n+" facturas cobradas · líquido "+eurosResumenAMR(f.liquido)+".",M,586,10);
  txt("Criterios del arqueo",M,620,11,true);
  ["Comprobación manual de cobros del día: efectivo sin fondo inicial ni otros movimientos;",
   "tarjeta por importe bruto. Los importes manuales no se guardan en la nube.",
   "Los cobros se asignan por fecha de pago registrada, aunque la cita sea de otro día.",
   "Fraternidad se incluye por líquido de factura; no se duplican facturas privadas.",
   "Comisión estimada: contrasta la liquidación real. Informe interno, no cierre fiscal."].forEach((line,j)=>txt(line,M,636+j*14,9,false,muted));
  if(Object.values(i).some(Boolean)){txt("Datos a revisar: sesiones sin precio "+i.sinPrecio+", pagadas sin fecha "+i.sinFechaPago+", cobros sin importe "+i.sinImporteCobro+".",M,723,8.5,true,"0.60 0.18 0.12");txt("Facturas mutua con importes incompletos: "+i.sinImporteMutua+".",M,737,8.5,true,"0.60 0.18 0.12")}
  footer(1,1);
 }else{
 header("Resumen mensual de citas y cobros",r.titulo+"  |  Emitido: "+r.generado);
 rect(M,110,ancho,49,pale);txt("COBRADO EN EL MES",M+12,127,9,true,teal);txt(eurosResumenAMR(r.totalCobrado),M+12,149,20,true,teal);
 txt("Pendiente de pago (sesiones del mes)",W-M-12,128,9,false,muted,"right");txt(eurosResumenAMR(g.pendientes.centimos),W-M-12,149,17,true,ink,"right");
 txt("1. Actividad por fecha de sesión",M,185,13,true,teal);
 let filas=[["Confirmadas (programadas)",g.confirmadas.n,"-"],["Pendientes de confirmar",g.pendientesConfirmar.n,"-"],["Realizadas (asistencia confirmada)",g.realizadas.n,format(g.realizadas.centimos)],["  Realizadas y pagadas",g.pagadas.n,format(g.pagadas.centimos)],["  Realizadas pendientes de pago",g.pendientes.n,format(g.pendientes.centimos)],["  Realizadas sin verificar",g.sinVerificar.n,format(g.sinVerificar.centimos)],["Canceladas",g.canceladas.n,"-"],["Otros estados",g.otros.n,"-"]];
 table(["Estado actual","Citas","Valor (EUR)"],filas,[ancho-175,65,110],195,17,9.5);
 txt("2. Cobros por fecha de pago",M,374,13,true,teal);
 let cobros=metodosResumenAMR.map(([key,n])=>[n,r.metodos[key].n,format(r.metodos[key].centimos)]);
 cobros.push(["TOTAL COBRADO","",format(r.totalCobrado)]);
 table(["Método / ingreso","Registros","Importe (EUR)"],cobros,[ancho-175,65,110],384,17,9.5);
 txt("Fraternidad-Muprespa: facturas cobradas",M,540,12,true,teal);
 table(["Concepto","Facturas","Importe (EUR)"],[["Importe bruto",f.n,format(f.bruto)],["Retención IRPF","",format(f.irpf)],["Líquido cobrado (incluido en el total)","",format(f.liquido)]],[ancho-175,65,110],550,17,9.5);
 rect(M,628,ancho,55,pale);
 txt("Tarjeta / Softpay · comisión estimada "+etiquetaTasaTarjetaAMR(t.tasaBps),M+8,642,10,true,teal);
 const tarjetaKpis=[["Bruto tarjeta",t.bruto],["Comisión estimada",t.comision],["Neto tarjeta",t.neto],["Total tras comisión",t.totalTrasComision]];
 tarjetaKpis.forEach(([label,n],j)=>{const x=M+8+j*ancho/4;txt(label,x,656,8.5,false,muted);txt(eurosResumenAMR(n),x,673,11,true,ink)});
 txt("Estimación sobre todo el importe de tarjeta; verifica la liquidación real de Softpay.",M,694,8.5,false,muted);
 txt("Criterios del informe",M,711,10,true);
 const notas=["Actividad: valor y estado actual de las sesiones del mes al emitir el informe.","Cobros: fecha de pago registrada, aunque la sesión corresponda a otro mes.","Fraternidad se suma por líquido de factura, no por el valor individual de cada sesión.","Facturas privadas no se suman aparte para evitar duplicidades; informe interno, no libro fiscal."];
 notas.forEach((s,j)=>txt(s,M,724+j*12,8.5,false,muted));
 if(Object.values(i).some(Boolean)){txt("Datos a revisar: sesiones sin precio "+i.sinPrecio+", pagadas sin fecha "+i.sinFechaPago+", cobros sin importe "+i.sinImporteCobro+".",M,777,8.5,true,"0.60 0.18 0.12");txt("Facturas de mutua con importes incompletos o incoherentes: "+i.sinImporteMutua+".",M,790,8.5,true,"0.60 0.18 0.12")}
 footer(1,2);
 header("Detalle diario de cobros",r.titulo+"  |  Importes en euros");
 const widths=[54,65,65,65,65,65,65,ancho-54-65*6];
 const rows=r.dias.map(([dia,vals])=>[dia.slice(8,10)+"/"+dia.slice(5,7),...metodosResumenAMR.map(([key])=>vals[key]?format(vals[key]):"-"),format(Object.values(vals).reduce((s,n)=>s+n,0))]);
 if(!rows.length)rows.push(["Sin cobros","-","-","-","-","-","-","-"]);
 rows.push(["TOTAL",...metodosResumenAMR.map(([key])=>format(r.metodos[key].centimos)),format(r.totalCobrado)]);
 table(["Día","Efectivo","Bizum","Tarjeta","Transf.","Otros","Mutua","Total"],rows,widths,111,19,8.3);
 txt("Mutua: ingreso líquido de facturas cobradas. Otros: método distinto o no especificado.",M,772,8.5,false,muted);footer(2,2);
 }
 const objects=[null,"<< /Type /Catalog /Pages 2 0 R >>",null,"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>","<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"];
 const kids=[];
 for(const stream of pages){const pid=objects.length,sid=pid+1;kids.push(pid+" 0 R");objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+W+" "+H+"] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents "+sid+" 0 R >>","<< /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream")}
 objects[2]="<< /Type /Pages /Kids ["+kids.join(" ")+"] /Count "+pages.length+" >>";
 let out="%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";const offsets=[0];
 for(let k=1;k<objects.length;k++){offsets[k]=out.length;out+=k+" 0 obj\n"+objects[k]+"\nendobj\n"}
 const xref=out.length;out+="xref\n0 "+objects.length+"\n0000000000 65535 f \n";
 for(let k=1;k<objects.length;k++)out+=String(offsets[k]).padStart(10,"0")+" 00000 n \n";
 out+="trailer\n<< /Size "+objects.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";
 return Uint8Array.from(out,c=>c.charCodeAt(0));
}


/* ===== Centro de cobros pendientes: consulta actual y navegación a los flujos existentes ===== */
let revisionPendientesAMR=0,pendientesAMR=null,cargandoPendientesAMR=false,abriendoPendienteAMR=false,limitePendientesAMR=30;
function limpiarPanelCobrosAMR(eliminar=false){
 revisionPendientesAMR++;pendientesAMR=null;cargandoPendientesAMR=false;abriendoPendienteAMR=false;limitePendientesAMR=30;
 const panel=document.getElementById("amrPendientesPanel");
 if(eliminar){panel?.remove();document.getElementById("amrPendientesInicio")?.remove();return}
 if(!panel)return;
 const vista=document.getElementById("amrPendientesVista"),estado=document.getElementById("amrPendientesEstado"),btn=document.getElementById("amrPendientesActualizar");
 vista?.replaceChildren();if(estado)estado.textContent="Pulsa Actualizar cobros para consultar el saldo actual.";if(btn)btn.disabled=false;
}
function prepararPendientesAMR(sesiones,facturasMutua,pacientesMin){
 const pacientesPorId=new Map(pacientesMin.map(p=>[String(p.id),p])),filas=[];
 for(const c of sesiones){
  if(c.estado!=="Realizada"||c.estado_pago==="pagado"||c.tratamiento_mutua_id!=null)continue;
  const p=pacientesPorId.get(String(c.paciente_id)),importe=centimosResumenAMR(c.precio),privado=p?.tipo_paciente==="privado";
  const confirmado=privado&&c.estado_pago==="pendiente"&&importe!==null;
  const detalle=!p?"Paciente no disponible":!privado?"Tipo de paciente o expediente por revisar":importe===null?"Importe sin verificar":c.estado_pago!=="pendiente"?"Estado de pago sin verificar":"Pendiente de pago";
  filas.push({id:c.id,pacienteId:c.paciente_id,nombre:p?.nombre||"Paciente no disponible",fecha:c.fecha||"",ref:"Sesión",clase:confirmado?"privado":"revisar",origen:"cita",importe,detalle,abrible:privado});
 }
 for(const f of facturasMutua){
  if(f.tratamiento_mutua_id==null||f.estado_cobro!=="pendiente")continue;
  const p=pacientesPorId.get(String(f.paciente_id)),b=centimosResumenAMR(f.total),r=centimosResumenAMR(f.retencion_irpf),n=centimosResumenAMR(f.total_liquido);
  const correcto=b!==null&&r!==null&&n!==null&&b-r===n;
  filas.push({id:f.id,pacienteId:f.paciente_id,nombre:p?.nombre||"Paciente no disponible",fecha:f.fecha||"",ref:"Factura "+(f.numero||"sin número"),clase:correcto?"mutua":"revisar",origen:"factura",importe:correcto?n:null,detalle:correcto?"Fraternidad · líquido pendiente":"Importe de factura sin verificar",abrible:true});
 }
 filas.sort((x,y)=>(x.fecha||"9999").localeCompare(y.fecha||"9999")||String(x.nombre).localeCompare(String(y.nombre),"es")||String(x.id).localeCompare(String(y.id)));
 const totales={privado:{n:0,centimos:0},mutua:{n:0,centimos:0},revisar:{n:0,centimos:0}};
 for(const f of filas){totales[f.clase].n++;if(f.clase!=="revisar")totales[f.clase].centimos+=f.importe}
 return {filas,totales};
}
function initPanelCobrosAMR(){
 const sec=document.getElementById("facturas"),dash=document.getElementById("dashboard");if(!sec)return;
 if(!puedeResumenMensual()){limpiarPanelCobrosAMR(true);return}
 if(!document.getElementById("amrPendientesPanel")){
  const card=document.createElement("div");card.id="amrPendientesPanel";card.className="card amr-monthly-report amr-pendientes-panel";
  card.innerHTML='<div class="cardHead"><div><h2>Cobros pendientes</h2><p>Sesiones privadas realizadas y facturas de Fraternidad pendientes de cobro.</p></div></div><div class="amr-pendientes-controls"><button type="button" class="btn" id="amrPendientesActualizar">Actualizar cobros</button><label>Buscar<input id="amrPendientesBuscar" type="search" placeholder="Paciente o factura" autocomplete="off"></label><label>Tipo<select id="amrPendientesTipo"><option value="todos">Todos</option><option value="privado">Privados</option><option value="mutua">Fraternidad</option><option value="revisar">Por verificar</option></select></label></div><p id="amrPendientesEstado" role="status" aria-live="polite">Pulsa Actualizar cobros para consultar el saldo actual.</p><div id="amrPendientesVista"></div>';
  const resumen=document.getElementById("amrResumenMensual");if(resumen)resumen.after(card);else sec.prepend(card);
  document.getElementById("amrPendientesActualizar").onclick=cargarPendientesAMR;
  for(const id of ["amrPendientesBuscar","amrPendientesTipo"]){const el=document.getElementById(id);el.addEventListener(id==="amrPendientesBuscar"?"input":"change",()=>{limitePendientesAMR=30;renderPendientesAMR()})}
 }
 if(dash&&!document.getElementById("amrPendientesInicio")){
  const top=dash.querySelector(".topbar");if(top){const b=document.createElement("button");b.type="button";b.id="amrPendientesInicio";b.className="btn light";b.textContent="Cobros pendientes";b.onclick=()=>{abrirContabilidadAMR("pendientes")};top.appendChild(b)}
 }
}
function vigenciaPendientesAMR(epoch,cid,rev){return epoch===accessEpoch&&clinicaActiva?.id===cid&&rev===revisionPendientesAMR&&puedeResumenMensual()}
async function cargarPendientesAMR(){
 if(!puedeResumenMensual()||cargandoPendientesAMR||abriendoPendienteAMR)return;
 const epoch=accessEpoch,cid=clinicaId(),rev=++revisionPendientesAMR;
 const status=document.getElementById("amrPendientesEstado"),btn=document.getElementById("amrPendientesActualizar"),vista=document.getElementById("amrPendientesVista");
 pendientesAMR=null;cargandoPendientesAMR=true;limitePendientesAMR=30;
 if(vista)vista.replaceChildren();if(btn)btn.disabled=true;if(status)status.textContent="Consultando saldos pendientes de la clínica...";
 try{
  const [sesiones,fs,ps]=await Promise.all([
   filasResumenAMR("citas","id,paciente_id,fecha,estado,precio,estado_pago,tratamiento_mutua_id",[["eq","estado","Realizada"],["is","tratamiento_mutua_id",null]],epoch,cid),
   filasResumenAMR("facturas","id,paciente_id,numero,fecha,tratamiento_mutua_id,estado_cobro,total,retencion_irpf,total_liquido",[["eq","estado_cobro","pendiente"]],epoch,cid),
   filasResumenAMR("pacientes","id,nombre,tipo_paciente",[],epoch,cid)
  ]);
  if(!vigenciaPendientesAMR(epoch,cid,rev))return;
  pendientesAMR=prepararPendientesAMR(sesiones,fs,ps);renderPendientesAMR();
  if(status)status.textContent="Actualizado: "+new Date().toLocaleString("es-ES",{timeZone:"Europe/Madrid"})+".";
 }catch(e){if(vigenciaPendientesAMR(epoch,cid,rev)&&status)status.textContent="No se pudo consultar el saldo: "+(e.message||"error de conexión")+". Reintenta."}
 finally{if(vigenciaPendientesAMR(epoch,cid,rev)){cargandoPendientesAMR=false;if(btn)btn.disabled=false}}
}
function renderPendientesAMR(){
 const box=document.getElementById("amrPendientesVista");if(!box)return;
 if(!puedeResumenMensual()||!pendientesAMR){box.replaceChildren();return}
 const {filas,totales:t}=pendientesAMR,q=textoBusquedaAgenda(document.getElementById("amrPendientesBuscar")?.value||""),tipo=document.getElementById("amrPendientesTipo")?.value||"todos";
 const filtradas=filas.filter(f=>(tipo==="todos"||f.clase===tipo)&&(!q||q.split(" ").every(part=>textoBusquedaAgenda(f.nombre+" "+f.ref+" "+f.detalle).includes(part))));
 const kpis=[["Privados pendientes",t.privado],["Fraternidad pendiente (líquido)",t.mutua],["Total pendiente conocido",{n:t.privado.n+t.mutua.n,centimos:t.privado.centimos+t.mutua.centimos}]];
 box.innerHTML='<div class="amr-report-kpis">'+kpis.map(([label,valor])=>'<div><small>'+escapeFactura(label)+'</small><b>'+eurosResumenAMR(valor.centimos)+'</b><small>'+valor.n+' registros</small></div>').join("")+'</div><p class="amr-report-note">Se excluyen las sesiones de expedientes de Fraternidad para evitar sumar la factura dos veces. No se incluyen expedientes sin facturar ni facturas privadas independientes. El estado es el actual, no el saldo de un cierre histórico.</p>'+
 (t.revisar.n?'<p class="amr-report-warning" role="status">'+t.revisar.n+' registros requieren revisión y no se suman al saldo.</p>':"")+
 '<p class="amr-report-note">'+filtradas.length+' resultados · primero los más antiguos</p>'+
 (filtradas.length?'<div class="amr-pendientes-list" id="amrPendientesLista"></div>':'<p class="amr-pendientes-empty">'+(filas.length?"No hay coincidencias con los filtros.":"No hay cobros pendientes ni pagos sin verificar en los registros consultados.")+'</p>');
 const lista=document.getElementById("amrPendientesLista");if(!lista)return;
 for(const f of filtradas.slice(0,limitePendientesAMR)){
  const item=document.createElement("div");item.className="amr-pendientes-item";
  const info=document.createElement("div");info.className="amr-pendientes-info";
  const nombre=document.createElement("b");nombre.textContent=f.nombre;
  const fecha=document.createElement("small");fecha.textContent=(f.fecha?fechaFactura(f.fecha):"Sin fecha")+" · "+f.ref;
  const estado=document.createElement("span");estado.className="amr-pendientes-tag "+f.clase;estado.textContent=f.detalle;info.append(nombre,fecha,estado);
  const right=document.createElement("div");right.className="amr-pendientes-actions";
  const precio=document.createElement("b");precio.textContent=f.importe===null?"Por verificar":eurosResumenAMR(f.importe);right.append(precio);
  if(f.abrible){const b=document.createElement("button");b.type="button";b.className="btn light";b.textContent=f.origen==="factura"?"Abrir factura":"Abrir sesión";b.onclick=()=>abrirPendienteAMR(f,b);right.append(b)}
  if(esAdmin()&&f.clase==="mutua"){const b=document.createElement("button");b.type="button";b.className="btn";b.textContent="Registrar cobro";b.onclick=()=>abrirPendienteAMR(f,b,true);right.append(b)}
  item.append(info,right);lista.append(item);
 }
 if(limitePendientesAMR<filtradas.length){const b=document.createElement("button");b.type="button";b.className="btn light";b.textContent="Mostrar más";b.onclick=()=>{limitePendientesAMR+=30;renderPendientesAMR()};box.append(b)}
}
async function abrirPendienteAMR(f,boton,cobrar=false){
 if(!puedeResumenMensual()||abriendoPendienteAMR||cargandoPendientesAMR||!pendientesAMR||!pendientesAMR.filas.includes(f)||!f.abrible)return;
 if(cobrar&&(!esAdmin()||f.clase!=="mutua"))return;
 const epoch=accessEpoch,cid=clinicaId(),rev=revisionPendientesAMR;
 const vigente=()=>vigenciaPendientesAMR(epoch,cid,rev);
 abriendoPendienteAMR=true;if(boton)boton.disabled=true;
 try{
  const tabla=f.origen==="factura"?"facturas":"citas";
  const r=await sb.from(tabla).select("*").eq("clinica_id",cid).eq("id",f.id).single();
  if(!vigente())return;
  const x=r.data;if(r.error||!x||x.clinica_id!==cid)throw Error("El registro ya no está disponible.");
  if(tabla==="facturas"){
   if(x.tratamiento_mutua_id==null||x.estado_cobro!=="pendiente")throw Error("La factura ya no está pendiente. Actualiza la lista.");
   if(cobrar){
    const bruto=centimosResumenAMR(x.total),irpf=centimosResumenAMR(x.retencion_irpf),liquido=centimosResumenAMR(x.total_liquido);
    if(bruto===null||irpf===null||liquido===null||bruto-irpf!==liquido)throw Error("Revisa los importes de esta factura antes de cobrar.");
   }
   facturas=[x,...facturas.filter(y=>String(y.id)!==String(x.id))];
   if(cobrar){await cobrarFacturaMutua(x.id)}else{abrirFacturaMutua(x.id);document.getElementById("facturaPreview")?.scrollIntoView?.({behavior:"smooth",block:"start"})}
  }else{
   if(x.estado!=="Realizada"||x.estado_pago==="pagado"||x.tratamiento_mutua_id!=null)throw Error("La sesión ha cambiado. Actualiza la lista.");
   const p=await sb.from("pacientes").select("*").eq("clinica_id",cid).eq("id",x.paciente_id).single();if(!vigente())return;
   if(p.error||!p.data||p.data.clinica_id!==cid||p.data.tipo_paciente!=="privado")throw Error("El paciente o su tipo ha cambiado. Actualiza la lista.");
   pacientes=[...pacientes.filter(y=>String(y.id)!==String(p.data.id)),p.data];citas=[...citas.filter(y=>String(y.id)!==String(x.id)),x];
   editCita(x.id);document.getElementById("citaFormTitulo")?.scrollIntoView?.({behavior:"smooth",block:"start"});
  }
 }catch(e){if(vigente())alert(e.message||"No se pudo abrir el registro. Actualiza la lista.")}
 finally{if(vigente()){abriendoPendienteAMR=false;if(boton)boton.disabled=false}}
}


/* ===== Centro Fraternidad-Muprespa: seguimiento de expedientes, asistencia y facturación ===== */
let revCentroMutuaAMR=0,datosCentroMutuaAMR=null,cargandoCentroMutuaAMR=false,abriendoCentroMutuaAMR=false,limiteCentroMutuaAMR=30;
const estadosCentroMutuaAMR={activo:"En tratamiento",revisarAlta:"Revisar alta",facturar:"Alta · pendiente de facturar",cobro:"Factura pendiente de cobro",pagada:"Facturada y cobrada",sinSesiones:"Alta sin sesiones · sin factura",revisar:"Revisar datos"};
function puedeCentroMutuaAMR(){return puedeResumenMensual()&&puedeVerSeccion("fraternidadSec")}
function limpiarCentroMutuaAMR(eliminar=false){
 revCentroMutuaAMR++;datosCentroMutuaAMR=null;cargandoCentroMutuaAMR=false;abriendoCentroMutuaAMR=false;limiteCentroMutuaAMR=30;
 const sec=document.getElementById("fraternidadSec");
 if(eliminar){sec?.remove();document.getElementById("amrFraternidadNav")?.remove();document.getElementById("amrFraternidadInicio")?.remove();return}
 if(!sec)return;
 document.getElementById("amrCentroMutuaVista")?.replaceChildren();
 const estado=document.getElementById("amrCentroMutuaEstado"),btn=document.getElementById("amrCentroMutuaActualizar");
 if(estado)estado.textContent="Pulsa Actualizar para consultar el estado de los expedientes.";if(btn)btn.disabled=false;
}
function prepararCentroMutuaAMR(tratamientos,sesiones,fs,ps,hoy=localISO(new Date())){
 const pacientesPorId=new Map(ps.map(p=>[String(p.id),p])),ids=new Set(tratamientos.map(t=>String(t.id))),porTratamiento=new Map(),facturasPorTratamiento=new Map();
 let sesionesHuerfanas=0,facturasHuerfanas=0;
 for(const c of sesiones){if(c.tratamiento_mutua_id==null)continue;const key=String(c.tratamiento_mutua_id);if(!ids.has(key)){sesionesHuerfanas++;continue}if(!porTratamiento.has(key))porTratamiento.set(key,[]);porTratamiento.get(key).push(c)}
 for(const f of fs){if(f.tratamiento_mutua_id==null)continue;const key=String(f.tratamiento_mutua_id);if(!ids.has(key)){facturasHuerfanas++;continue}if(!facturasPorTratamiento.has(key))facturasPorTratamiento.set(key,[]);facturasPorTratamiento.get(key).push(f)}
 const filas=[],totales={activos:0,revisarAlta:0,facturar:0,cobro:0,pagada:0,sinSesiones:0,revisar:0,porFacturarNeto:0,porCobrarNeto:0,asistenciasPendientes:0};
 for(const t of tratamientos){
  const key=String(t.id),p=pacientesPorId.get(String(t.paciente_id)),cs=porTratamiento.get(key)||[],fact=facturasPorTratamiento.get(key)||[],f=fact.length===1?fact[0]:null,n=Number(t.sesiones_autorizadas);
  const autorizadas=Number.isInteger(n)&&n>=1&&n<=100?n:null;
  const realizadas=cs.filter(c=>c.estado==="Realizada").length,programadas=cs.filter(c=>["Confirmada","Pendiente"].includes(c.estado)).length,canceladas=cs.filter(c=>c.estado==="Cancelada").length;
  const atrasadas=cs.filter(c=>["Confirmada","Pendiente"].includes(c.estado)&&typeof c.fecha==="string"&&c.fecha<hoy).length;
  const proximas=cs.filter(c=>["Confirmada","Pendiente"].includes(c.estado)&&typeof c.fecha==="string"&&c.fecha>=hoy).sort((a,b)=>(a.fecha+String(a.hora||"")).localeCompare(b.fecha+String(b.hora||"")));
  const alertas=[];
  if(!p)alertas.push("Paciente no disponible");else if(t.estado==="activo"&&p.tipo_paciente!=="fraternidad")alertas.push("Tipo de paciente por revisar");
  if(!String(t.expediente||"").trim())alertas.push("Número de expediente pendiente");if(autorizadas===null)alertas.push("Sesiones autorizadas no válidas");
  if(cs.some(c=>String(c.paciente_id)!==String(t.paciente_id)))alertas.push("Sesión asociada a otro paciente");
  if(cs.length!==realizadas+programadas+canceladas)alertas.push("Estado de sesión no reconocido");
  if(autorizadas!==null&&realizadas+programadas>autorizadas)alertas.push("Se superan las sesiones autorizadas");
  if(cs.some(c=>c.estado==="Realizada"&&(!c.fecha||c.fecha>hoy)))alertas.push("Revisar fecha de asistencia");
  if(fact.length>1)alertas.push("Más de una factura en el expediente");
  let netoFactura=null,netoPrevisto=null;
  if(f){if(String(f.paciente_id)!==String(t.paciente_id))alertas.push("Factura asociada a otro paciente");const b=centimosResumenAMR(f.total),r=centimosResumenAMR(f.retencion_irpf),l=centimosResumenAMR(f.total_liquido);if(b===null||r===null||l===null||b-r!==l)alertas.push("Importes de factura por revisar");else netoFactura=l}
  let fase="revisar";
  if(t.estado==="activo"){totales.activos++;if(fact.length)alertas.push("Expediente activo con factura");if(!alertas.length)fase=realizadas===autorizadas&&programadas===0?"revisarAlta":"activo"}
  else if(t.estado==="alta"){
   if(programadas>0)alertas.push("Alta con sesiones sin resolver");
   if(realizadas===0&&f)alertas.push("Factura sin sesiones realizadas");
   if(f&&!"pendiente,pagada".split(",").includes(f.estado_cobro))alertas.push("Estado de cobro no verificado");
   if(!alertas.length){fase=realizadas===0?"sinSesiones":!f?"facturar":f.estado_cobro==="pendiente"?"cobro":"pagada";if(fase==="facturar")netoPrevisto=realizadas*1615}
  }else alertas.push("Estado de expediente no reconocido");
  if(fase!=="activo")totales[fase]++;
  if(fase==="facturar")totales.porFacturarNeto+=netoPrevisto;
  if(fase==="cobro")totales.porCobrarNeto+=netoFactura;
  if(t.estado==="activo")totales.asistenciasPendientes+=atrasadas;
  filas.push({id:t.id,pacienteId:t.paciente_id,nombre:p?.nombre||"Paciente no disponible",expediente:String(t.expediente||"Sin número"),estado:t.estado,fase,autorizadas,realizadas,programadas,canceladas,atrasadas,restantes:autorizadas===null?null:Math.max(0,autorizadas-realizadas),porAgendar:autorizadas===null?null:Math.max(0,autorizadas-realizadas-programadas),proxima:proximas[0]?.fecha||null,hora:proximas[0]?.hora||null,alta:t.fecha_alta||null,factura:f?{id:f.id,numero:f.numero,fecha:f.fecha,estado:f.estado_cobro,fechaCobro:f.fecha_cobro}:null,netoPrevisto,netoFactura,alertas,abrible:!!p});
 }
 const prioridad={revisar:0,revisarAlta:1,facturar:2,cobro:3,activo:4,pagada:5,sinSesiones:6};
 filas.sort((x,y)=>prioridad[x.fase]-prioridad[y.fase]||x.nombre.localeCompare(y.nombre,"es")||x.expediente.localeCompare(y.expediente,"es"));
 return {filas,totales,sesionesHuerfanas,facturasHuerfanas};
}
function initCentroMutuaAMR(){
 const dash=document.getElementById("dashboard");if(!dash)return;
 if(!puedeCentroMutuaAMR()){limpiarCentroMutuaAMR(true);return}
 if(!document.getElementById("fraternidadSec")){
  const sec=document.createElement("section");sec.id="fraternidadSec";sec.className="section";
  sec.innerHTML='<header class="topbar"><div><h1>Fraternidad-Muprespa</h1><p>Expedientes, sesiones, altas y facturación.</p></div><button type="button" class="btn" id="amrCentroMutuaActualizar">Actualizar</button></header><div class="card amr-centro-mutua"><div class="amr-centro-filtros"><label>Buscar<input id="amrCentroMutuaBuscar" type="search" placeholder="Paciente o expediente" autocomplete="off"></label><label>Estado<select id="amrCentroMutuaFiltro"><option value="todos">Todos los expedientes</option><option value="activos">Todos los activos</option><option value="activo">En tratamiento</option><option value="revisarAlta">Revisar alta</option><option value="facturar">Pendientes de facturar</option><option value="cobro">Pendientes de cobro</option><option value="pagada">Cobrados</option><option value="sinSesiones">Alta sin sesiones</option><option value="revisar">Revisar datos</option></select></label></div><p id="amrCentroMutuaEstado" role="status" aria-live="polite">Pulsa Actualizar para consultar el estado de los expedientes.</p><div id="amrCentroMutuaVista"></div></div>';
  dash.after(sec);document.getElementById("amrCentroMutuaActualizar").onclick=cargarCentroMutuaAMR;
  for(const id of ["amrCentroMutuaBuscar","amrCentroMutuaFiltro"]){const el=document.getElementById(id);el.addEventListener(id==="amrCentroMutuaBuscar"?"input":"change",()=>{limiteCentroMutuaAMR=30;renderCentroMutuaAMR()})}
 }
 const nav=document.querySelector("nav");
 if(nav&&!document.getElementById("amrFraternidadNav")){
  const b=document.createElement("button");b.type="button";b.id="amrFraternidadNav";b.textContent="Fraternidad";b.onclick=abrirCentroMutuaAMR;
  const anterior=[...nav.querySelectorAll("button")].find(x=>(x.getAttribute("onclick")||"").includes("showSection('pacientes'"));if(anterior)anterior.after(b);else nav.append(b);
 }
 if(!document.getElementById("amrFraternidadInicio")){
  const top=dash.querySelector(".topbar");if(top){const b=document.createElement("button");b.type="button";b.id="amrFraternidadInicio";b.className="btn light";b.textContent="Fraternidad";b.onclick=abrirCentroMutuaAMR;top.append(b)}
 }
}
function abrirCentroMutuaAMR(){
 if(!puedeCentroMutuaAMR())return;showSection("fraternidadSec",document.getElementById("amrFraternidadNav"));cargarCentroMutuaAMR();
}
function vigenteCentroMutuaAMR(epoch,cid,rev){return epoch===accessEpoch&&clinicaActiva?.id===cid&&rev===revCentroMutuaAMR&&puedeCentroMutuaAMR()}
async function cargarCentroMutuaAMR(){
 if(!puedeCentroMutuaAMR()||cargandoCentroMutuaAMR||abriendoCentroMutuaAMR)return;
 const epoch=accessEpoch,cid=clinicaId(),rev=++revCentroMutuaAMR,estado=document.getElementById("amrCentroMutuaEstado"),vista=document.getElementById("amrCentroMutuaVista"),btn=document.getElementById("amrCentroMutuaActualizar");
 datosCentroMutuaAMR=null;cargandoCentroMutuaAMR=true;limiteCentroMutuaAMR=30;if(vista)vista.replaceChildren();if(btn)btn.disabled=true;if(estado)estado.textContent="Consultando expedientes, sesiones y facturas...";
 try{
  const [ts,cs,fs,ps]=await Promise.all([
   filasResumenAMR("tratamientos_mutua","id,paciente_id,expediente,sesiones_autorizadas,estado,fecha_alta",[],epoch,cid),
   filasResumenAMR("citas","id,paciente_id,tratamiento_mutua_id,fecha,hora,estado,estado_pago",[["not","tratamiento_mutua_id","is",null]],epoch,cid),
   filasResumenAMR("facturas","id,paciente_id,tratamiento_mutua_id,numero,fecha,estado_cobro,total,retencion_irpf,total_liquido,fecha_cobro",[["not","tratamiento_mutua_id","is",null]],epoch,cid),
   filasResumenAMR("pacientes","id,nombre,tipo_paciente",[],epoch,cid)
  ]);
  if(!vigenteCentroMutuaAMR(epoch,cid,rev))return;
  datosCentroMutuaAMR=prepararCentroMutuaAMR(ts,cs,fs,ps);renderCentroMutuaAMR();
  if(estado)estado.textContent="Actualizado: "+new Date().toLocaleString("es-ES",{timeZone:"Europe/Madrid"})+".";
 }catch(e){if(vigenteCentroMutuaAMR(epoch,cid,rev)&&estado)estado.textContent="No se pudo consultar Fraternidad: "+(e.message||"error de conexión")+". Reintenta."}
 finally{if(vigenteCentroMutuaAMR(epoch,cid,rev)){cargandoCentroMutuaAMR=false;if(btn)btn.disabled=false}}
}
function renderCentroMutuaAMR(){
 const box=document.getElementById("amrCentroMutuaVista");if(!box)return;if(!puedeCentroMutuaAMR()||!datosCentroMutuaAMR){box.replaceChildren();return}
 const {filas,totales:t,sesionesHuerfanas,facturasHuerfanas}=datosCentroMutuaAMR;
 const tipo=document.getElementById("amrCentroMutuaFiltro")?.value||"todos",q=textoBusquedaAgenda(document.getElementById("amrCentroMutuaBuscar")?.value||"");
 const seleccion=filas.filter(f=>(tipo==="todos"||(tipo==="activos"?f.estado==="activo":f.fase===tipo))&&(!q||q.split(" ").every(part=>textoBusquedaAgenda(f.nombre+" "+f.expediente+" "+(f.factura?.numero||"")).includes(part))));
 const kpis=[["Tratamientos activos",t.activos,"activos","Incluye los pendientes de revisar alta"],["Revisar alta",t.revisarAlta,"revisarAlta","Sesiones autorizadas realizadas"],["Altas por facturar",t.facturar,"facturar",eurosResumenAMR(t.porFacturarNeto)+" netos previstos"],["Facturas pendientes",t.cobro,"cobro",eurosResumenAMR(t.porCobrarNeto)+" netos"],["Cobrados",t.pagada,"pagada","Expedientes facturados y pagados"]];
 box.innerHTML='<div class="amr-centro-kpis" id="amrCentroMutuaKpis"></div><p class="amr-report-note">El aviso de alta indica que se han realizado todas las sesiones autorizadas. El profesional puede dar el alta anticipada en cualquier momento. El neto previsto usa 19 € por sesión y retención del 15 %; se valida al emitir la factura.</p>'+
 (t.asistenciasPendientes?'<p class="amr-centro-aviso">'+t.asistenciasPendientes+' citas anteriores a hoy pendientes de confirmar asistencia.</p>':"")+
 (t.revisar?'<p class="amr-report-warning">'+t.revisar+' expedientes con datos por revisar, excluidos de las cifras de facturación y cobro.</p>':"")+
 (sesionesHuerfanas||facturasHuerfanas?'<p class="amr-report-warning">Registros vinculados a expedientes no disponibles: '+sesionesHuerfanas+' sesiones y '+facturasHuerfanas+' facturas. Revisar antes de facturar.</p>':"")+
 '<p class="amr-report-note">'+seleccion.length+' expedientes encontrados</p>'+
 (seleccion.length?'<div class="amr-centro-lista" id="amrCentroMutuaLista"></div>':'<p class="amr-pendientes-empty">'+(filas.length?"No hay expedientes con estos filtros.":"Todavía no hay expedientes de Fraternidad en esta clínica.")+'</p>');
 const kpi=document.getElementById("amrCentroMutuaKpis");
 for(const [label,n,filter,sub] of kpis){const b=document.createElement("button");b.type="button";b.className="amr-centro-kpi "+(tipo===filter?"selected":"");b.setAttribute("aria-pressed",String(tipo===filter));const sm=document.createElement("small");sm.textContent=label;const num=document.createElement("strong");num.textContent=String(n);const s=document.createElement("span");s.textContent=sub;b.append(sm,num,s);b.onclick=()=>{document.getElementById("amrCentroMutuaFiltro").value=tipo===filter?"todos":filter;limiteCentroMutuaAMR=30;renderCentroMutuaAMR()};kpi?.append(b)}
 const lista=document.getElementById("amrCentroMutuaLista");if(!lista)return;
 for(const f of seleccion.slice(0,limiteCentroMutuaAMR)){
  const item=document.createElement("article");item.className="amr-centro-expediente";
  const info=document.createElement("div");info.className="amr-centro-info";
  const nombre=document.createElement("h3");nombre.textContent=f.nombre;const expediente=document.createElement("p");expediente.textContent="Expediente: "+f.expediente;
  const tag=document.createElement("span");tag.className="amr-centro-tag "+f.fase;tag.textContent=estadosCentroMutuaAMR[f.fase];info.append(nombre,expediente,tag);
  const stats=document.createElement("div");stats.className="amr-centro-sesiones";
  function dato(label,val){const d=document.createElement("div"),b=document.createElement("b"),small=document.createElement("small");b.textContent=val===null?"—":String(val);small.textContent=label;d.append(b,small);stats.append(d)}
  dato("Realizadas / autorizadas",f.realizadas+" / "+(f.autorizadas??"—"));dato("Programadas",f.programadas);dato(f.estado==="alta"?"Autorizadas no realizadas":"Restantes",f.restantes);if(f.estado==="activo")dato("Por agendar",f.porAgendar);
  const detalle=document.createElement("div");detalle.className="amr-centro-detalle";
  if(f.estado==="activo"&&f.proxima){const p=document.createElement("p");p.textContent="Próxima cita: "+fechaFactura(f.proxima)+" "+String(f.hora||"").slice(0,5);detalle.append(p)}
  if(f.atrasadas&&f.estado==="activo"){const p=document.createElement("p");p.className="amr-centro-aviso";p.textContent=f.atrasadas+" citas anteriores a hoy sin confirmar asistencia.";detalle.append(p)}
  if(f.alta){const p=document.createElement("p");p.textContent="Alta: "+fechaFactura(f.alta);detalle.append(p)}
  if(f.factura){const p=document.createElement("p");p.textContent="Factura "+(f.factura.numero||"sin número")+(f.netoFactura!==null?" · "+eurosResumenAMR(f.netoFactura)+" netos":"")+(f.factura.fechaCobro?" · Cobro: "+fechaFactura(f.factura.fechaCobro):"");detalle.append(p)}
  if(f.netoPrevisto!==null){const p=document.createElement("p");p.textContent="Neto previsto: "+eurosResumenAMR(f.netoPrevisto);detalle.append(p)}
  for(const aviso of f.alertas){const p=document.createElement("p");p.className="amr-report-warning";p.textContent=aviso;detalle.append(p)}
  const acciones=document.createElement("div");acciones.className="amr-centro-acciones";
  if(f.abrible){const b=document.createElement("button");b.type="button";b.className="btn light";b.textContent="Abrir expediente";b.onclick=()=>abrirRegistroCentroMutuaAMR(f,"expediente",b);acciones.append(b)}
  if(f.factura){const b=document.createElement("button");b.type="button";b.className="btn light";b.textContent="Ver factura";b.onclick=()=>abrirRegistroCentroMutuaAMR(f,"factura",b);acciones.append(b)}
  if(esAdmin()&&f.fase==="cobro"){const b=document.createElement("button");b.type="button";b.className="btn";b.textContent="Registrar cobro";b.onclick=()=>abrirRegistroCentroMutuaAMR(f,"cobrar",b);acciones.append(b)}
  item.append(info,stats,detalle,acciones);lista.append(item);
 }
 if(limiteCentroMutuaAMR<seleccion.length){const b=document.createElement("button");b.type="button";b.className="btn light";b.textContent="Mostrar más";b.onclick=()=>{limiteCentroMutuaAMR+=30;renderCentroMutuaAMR()};box.append(b)}
}
async function abrirRegistroCentroMutuaAMR(f,accion,boton){
 if(!puedeCentroMutuaAMR()||cargandoCentroMutuaAMR||abriendoCentroMutuaAMR||!datosCentroMutuaAMR?.filas.includes(f))return;
 if(accion==="cobrar"&&(!esAdmin()||f.fase!=="cobro"))return;
 const epoch=accessEpoch,cid=clinicaId(),rev=revCentroMutuaAMR;const vigente=()=>vigenteCentroMutuaAMR(epoch,cid,rev);
 abriendoCentroMutuaAMR=true;if(boton)boton.disabled=true;
 try{
  const [p,ts,cs,fs]=await Promise.all([
   sb.from("pacientes").select("*").eq("clinica_id",cid).eq("id",f.pacienteId).single(),
   filasResumenAMR("tratamientos_mutua","*",[["eq","paciente_id",f.pacienteId]],epoch,cid),
   filasResumenAMR("citas","*",[["eq","paciente_id",f.pacienteId]],epoch,cid),
   filasResumenAMR("facturas","*",[["eq","paciente_id",f.pacienteId]],epoch,cid)
  ]);
  if(!vigente())return;
  const t=ts.find(x=>String(x.id)===String(f.id)),x=fs.find(x=>String(x.id)===String(f.factura?.id)&&String(x.tratamiento_mutua_id)===String(f.id));
  if(!t||t.clinica_id!==cid||String(t.paciente_id)!==String(f.pacienteId))throw Error("El expediente ya no está disponible. Actualiza el centro.");
  if(accion==="expediente"&&(p.error||!p.data||p.data.clinica_id!==cid))throw Error("La ficha del paciente no está disponible.");
  if(accion!=="expediente"&&(!x||x.clinica_id!==cid))throw Error("La factura ya no está disponible. Actualiza el centro.");
  if(accion==="cobrar"){
   const b=centimosResumenAMR(x.total),r=centimosResumenAMR(x.retencion_irpf),l=centimosResumenAMR(x.total_liquido);
   if(x.estado_cobro!=="pendiente"||t.estado!=="alta"||b===null||r===null||l===null||b-r!==l||fs.filter(z=>String(z.tratamiento_mutua_id)===String(t.id)).length!==1)throw Error("El expediente o su factura ha cambiado. Revisa antes de cobrar.");
  }
  const ajeno=y=>String(y.paciente_id)!==String(f.pacienteId);
  tratamientosMutua=[...tratamientosMutua.filter(ajeno),...ts];citas=[...citas.filter(ajeno),...cs];facturas=[...facturas.filter(ajeno),...fs];
  if(!p.error&&p.data?.clinica_id===cid)pacientes=[...pacientes.filter(y=>String(y.id)!==String(p.data.id)),p.data];
  if(accion==="expediente"){if(!editPaciente(p.data.id))return;showSection("pacientes");mutuaSeleccionada=t.id;renderMutuaPaciente();document.getElementById("amrMutuaPanel")?.scrollIntoView?.({behavior:"smooth",block:"start"})}
  else if(accion==="cobrar")await cobrarFacturaMutua(x.id);
  else{abrirFacturaMutua(x.id);document.getElementById("facturaPreview")?.scrollIntoView?.({behavior:"smooth",block:"start"})}
 }catch(e){if(vigente())alert(e.message||"No se pudo abrir el registro. Actualiza el centro.")}
 finally{if(vigente()){abriendoCentroMutuaAMR=false;if(boton)boton.disabled=false}}
}

/* ===== Cierre diario de cobros: arqueo manual, sin cambios en datos clínicos ni bancarios ===== */
let revisionCierreDiarioAMR=0,cierreDiarioAMR=null,cierreDiarioEnCurso=false;
const mediosArqueoAMR=[["efectivo","Efectivo"],["bizum","Bizum"],["tarjeta","Tarjeta (bruto del terminal)"]];
function hoyCierreAMR(){
 return new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
}
function validarDiaCierreAMR(dia){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(dia)||dia<"1900-01-01"||dia>hoyCierreAMR())throw Error("Selecciona una fecha válida, no posterior a hoy.");
 const d=new Date(dia+"T12:00:00Z");
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==dia)throw Error("Selecciona una fecha válida.");
 return dia;
}
function resumenCierreAMR(dia,sesiones,cobros,mutua,clinica,generado=new Date(),tasaBps=95){
 validarDiaCierreAMR(dia);
 const r=resumenContableAMR(dia.slice(0,7),sesiones.filter(c=>c.fecha===dia),cobros.filter(c=>c.fecha_pago===dia),mutua.filter(f=>f.fecha_cobro===dia),clinica,generado,tasaBps);
 return {...r,dia,titulo:dia.slice(8,10)+"/"+dia.slice(5,7)+"/"+dia.slice(0,4)};
}
function importeArqueoAMR(valor){
 const s=String(valor??"").trim();
 if(!s)return null;
 if(!/^\d{1,8}(?:[.,]\d{1,2})?$/.test(s))throw Error("Introduce un importe positivo o cero, con hasta dos decimales.");
 return Math.round(Number(s.replace(",","."))*100);
}
function compararArqueoAMR(r,entradas){
 return mediosArqueoAMR.map(([key,nombre])=>{
  const esperado=r.metodos[key].centimos,comprobado=importeArqueoAMR(entradas[key]);
  return {key,nombre,esperado,comprobado,diferencia:comprobado===null?null:comprobado-esperado};
 });
}
async function consultarCierreDiarioAMR(dia,epoch,cid,tasaBps){
 validarDiaCierreAMR(dia);
 const cols="id,fecha,estado,precio,estado_pago,metodo_pago,fecha_pago,tratamiento_mutua_id";
 const [sesiones,cobros,mutua]=await Promise.all([
  filasResumenAMR("citas",cols,[["eq","fecha",dia]],epoch,cid),
  filasResumenAMR("citas",cols,[["eq","estado_pago","pagado"],["eq","estado","Realizada"],["is","tratamiento_mutua_id",null],["eq","fecha_pago",dia]],epoch,cid),
  filasResumenAMR("facturas","id,tratamiento_mutua_id,estado_cobro,fecha_cobro,total,retencion_irpf,total_liquido",[["eq","estado_cobro","pagada"],["eq","fecha_cobro",dia]],epoch,cid)
 ]);
 if(epoch!==accessEpoch||!puedeResumenMensual()||clinicaId()!==cid)throw Error("La sesión de clínica ha cambiado.");
 return resumenCierreAMR(dia,sesiones,cobros,mutua,clinicaActiva?.nombre,new Date(),tasaBps);
}
function limpiarCierreDiarioAMR(eliminar=false){
 revisionCierreDiarioAMR++;cierreDiarioAMR=null;cierreDiarioEnCurso=false;
 const panel=document.getElementById("amrCierreDiarioPanel");
 if(eliminar){panel?.remove();document.getElementById("amrCierreDiarioInicio")?.remove();return}
 if(!panel)return;
 const estado=document.getElementById("amrCierreDiarioEstado"),actualizar=document.getElementById("amrCierreDiarioActualizar"),pdf=document.getElementById("amrCierreDiarioPDF"),arqueo=document.getElementById("amrCierreDiarioArqueo");
 document.getElementById("amrCierreDiarioVista")?.replaceChildren();
 document.getElementById("amrCierreDiarioComparacion")?.replaceChildren();
 if(estado)estado.textContent="Pulsa Consultar para revisar los cobros de esa fecha.";
 if(actualizar)actualizar.disabled=false;if(pdf)pdf.disabled=true;if(arqueo)arqueo.hidden=true;
 for(const [key] of mediosArqueoAMR){const input=document.getElementById("amrArqueo_"+key);if(input)input.value=""}
}
function initCierreDiarioAMR(){
 const sec=document.getElementById("facturas"),dash=document.getElementById("dashboard");if(!sec)return;
 if(!puedeResumenMensual()){limpiarCierreDiarioAMR(true);return}
 if(!document.getElementById("amrCierreDiarioPanel")){
  const card=document.createElement("div");card.id="amrCierreDiarioPanel";card.className="card amr-monthly-report";
  card.innerHTML='<div class="cardHead"><div><h2>Cierre diario de cobros</h2><p>Compara los cobros registrados con los importes comprobados. No modifica los registros.</p></div></div><div class="amr-monthly-controls"><label>Fecha<input id="amrCierreDiarioFecha" type="date"></label><label>Comisión tarjeta (%)<input id="amrCierreDiarioTasa" type="number" min="0" max="100" step="0.01" value="0.95"></label><button type="button" class="btn light" id="amrCierreDiarioActualizar">Consultar</button><button type="button" class="btn" id="amrCierreDiarioPDF" disabled>Descargar PDF</button></div><p id="amrCierreDiarioEstado" role="status" aria-live="polite">Pulsa Consultar para revisar los cobros de esa fecha.</p><div id="amrCierreDiarioVista"></div><div id="amrCierreDiarioArqueo" hidden><h3>Comprobación de cobros (opcional)</h3><p class="amr-report-note">Indica solo los importes de cobros de ese día. En efectivo, excluye el fondo inicial y otros movimientos; en tarjeta, usa el total bruto del terminal, antes de comisiones.</p><div class="amr-monthly-controls">'+mediosArqueoAMR.map(([key,nombre])=>'<label>'+nombre+' (€)<input type="text" inputmode="decimal" id="amrArqueo_'+key+'" autocomplete="off" placeholder="Sin comprobar"></label>').join("")+'</div><div id="amrCierreDiarioComparacion" aria-live="polite"></div><p class="amr-report-note">Los importes comprobados son temporales: descárgalos en PDF si deseas conservarlos. No se guardan en la nube.</p></div>';
  const resumen=document.getElementById("amrResumenMensual");if(resumen)resumen.after(card);else sec.prepend(card);
  const fecha=document.getElementById("amrCierreDiarioFecha");fecha.value=hoyCierreAMR();fecha.max=hoyCierreAMR();
  fecha.addEventListener("change",()=>limpiarCierreDiarioAMR());document.getElementById("amrCierreDiarioTasa").addEventListener("input",()=>limpiarCierreDiarioAMR());
  document.getElementById("amrCierreDiarioActualizar").onclick=cargarCierreDiarioAMR;
  document.getElementById("amrCierreDiarioPDF").onclick=descargarCierreDiarioAMR;
  for(const [key] of mediosArqueoAMR)document.getElementById("amrArqueo_"+key).addEventListener("input",renderComparacionCierreAMR);
 }
 if(dash&&!document.getElementById("amrCierreDiarioInicio")){
  const top=dash.querySelector(".topbar");
  if(top){const b=document.createElement("button");b.type="button";b.id="amrCierreDiarioInicio";b.className="btn light";b.textContent="Cierre diario";b.onclick=()=>{abrirContabilidadAMR("cierre")};top.appendChild(b)}
 }
}
function tablaCierreAMR(headers,rows){
 return '<div class="amr-report-table-wrap"><table class="amr-report-table"><thead><tr>'+headers.map(h=>'<th scope="col">'+escapeFactura(h)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+escapeFactura(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
}
function vistaCierreDiarioAMR(r){
 const g=r.grupos,t=r.tarjeta,i=r.incidencias;
 return '<div class="amr-report-kpis"><div><small>Cobrado en la fecha</small><b>'+eurosResumenAMR(r.totalCobrado)+'</b></div><div><small>Sesiones realizadas</small><b>'+g.realizadas.n+'</b></div><div><small>Sesiones del día pendientes de pago</small><b>'+g.pendientes.n+' · '+eurosResumenAMR(g.pendientes.centimos)+'</b></div></div><h3>Cobros registrados por fecha de pago</h3>'+tablaCierreAMR(["Método","Registros","Importe"],metodosResumenAMR.map(([key,n])=>[n,r.metodos[key].n,eurosResumenAMR(r.metodos[key].centimos)]).concat([["Total cobrado","",eurosResumenAMR(r.totalCobrado)]]))+'<h3>Actividad del día</h3>'+tablaCierreAMR(["Estado actual","Citas"],[["Confirmadas",g.confirmadas.n],["Pendientes de confirmar",g.pendientesConfirmar.n],["Realizadas pagadas",g.pagadas.n],["Realizadas pendientes de pago",g.pendientes.n],["Realizadas sin verificar",g.sinVerificar.n],["Canceladas",g.canceladas.n],["Otros estados",g.otros.n]])+'<p><b>Tarjeta:</b> comisión estimada '+etiquetaTasaTarjetaAMR(t.tasaBps)+' · '+eurosResumenAMR(t.comision)+' · Neto estimado '+eurosResumenAMR(t.neto)+'.</p><p class="amr-report-note">Fraternidad se incluye por el importe líquido de las facturas cobradas. El total no suma facturas privadas por separado. La comisión es una estimación; contrástala con Softpay. Si se registra un cobro después, el resultado puede cambiar.</p>'+(Object.values(i).some(Boolean)?'<p role="alert" class="amr-report-warning">Datos por revisar: sesiones sin precio '+i.sinPrecio+', pagadas sin fecha '+i.sinFechaPago+', cobros sin importe '+i.sinImporteCobro+', facturas mutua incompletas '+i.sinImporteMutua+'.</p>':"");
}
function leerArqueoCierreAMR(r){
 return compararArqueoAMR(r,Object.fromEntries(mediosArqueoAMR.map(([key])=>[key,document.getElementById("amrArqueo_"+key)?.value??""])));
}
function renderComparacionCierreAMR(){
 const el=document.getElementById("amrCierreDiarioComparacion"),pdf=document.getElementById("amrCierreDiarioPDF");
 if(!cierreDiarioAMR||!puedeResumenMensual()||!el){if(pdf)pdf.disabled=true;return}
 try{
  const c=leerArqueoCierreAMR(cierreDiarioAMR),n=c.filter(x=>x.comprobado!==null).length,descuadres=c.filter(x=>x.diferencia!==null&&x.diferencia!==0).length;
  el.innerHTML=tablaCierreAMR(["Método","Registrado","Comprobado","Diferencia","Resultado"],c.map(x=>[x.nombre,eurosResumenAMR(x.esperado),x.comprobado===null?"—":eurosResumenAMR(x.comprobado),x.diferencia===null?"—":(x.diferencia>0?"+":"")+eurosResumenAMR(x.diferencia),x.diferencia===null?"Sin comprobar":x.diferencia===0?"Coincide":x.diferencia<0?"Falta importe":"Sobra importe"]))+'<p class="amr-report-note">'+(n===0?"Todavía no se ha comprobado ningún método.":n+" de 3 métodos comprobados · "+descuadres+" con diferencia.")+'</p>';
  if(pdf)pdf.disabled=false;
 }catch(e){el.textContent=e.message;if(pdf)pdf.disabled=true}
}
async function cargarCierreDiarioAMR(){
 if(!puedeResumenMensual()||cierreDiarioEnCurso)return;
 limpiarCierreDiarioAMR();const dia=document.getElementById("amrCierreDiarioFecha")?.value||"",epoch=accessEpoch,cid=clinicaId(),rev=++revisionCierreDiarioAMR;
 const estado=document.getElementById("amrCierreDiarioEstado"),vista=document.getElementById("amrCierreDiarioVista"),btn=document.getElementById("amrCierreDiarioActualizar"),arqueo=document.getElementById("amrCierreDiarioArqueo");
 const vigente=()=>epoch===accessEpoch&&rev===revisionCierreDiarioAMR&&puedeResumenMensual()&&clinicaActiva?.id===cid;
 cierreDiarioEnCurso=true;if(btn)btn.disabled=true;if(estado)estado.textContent="Consultando los cobros de la fecha...";
 try{
  const tasa=tasaTarjetaAMR(document.getElementById("amrCierreDiarioTasa")?.value??"0.95");
  const r=await consultarCierreDiarioAMR(dia,epoch,cid,tasa);if(!vigente())return;
  cierreDiarioAMR=r;if(vista)vista.innerHTML=vistaCierreDiarioAMR(r);if(arqueo)arqueo.hidden=false;renderComparacionCierreAMR();
  if(estado)estado.textContent="Datos del "+r.titulo+" · consulta: "+r.generado+".";
 }catch(e){if(vigente()&&estado)estado.textContent="No se pudo consultar: "+(e.message||"error de conexión")}
 finally{if(vigente()){cierreDiarioEnCurso=false;if(btn)btn.disabled=false}}
}
function descargarCierreDiarioAMR(){
 if(!puedeResumenMensual()||!cierreDiarioAMR||cierreDiarioEnCurso)return;
 const estado=document.getElementById("amrCierreDiarioEstado");
 try{
  const r=cierreDiarioAMR,c=leerArqueoCierreAMR(r),pdf=pdfResumenMensualAMR(r,c),url=URL.createObjectURL(new Blob([pdf],{type:"application/pdf"}));
  const link=document.createElement("a");link.href=url;link.download="AMR-cierre-diario-"+r.dia+".pdf";document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  if(estado)estado.textContent="PDF del "+r.titulo+" generado. Revisa las descargas.";
 }catch(e){if(estado)estado.textContent="No se pudo generar el PDF: "+e.message}
}

/* ===== Control de asistencia: revisar citas sin resolver, sin alterar registros automáticamente ===== */
let revRevisionAsistenciaAMR=0,datosRevisionAsistenciaAMR=null,cargandoRevisionAsistenciaAMR=false,abriendoRevisionAsistenciaAMR=false,limiteRevisionAsistenciaAMR=30;
function puedeRevisionAsistenciaAMR(){
 return !!clinicaActiva&&["admin","fisio","supervisor"].includes(rolActual())&&puedeVerSeccion("revisionAsistenciaSec");
}
function horaMadridAsistenciaAMR(){
 return new Intl.DateTimeFormat("es-ES",{timeZone:"Europe/Madrid",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date());
}
function inicioRevisionAsistenciaAMR(hoy=hoyCierreAMR()){
 const d=new Date(hoy+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-29);return d.toISOString().slice(0,10);
}
function limitesRevisionAsistenciaAMR(desde,hasta){
 validarDiaCierreAMR(hasta);
 if(desde){validarDiaCierreAMR(desde);if(desde>hasta)throw Error("La fecha Desde debe ser anterior o igual a Hasta.")}
 return {desde:desde||"",hasta};
}
function vigenciaRevisionAsistenciaAMR(epoch,cid,rev){
 return epoch===accessEpoch&&String(clinicaActiva?.id)===String(cid)&&rev===revRevisionAsistenciaAMR&&puedeRevisionAsistenciaAMR();
}
function evaluarCitaRevisionAMR(c,p,t,hoy,hora){
 const programada=["Confirmada","Pendiente"].includes(c.estado);
 const tipo=c.tratamiento_mutua_id!=null||p?.tipo_paciente==="fraternidad"?"fraternidad":p?.tipo_paciente==="privado"?"privado":"sin-clasificar";
 const problemas=[];
 if(!p)problemas.push("Paciente no disponible");
 if(!programada)problemas.push("Estado de asistencia no reconocido");
 if(programada&&(c.estado_pago!=null||c.metodo_pago!=null||c.fecha_pago!=null))problemas.push("Datos de cobro incompatibles con cita programada");
 if(tipo==="fraternidad"&&(!t||t.estado!=="activo"||String(t.paciente_id)!==String(c.paciente_id)||p?.tipo_paciente!=="fraternidad"))problemas.push("Expediente de Fraternidad por revisar");
 if(tipo==="sin-clasificar")problemas.push("Tipo de paciente sin clasificar");
 const h=horaAgenda(c.hora);
 const horaValida=/^([01]\d|2[0-3]):[0-5]\d$/.test(h);
 if(!horaValida)problemas.push("Hora no válida");
 const fechaValida=typeof c.fecha==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(c.fecha);
 if(!fechaValida)problemas.push("Fecha no válida");
 const temporal=fechaValida&&(c.fecha<hoy||c.fecha===hoy&&horaValida&&h<=hora);
 return {tipo,problemas,preparable:programada&&temporal&&!problemas.length,abrible:!!p,grupo:problemas.length?"revisar":c.fecha<hoy?"atrasada":"hoy"};
}
function prepararRevisionAsistenciaAMR(cs,ps,ts,desde,hasta,hoy=hoyCierreAMR(),hora=horaMadridAsistenciaAMR()){
 const porPaciente=new Map(ps.map(p=>[String(p.id),p])),porExpediente=new Map(ts.map(t=>[String(t.id),t]));
 const totales={atrasadas:0,hoy:0,realizadas:0,canceladas:0,revisar:0,total:0},filas=[];
 for(const c of cs){
  if(typeof c.fecha!=="string"||c.fecha>hasta||c.fecha>hoy||desde&&c.fecha<desde)continue;
  totales.total++;
  if(c.estado==="Realizada"){totales.realizadas++;continue}
  if(c.estado==="Cancelada"){totales.canceladas++;continue}
  const p=porPaciente.get(String(c.paciente_id)),t=porExpediente.get(String(c.tratamiento_mutua_id)),v=evaluarCitaRevisionAMR(c,p,t,hoy,hora);
  if(v.grupo==="revisar")totales.revisar++;else if(v.grupo==="atrasada")totales.atrasadas++;else totales.hoy++;
  filas.push({...v,id:c.id,pacienteId:c.paciente_id,nombre:p?.nombre||"Paciente no disponible",fecha:c.fecha,hora:horaAgenda(c.hora),estado:c.estado||"Sin estado",tratamientoId:c.tratamiento_mutua_id??null});
 }
 const prioridad={revisar:0,atrasada:1,hoy:2};
 filas.sort((a,b)=>prioridad[a.grupo]-prioridad[b.grupo]||(a.fecha+a.hora).localeCompare(b.fecha+b.hora)||a.nombre.localeCompare(b.nombre,"es"));
 return {filas,totales,desde,hasta,hoy};
}
async function filasRevisionAsistenciaAMR(tabla,cols,filtros,epoch,cid,rev){
 const filas=[];let ultimo=null;
 for(;;){
  if(!vigenciaRevisionAsistenciaAMR(epoch,cid,rev))throw Error("La sesión o consulta ha cambiado.");
  let q=sb.from(tabla).select(cols).eq("clinica_id",cid);
  for(const [op,...args] of filtros)q=q[op](...args);
  if(ultimo!==null)q=q.gt("id",ultimo);
  const r=await q.order("id",{ascending:true}).limit(500);if(r.error)throw r.error;
  const lote=r.data||[];if(!lote.length)break;
  filas.push(...lote);const siguiente=lote.at(-1).id;if(siguiente===ultimo||siguiente==null)throw Error("No se pudo completar la lectura paginada.");
  ultimo=siguiente;
 }
 return filas;
}
function limpiarRevisionAsistenciaAMR(eliminar=false){
 revRevisionAsistenciaAMR++;datosRevisionAsistenciaAMR=null;cargandoRevisionAsistenciaAMR=false;abriendoRevisionAsistenciaAMR=false;limiteRevisionAsistenciaAMR=30;
 const sec=document.getElementById("revisionAsistenciaSec");
 if(eliminar){sec?.remove();document.getElementById("amrAsistenciaNav")?.remove();document.getElementById("amrAsistenciaInicio")?.remove();return}
 if(!sec)return;
 document.getElementById("amrAsistenciaVista")?.replaceChildren();
 const estado=document.getElementById("amrAsistenciaEstado"),boton=document.getElementById("amrAsistenciaActualizar");
 if(estado)estado.textContent="Pulsa Actualizar para consultar las citas.";if(boton)boton.disabled=false;
}
function initRevisionAsistenciaAMR(){
 const dash=document.getElementById("dashboard");if(!dash)return;
 if(!puedeRevisionAsistenciaAMR()){limpiarRevisionAsistenciaAMR(true);return}
 if(!document.getElementById("revisionAsistenciaSec")){
  const sec=document.createElement("section");sec.id="revisionAsistenciaSec";sec.className="section";
  sec.innerHTML='<header class="topbar"><div><h1>Control de asistencia</h1><p>Revisa las citas programadas sin asistencia registrada.</p></div><button type="button" class="btn" id="amrAsistenciaActualizar">Actualizar</button></header><div class="card amr-centro-mutua"><div class="amr-monthly-controls"><label>Desde<input id="amrAsistenciaDesde" type="date"></label><label>Hasta<input id="amrAsistenciaHasta" type="date"></label><button type="button" class="btn light" id="amrAsistenciaTodo">Todo el historial</button></div><div class="amr-centro-filtros"><label>Buscar<input type="search" id="amrAsistenciaBuscar" placeholder="Paciente o fecha" autocomplete="off"></label><label>Tipo<select id="amrAsistenciaTipo"><option value="todos">Todos</option><option value="privado">Privados</option><option value="fraternidad">Fraternidad</option><option value="sin-clasificar">Sin clasificar</option></select></label><label>Situación<select id="amrAsistenciaFiltro"><option value="todos">Todas sin resolver</option><option value="atrasada">Anteriores a hoy</option><option value="hoy">Citas de hoy</option><option value="revisar">Datos por revisar</option></select></label></div><p id="amrAsistenciaEstado" role="status" aria-live="polite">Pulsa Actualizar para consultar las citas.</p><div id="amrAsistenciaVista"></div></div>';
  dash.after(sec);
  const hoy=hoyCierreAMR(),desde=document.getElementById("amrAsistenciaDesde"),hasta=document.getElementById("amrAsistenciaHasta");
  desde.value=inicioRevisionAsistenciaAMR(hoy);desde.max=hoy;hasta.value=hoy;hasta.max=hoy;
  for(const el of [desde,hasta])el.addEventListener("change",()=>limpiarRevisionAsistenciaAMR());
  document.getElementById("amrAsistenciaActualizar").onclick=cargarRevisionAsistenciaAMR;
  document.getElementById("amrAsistenciaTodo").onclick=()=>{desde.value="";hasta.value=hoyCierreAMR();limpiarRevisionAsistenciaAMR();cargarRevisionAsistenciaAMR()};
  for(const id of ["amrAsistenciaBuscar","amrAsistenciaTipo","amrAsistenciaFiltro"])document.getElementById(id).addEventListener(id==="amrAsistenciaBuscar"?"input":"change",()=>{limiteRevisionAsistenciaAMR=30;renderRevisionAsistenciaAMR()});
 }
 const nav=document.querySelector("nav");
 if(nav&&!document.getElementById("amrAsistenciaNav")){
  const button=document.createElement("button");button.type="button";button.id="amrAsistenciaNav";button.textContent="Asistencia";button.onclick=abrirRevisionAsistenciaAMR;
  const anterior=[...nav.querySelectorAll("button")].find(x=>(x.getAttribute("onclick")||"").includes("showSection('agenda'"));if(anterior)anterior.after(button);else nav.append(button);
 }
 if(!document.getElementById("amrAsistenciaInicio")){
  const top=dash.querySelector(".topbar");
  if(top){const b=document.createElement("button");b.type="button";b.id="amrAsistenciaInicio";b.className="btn light";b.textContent="Control de asistencia";b.onclick=abrirRevisionAsistenciaAMR;top.append(b)}
 }
}
function abrirRevisionAsistenciaAMR(){
 if(!puedeRevisionAsistenciaAMR())return;showSection("revisionAsistenciaSec",document.getElementById("amrAsistenciaNav"));cargarRevisionAsistenciaAMR();
}
async function cargarRevisionAsistenciaAMR(){
 if(!puedeRevisionAsistenciaAMR()||cargandoRevisionAsistenciaAMR||abriendoRevisionAsistenciaAMR)return;
 const epoch=accessEpoch,cid=clinicaId(),rev=++revRevisionAsistenciaAMR;
 const estado=document.getElementById("amrAsistenciaEstado"),vista=document.getElementById("amrAsistenciaVista"),btn=document.getElementById("amrAsistenciaActualizar");
 datosRevisionAsistenciaAMR=null;cargandoRevisionAsistenciaAMR=true;limiteRevisionAsistenciaAMR=30;
 if(vista)vista.replaceChildren();if(btn)btn.disabled=true;if(estado)estado.textContent="Consultando la agenda de la clínica...";
 const vigente=()=>vigenciaRevisionAsistenciaAMR(epoch,cid,rev);
 try{
  const {desde,hasta}=limitesRevisionAsistenciaAMR(document.getElementById("amrAsistenciaDesde")?.value||"",document.getElementById("amrAsistenciaHasta")?.value||"");
  const filtros=[["lte","fecha",hasta]];if(desde)filtros.push(["gte","fecha",desde]);
  const [cs,ps,ts]=await Promise.all([
   filasRevisionAsistenciaAMR("citas","id,paciente_id,fecha,hora,estado,estado_pago,metodo_pago,fecha_pago,tratamiento_mutua_id",filtros,epoch,cid,rev),
   filasRevisionAsistenciaAMR("pacientes","id,nombre,tipo_paciente",[],epoch,cid,rev),
   filasRevisionAsistenciaAMR("tratamientos_mutua","id,paciente_id,estado",[],epoch,cid,rev)
  ]);
  if(!vigente())return;
  datosRevisionAsistenciaAMR=prepararRevisionAsistenciaAMR(cs,ps,ts,desde,hasta);
  renderRevisionAsistenciaAMR();if(estado)estado.textContent="Actualizado: "+new Date().toLocaleString("es-ES",{timeZone:"Europe/Madrid"})+".";
 }catch(e){if(vigente()&&estado)estado.textContent="No se pudo consultar la agenda: "+(e.message||"error de conexión")}
 finally{if(vigente()){cargandoRevisionAsistenciaAMR=false;if(btn)btn.disabled=false}}
}
function renderRevisionAsistenciaAMR(){
 if(!puedeRevisionAsistenciaAMR()||!datosRevisionAsistenciaAMR)return;
 const box=document.getElementById("amrAsistenciaVista");if(!box)return;
 const {filas,totales:t,desde,hasta}=datosRevisionAsistenciaAMR;
 const q=textoBusquedaAgenda(document.getElementById("amrAsistenciaBuscar")?.value||""),tipo=document.getElementById("amrAsistenciaTipo")?.value||"todos",situacion=document.getElementById("amrAsistenciaFiltro")?.value||"todos";
 const filtradas=filas.filter(f=>(situacion==="todos"||f.grupo===situacion)&&(tipo==="todos"||f.tipo===tipo)&&(!q||q.split(" ").every(part=>textoBusquedaAgenda(f.nombre+" "+f.fecha+" "+fechaFactura(f.fecha)+" "+f.hora).includes(part))));
 const kpis=[["Citas anteriores a hoy",t.atrasadas],["Citas de hoy sin resolver",t.hoy],["Registros por revisar",t.revisar],["Realizadas en el periodo",t.realizadas],["Canceladas en el periodo",t.canceladas]];
 box.innerHTML='<div class="amr-report-kpis">'+kpis.map(([n,v])=>'<div><small>'+n+'</small><b>'+v+'</b></div>').join("")+'</div><p class="amr-report-note">'+(desde?fechaFactura(desde):"Todo el historial")+' – '+fechaFactura(hasta)+' · '+filtradas.length+' citas en la lista. Las citas de hoy pueden no haber comenzado. No se actualiza ninguna hasta que guardes la cita.</p>'+(filtradas.length?'<div class="amr-pendientes-list" id="amrAsistenciaLista"></div>':'<p class="amr-pendientes-empty">'+(filas.length?"No hay coincidencias con los filtros.":"No hay citas pendientes de resolver en el periodo consultado.")+'</p>');
 const lista=document.getElementById("amrAsistenciaLista");if(!lista)return;
 for(const f of filtradas.slice(0,limiteRevisionAsistenciaAMR)){
  const item=document.createElement("div");item.className="amr-pendientes-item";
  const info=document.createElement("div");info.className="amr-pendientes-info";
  const nombre=document.createElement("b");nombre.textContent=f.nombre;
  const fecha=document.createElement("small");fecha.textContent=fechaFactura(f.fecha)+" · "+(f.hora||"Sin hora")+" · "+(f.tipo==="fraternidad"?"Fraternidad":f.tipo==="privado"?"Privado":"Sin clasificar");
  const tag=document.createElement("span");tag.className="amr-pendientes-tag "+(f.grupo==="revisar"?"revisar":f.tipo==="fraternidad"?"mutua":"privado");tag.textContent=(f.grupo==="atrasada"?"Asistencia pendiente":f.grupo==="hoy"?"Hoy · por resolver":"Revisar datos")+" · "+f.estado;
  info.append(nombre,fecha,tag);
  for(const problema of f.problemas){const detalle=document.createElement("small");detalle.textContent=problema;info.append(detalle)}
  const acciones=document.createElement("div");acciones.className="amr-pendientes-actions";
  if(f.abrible){const ver=document.createElement("button");ver.type="button";ver.className="btn light";ver.textContent=esSupervisor()?"Ver cita":"Abrir cita";ver.onclick=()=>abrirCitaRevisionAsistenciaAMR(f,false,ver);acciones.append(ver)}
  if(f.preparable&&!esSupervisor()){const preparar=document.createElement("button");preparar.type="button";preparar.className="btn";preparar.textContent="Preparar realizada";preparar.onclick=()=>abrirCitaRevisionAsistenciaAMR(f,true,preparar);acciones.append(preparar)}
  item.append(info,acciones);lista.append(item);
 }
 if(limiteRevisionAsistenciaAMR<filtradas.length){const b=document.createElement("button");b.type="button";b.className="btn light";b.textContent="Mostrar más";b.onclick=()=>{limiteRevisionAsistenciaAMR+=30;renderRevisionAsistenciaAMR()};box.append(b)}
}
async function abrirCitaRevisionAsistenciaAMR(f,preparar,boton){
 if(!puedeRevisionAsistenciaAMR()||guardandoCita||cargandoRevisionAsistenciaAMR||abriendoRevisionAsistenciaAMR||!datosRevisionAsistenciaAMR?.filas.includes(f)||!f.abrible)return;
 if(preparar&&(!f.preparable||esSupervisor()))return;
 const epoch=accessEpoch,cid=clinicaId(),rev=revRevisionAsistenciaAMR,vigente=()=>vigenciaRevisionAsistenciaAMR(epoch,cid,rev);
 abriendoRevisionAsistenciaAMR=true;if(boton)boton.disabled=true;
 try{
  const [r,p]=await Promise.all([sb.from("citas").select("*").eq("clinica_id",cid).eq("id",f.id).single(),sb.from("pacientes").select("*").eq("clinica_id",cid).eq("id",f.pacienteId).single()]);
  if(!vigente())return;
  const c=r.data;
  if(r.error||!c||String(c.clinica_id)!==String(cid)||String(c.id)!==String(f.id)||String(c.paciente_id)!==String(f.pacienteId)||c.fecha!==f.fecha||horaAgenda(c.hora)!==f.hora||String(c.estado||"Sin estado")!==f.estado||String(c.tratamiento_mutua_id??null)!==String(f.tratamientoId))throw Error("La cita ha cambiado. Actualiza el control de asistencia.");
  if(p.error||!p.data||String(p.data.clinica_id)!==String(cid)||String(p.data.id)!==String(c.paciente_id))throw Error("La ficha del paciente no está disponible.");
  let t=null;
  if(c.tratamiento_mutua_id!=null){
   const q=await sb.from("tratamientos_mutua").select("*").eq("clinica_id",cid).eq("id",c.tratamiento_mutua_id).single();if(!vigente())return;
   if(q.error||!q.data||String(q.data.clinica_id)!==String(cid)||String(q.data.paciente_id)!==String(c.paciente_id)||String(q.data.id)!==String(c.tratamiento_mutua_id))throw Error("El expediente no está disponible. Actualiza y revisa la ficha.");
   t=q.data;
  }
  if(preparar&&!evaluarCitaRevisionAMR(c,p.data,t,hoyCierreAMR(),horaMadridAsistenciaAMR()).preparable)throw Error("No se puede preparar la asistencia: la cita todavía no ha comenzado o sus datos han cambiado.");
  if(guardandoCita)return;
  pacientes=[...pacientes.filter(y=>String(y.id)!==String(p.data.id)),p.data];citas=[...citas.filter(y=>String(y.id)!==String(c.id)),c];
  if(t)tratamientosMutua=[...tratamientosMutua.filter(y=>String(y.id)!==String(t.id)),t];
  const nav=[...document.querySelectorAll("nav button")].find(x=>(x.getAttribute("onclick")||"").includes("showSection('agenda'"));
  if(nav){document.querySelectorAll("nav button").forEach(b=>b.classList.remove("active"));nav.classList.add("active")}
  editCita(c.id);
  if(preparar&&String(citaEditId)===String(c.id)){
   citaEstado.value="Realizada";document.getElementById("amrPago").value="pendiente";actualizarCobrosAgenda();
   document.getElementById("amrCobroAviso").textContent=c.tratamiento_mutua_id!=null?"Asistencia preparada. Fraternidad se cobra por factura al alta. Pulsa Guardar cita si se realizó.":"Asistencia preparada, pendiente de pago. Verifica el cobro y pulsa Guardar cita si se realizó.";
  }
  document.getElementById("citaFormTitulo")?.scrollIntoView?.({behavior:"smooth",block:"start"});
 }catch(e){if(vigente())alert(e.message||"No se pudo abrir la cita. Actualiza la lista.")}
 finally{if(vigente()){abriendoRevisionAsistenciaAMR=false;if(boton)boton.disabled=false}}
}

/* ===== Control documental (consulta, no modifica registros clínicos) ===== */
let revDocsAMR=0,datosDocsAMR=null,cargandoDocsAMR=false,abriendoDocsAMR=false,limiteDocsAMR=30;
function puedeDocsAMR(){
 return !!clinicaActiva?.id&&["admin","fisio","supervisor"].includes(rolActual())&&puedeVerSeccion("documentosSec");
}
function vigenciaDocsAMR(epoch,cid,rev){
 return epoch===accessEpoch&&String(clinicaActiva?.id)===String(cid)&&rev===revDocsAMR&&puedeDocsAMR();
}
function fechaRegistroDocsAMR(value){
 const t=Date.parse(value||"");return Number.isFinite(t)?new Date(t).toLocaleDateString("es-ES",{timeZone:"Europe/Madrid"}):"Fecha sin registrar";
}
function prepararDocsAMR(ps,docs,firmas,cs,desde,hasta){
 const porPaciente=new Map(ps.map(p=>[String(p.id),{id:p.id,nombre:String(p.nombre||"Paciente sin nombre"),tipo:p.tipo_paciente,rgpd:null,fisio:null,realizadas:0,vinculadas:0,pendientes:[],sinVinculo:0,revisar:0}]));
 const porCita=new Map(cs.filter(c=>c.estado==="Realizada"&&c.fecha>=desde&&c.fecha<=hasta).map(c=>[String(c.id),c]));
 const firmadas=new Set();
 for(const d of docs){
  const p=porPaciente.get(String(d.paciente_id));if(!p||d.anulado_at||d.aceptado!==true||!["rgpd","fisio"].includes(d.tipo))continue;
  const fecha=d.fecha||d.created_at||"";
  if(!p[d.tipo]||Date.parse(fecha)>Date.parse(p[d.tipo].fecha))p[d.tipo]={fecha};
 }
 for(const f of firmas){
  const p=porPaciente.get(String(f.paciente_id));
  if(!p||f.anulado_at||f.confirmado!==true||typeof f.fecha!=="string"||f.fecha<desde||f.fecha>hasta)continue;
  if(f.cita_id==null){p.sinVinculo++;continue}
  const c=porCita.get(String(f.cita_id));
  if(!c||String(c.paciente_id)!==String(f.paciente_id)||c.fecha!==f.fecha||horaAgenda(c.hora)!==horaAgenda(f.hora)){p.revisar++;continue}
  firmadas.add(String(c.id));
 }
 let sinPaciente=0;
 for(const c of porCita.values()){
  const p=porPaciente.get(String(c.paciente_id));if(!p){sinPaciente++;continue}
  p.realizadas++;
  if(firmadas.has(String(c.id)))p.vinculadas++;
  else p.pendientes.push({id:c.id,fecha:c.fecha,hora:horaAgenda(c.hora)});
 }
 const filas=[...porPaciente.values()];
 const totales={pacientes:filas.length,rgpd:0,fisio:0,completos:0,realizadas:0,vinculadas:0,sinVinculo:0,revisar:0,pendientes:0,sinPaciente};
 for(const p of filas){
  if(!p.rgpd)totales.rgpd++;if(!p.fisio)totales.fisio++;if(p.rgpd&&p.fisio)totales.completos++;
  totales.realizadas+=p.realizadas;totales.vinculadas+=p.vinculadas;totales.pendientes+=p.pendientes.length;totales.sinVinculo+=p.sinVinculo;totales.revisar+=p.revisar;
  p.pendientes.sort((a,b)=>(b.fecha+b.hora).localeCompare(a.fecha+a.hora));
 }
 filas.sort((a,b)=>Number(!b.rgpd||!b.fisio||b.pendientes.length>0)-Number(!a.rgpd||!a.fisio||a.pendientes.length>0)||a.nombre.localeCompare(b.nombre,"es"));
 return {filas,totales,desde,hasta};
}
async function filasDocsAMR(tabla,cols,filtros,epoch,cid,rev){
 const filas=[];let ultimo=null;
 for(;;){
  if(!vigenciaDocsAMR(epoch,cid,rev))throw Error("La sesión o consulta ha cambiado.");
  let q=sb.from(tabla).select(cols).eq("clinica_id",cid);
  for(const [op,...args] of filtros)q=q[op](...args);
  if(ultimo!==null)q=q.gt("id",ultimo);
  const r=await q.order("id",{ascending:true}).limit(500);
  if(!vigenciaDocsAMR(epoch,cid,rev))throw Error("La sesión o consulta ha cambiado.");
  if(r.error)throw r.error;
  const lote=r.data||[];if(!lote.length)break;
  filas.push(...lote);const siguiente=lote.at(-1).id;if(siguiente===ultimo||siguiente==null)throw Error("No se pudo completar la lectura paginada.");
  ultimo=siguiente;
 }
 return filas;
}
function limpiarDocsAMR(eliminar=false){
 revDocsAMR++;datosDocsAMR=null;cargandoDocsAMR=false;abriendoDocsAMR=false;limiteDocsAMR=30;
 if(eliminar){document.getElementById("documentosSec")?.remove();document.getElementById("amrDocsNav")?.remove();document.getElementById("amrDocsInicio")?.remove();return}
 document.getElementById("amrDocsVista")?.replaceChildren();
 const estado=document.getElementById("amrDocsEstado"),boton=document.getElementById("amrDocsActualizar");
 if(estado)estado.textContent="Pulsa Actualizar para consultar la documentación.";if(boton)boton.disabled=false;
}
function initDocsAMR(){
 const dash=document.getElementById("dashboard");if(!dash)return;
 if(!puedeDocsAMR()){limpiarDocsAMR(true);return}
 if(!document.getElementById("documentosSec")){
  const sec=document.createElement("section");sec.id="documentosSec";sec.className="section";
  sec.innerHTML='<header class="topbar"><div><h1>Control documental</h1><p>Consentimiento, protección de datos y firmas de sesiones.</p></div><button type="button" class="btn" id="amrDocsActualizar">Actualizar</button></header><div class="card amr-centro-mutua"><p class="amr-report-note">Consentimientos: todo el historial. Sesiones realizadas y firmas: periodo indicado.</p><div class="amr-monthly-controls"><label>Sesiones desde<input id="amrDocsDesde" type="date"></label><label>Hasta<input id="amrDocsHasta" type="date"></label></div><div class="amr-centro-filtros"><label>Buscar paciente<input type="search" id="amrDocsBuscar" placeholder="Nombre del paciente" autocomplete="off"></label><label>Tipo<select id="amrDocsTipo"><option value="todos">Todos</option><option value="privado">Privados</option><option value="fraternidad">Fraternidad</option></select></label><label>Situación<select id="amrDocsFiltro"><option value="pendientes">Por revisar</option><option value="todos">Todos</option><option value="rgpd">Sin RGPD registrado</option><option value="fisio">Sin consentimiento registrado</option><option value="sesiones">Sesiones sin firma vinculada</option><option value="historicas">Firmas sin vincular o por revisar</option><option value="registrados">Ambos documentos registrados</option></select></label></div><p id="amrDocsEstado" role="status" aria-live="polite">Pulsa Actualizar para consultar la documentación.</p><div id="amrDocsVista"></div></div>';
  dash.after(sec);
  const hoy=hoyCierreAMR(),desde=document.getElementById("amrDocsDesde"),hasta=document.getElementById("amrDocsHasta");
  desde.value=inicioRevisionAsistenciaAMR(hoy);desde.max=hoy;hasta.value=hoy;hasta.max=hoy;
  for(const el of [desde,hasta])el.addEventListener("change",()=>{limpiarDocsAMR();cargarDocsAMR()});
  document.getElementById("amrDocsActualizar").onclick=cargarDocsAMR;
  for(const id of ["amrDocsBuscar","amrDocsTipo","amrDocsFiltro"])document.getElementById(id).addEventListener(id==="amrDocsBuscar"?"input":"change",()=>{limiteDocsAMR=30;renderDocsAMR()});
 }
 const top=dash.querySelector(".topbar");
 if(top&&!document.getElementById("amrDocsInicio")){
  const button=document.createElement("button");button.type="button";button.id="amrDocsInicio";button.className="btn light";button.textContent="Control documental";button.onclick=abrirDocsAMR;top.append(button);
 }
}
function abrirDocsAMR(){
 if(!puedeDocsAMR())return;showSection("documentosSec",document.querySelector?.("nav button[onclick*='dashboard']"));cargarDocsAMR();
}
async function cargarDocsAMR(){
 if(!puedeDocsAMR()||cargandoDocsAMR||abriendoDocsAMR)return;
 const epoch=accessEpoch,cid=clinicaId(),rev=++revDocsAMR;
 const estado=document.getElementById("amrDocsEstado"),vista=document.getElementById("amrDocsVista"),btn=document.getElementById("amrDocsActualizar");
 datosDocsAMR=null;cargandoDocsAMR=true;limiteDocsAMR=30;
 if(vista)vista.replaceChildren();if(btn)btn.disabled=true;if(estado)estado.textContent="Consultando registros de la clínica...";
 const vigente=()=>vigenciaDocsAMR(epoch,cid,rev);
 try{
  const {desde,hasta}=limitesRevisionAsistenciaAMR(document.getElementById("amrDocsDesde")?.value||"",document.getElementById("amrDocsHasta")?.value||"");
  if(!desde)throw Error("Indica la fecha de inicio del periodo de sesiones.");
  const fechas=[["gte","fecha",desde],["lte","fecha",hasta]],firma=[["not","firma","is",null],["neq","firma",""]];
  const [ps,docs,firmas,cs]=await Promise.all([
   filasDocsAMR("pacientes","id,nombre,tipo_paciente",[],epoch,cid,rev),
   filasDocsAMR("consentimientos","id,paciente_id,tipo,fecha,created_at,aceptado,anulado_at",[["in","tipo",["rgpd","fisio"]],["eq","aceptado",true],...firma],epoch,cid,rev),
   filasDocsAMR("firmas_sesiones","id,cita_id,paciente_id,fecha,hora,confirmado,anulado_at",[...fechas,["eq","confirmado",true],...firma],epoch,cid,rev),
   filasDocsAMR("citas","id,paciente_id,fecha,hora,estado",[...fechas,["eq","estado","Realizada"]],epoch,cid,rev)
  ]);
  if(!vigente())return;
  datosDocsAMR=prepararDocsAMR(ps,docs,firmas,cs,desde,hasta);
  renderDocsAMR();if(estado)estado.textContent="Actualizado: "+new Date().toLocaleString("es-ES",{timeZone:"Europe/Madrid"})+".";
 }catch(e){if(vigente()&&estado)estado.textContent="No se pudo consultar la documentación. Comprueba las fechas y la conexión y vuelve a intentarlo."}
 finally{if(vigente()){cargandoDocsAMR=false;if(btn)btn.disabled=false}}
}
function renderDocsAMR(){
 if(!puedeDocsAMR()||!datosDocsAMR)return;
 const box=document.getElementById("amrDocsVista");if(!box)return;
 const {filas,totales:t,desde,hasta}=datosDocsAMR;
 const q=textoBusquedaAgenda(document.getElementById("amrDocsBuscar")?.value||""),tipo=document.getElementById("amrDocsTipo")?.value||"todos",filtro=document.getElementById("amrDocsFiltro")?.value||"pendientes";
 const condiciones={todos:()=>true,pendientes:p=>!p.rgpd||!p.fisio||p.pendientes.length>0||p.sinVinculo>0||p.revisar>0,rgpd:p=>!p.rgpd,fisio:p=>!p.fisio,sesiones:p=>p.pendientes.length>0,historicas:p=>p.sinVinculo>0||p.revisar>0,registrados:p=>!!p.rgpd&&!!p.fisio};
 const filtradas=filas.filter(p=>(condiciones[filtro]||condiciones.pendientes)(p)&&(tipo==="todos"||p.tipo===tipo)&&(!q||q.split(/\s+/).every(part=>textoBusquedaAgenda(p.nombre).includes(part))));
 const kpis=[["Pacientes con ambos documentos registrados",t.completos],["Sin RGPD registrado",t.rgpd],["Sin consentimiento registrado",t.fisio],["Sesiones realizadas sin firma vinculada",t.pendientes],["Firmas sin cita vinculada",t.sinVinculo],["Firmas con vínculo por revisar",t.revisar]];
 box.innerHTML='<div class="amr-report-kpis">'+kpis.map(([n,v])=>'<div><small>'+n+'</small><b>'+v+'</b></div>').join("")+'</div><p class="amr-report-note">'+filtradas.length+' de '+t.pacientes+' pacientes · sesiones del '+fechaFactura(desde)+' al '+fechaFactura(hasta)+'. '+t.vinculadas+' de '+t.realizadas+' sesiones con una firma vinculada coincidente. '+(t.sinPaciente?t.sinPaciente+' citas sin ficha disponible. ':'')+'Los indicadores comprueban registros con aceptación/confirmación y archivo de firma no vacío; no verifican su contenido, vigencia o validez legal. Las firmas históricas sin cita no se asignan automáticamente.</p>'+(filtradas.length?'<div class="amr-pendientes-list" id="amrDocsLista"></div>':'<p class="amr-pendientes-empty">No hay pacientes que coincidan con los filtros.</p>');
 const lista=document.getElementById("amrDocsLista");if(!lista)return;
 for(const p of filtradas.slice(0,limiteDocsAMR)){
  const item=document.createElement("div");item.className="amr-pendientes-item";
  const info=document.createElement("div");info.className="amr-pendientes-info";
  const nombre=document.createElement("b");nombre.textContent=p.nombre;
  const tipoTexto=document.createElement("small");tipoTexto.textContent=p.tipo==="fraternidad"?"Fraternidad":p.tipo==="privado"?"Privado":"Sin clasificar";
  info.append(nombre,tipoTexto);
  for(const [k,label] of [["rgpd","Protección de datos"],["fisio","Consentimiento informado"]]){
   const tag=document.createElement("span");tag.className="amr-pendientes-tag "+(p[k]?"privado":"revisar");tag.textContent=label+": "+(p[k]?"Registrado · "+fechaRegistroDocsAMR(p[k].fecha):"No consta aceptación con archivo de firma");info.append(tag);
  }
  const sesiones=document.createElement("small");sesiones.textContent=p.vinculadas+" de "+p.realizadas+" sesiones realizadas con firma vinculada. "+p.sinVinculo+" firmas sin cita; "+p.revisar+" vínculos por revisar.";info.append(sesiones);
  if(p.pendientes.length){
   const det=document.createElement("details"),sum=document.createElement("summary");sum.textContent=p.pendientes.length+" sesiones realizadas sin firma vinculada";det.append(sum);
   for(const s of p.pendientes){const row=document.createElement("div");row.textContent=fechaFactura(s.fecha)+" · "+(s.hora||"Sin hora");det.append(row)}info.append(det);
  }
  const acciones=document.createElement("div");acciones.className="amr-pendientes-actions";
  if(!esSupervisor()){
   for(const [k,label] of [["rgpd","Abrir RGPD"],["fisio","Abrir consentimiento"]]){
    if(p[k])continue;const b=document.createElement("button");b.type="button";b.className="btn light";b.textContent=label;b.onclick=()=>abrirPacienteDocsAMR(p,k,b);acciones.append(b);
   }
  }
  const ver=document.createElement("button");ver.type="button";ver.className="btn light";ver.textContent="Abrir módulo legal";ver.onclick=()=>abrirPacienteDocsAMR(p,"rgpd",ver);acciones.append(ver);
  item.append(info,acciones);lista.append(item);
 }
 if(limiteDocsAMR<filtradas.length){const b=document.createElement("button");b.type="button";b.className="btn light";b.textContent="Mostrar más";b.onclick=()=>{limiteDocsAMR+=30;renderDocsAMR()};box.append(b)}
}
function hayBorradorDocsAMR(){
 if(legalAcepta.checked||legalNotas.value.trim())return true;
 const c=document.getElementById("firmaCanvas");if(!c||!c.width||!c.height)return false;
 try{const pix=c.getContext("2d").getImageData(0,0,c.width,c.height).data;for(let i=3;i<pix.length;i+=4)if(pix[i])return true;return false}catch{return true}
}
async function abrirPacienteDocsAMR(p,tipo,boton){
 if(!puedeDocsAMR()||guardandoLegal||cargandoDocsAMR||abriendoDocsAMR||!datosDocsAMR?.filas.includes(p)||!["rgpd","fisio"].includes(tipo))return;
 const epoch=accessEpoch,cid=clinicaId(),rev=revDocsAMR,vigente=()=>vigenciaDocsAMR(epoch,cid,rev);
 abriendoDocsAMR=true;if(boton)boton.disabled=true;
 try{
  const result=await sb.from("pacientes").select("*").eq("clinica_id",cid).eq("id",p.id).single();
  if(!vigente()||guardandoLegal)return;
  if(result.error||!result.data||String(result.data.id)!==String(p.id)||String(result.data.clinica_id)!==String(cid))throw Error("La ficha no está disponible. Actualiza la lista.");
  const mismo=String(legalPaciente.value)===String(p.id)&&legalTipo.value===tipo;
  if(!mismo&&hayBorradorDocsAMR()&&!confirm("Hay un documento en preparación. ¿Descartar ese borrador sin guardar y abrir el documento seleccionado?"))return;
  if(!mismo){clearFirma();legalNotas.value="";legalAcepta.checked=false}
  pacientes=[...pacientes.filter(y=>String(y.id)!==String(p.id)),result.data];
  const nav=[...document.querySelectorAll("nav button")].find(x=>(x.getAttribute("onclick")||"").includes("showSection('legal'"));
  showSection("legal",nav);
  legalPaciente.value=String(p.id);legalTipo.value=tipo;renderLegalDoc();renderLegalHistory();
 }catch(e){if(vigente())alert(e.message||"No se pudo abrir la ficha.")}
 finally{if(vigente()){abriendoDocsAMR=false;if(boton)boton.disabled=false}}
}

/* ===== Gastos y balance mensual: gestión financiera aislada por clínica ===== */
const categoriasGastoAMR=[["alquiler","Alquiler / hipoteca"],["suministros","Luz, agua y suministros"],["material","Material fungible"],["equipamiento","Equipamiento"],["personal","Personal"],["autonomos","Autónomos / Seguridad Social"],["seguros","Seguros"],["mantenimiento","Mantenimiento y limpieza"],["software","Software y comunicaciones"],["comisiones","Comisiones bancarias / Softpay"],["impuestos","Impuestos y tasas"],["otros","Otros gastos"]];
const metodosGastoAMR=[["efectivo","Efectivo"],["bizum","Bizum"],["tarjeta","Tarjeta"],["transferencia","Transferencia"],["domiciliacion","Domiciliación"],["otros","Otro"]];
const colsGastoAMR="id,clinica_id,fecha,categoria,concepto,proveedor,referencia,importe_centimos,fecha_pago,metodo_pago,anulado,revision";
let clinicaFormGastosAMR=null;
let revGastosAMR=0,datosGastosAMR=null,cargandoGastosAMR=false,escribiendoGastoAMR=false,limiteGastosAMR=40,editGastoAMR=null,draftGastoAMR=null;
function puedeGastosAMR(){return !!clinicaActiva?.id&&["admin","supervisor"].includes(rolActual())&&puedeVerSeccion("gastosSec")}
function puedeEscribirGastosAMR(){return puedeGastosAMR()&&esAdmin()}
function vigenteGastosAMR(epoch,cid,rev){return epoch===accessEpoch&&String(clinicaActiva?.id)===String(cid)&&rev===revGastosAMR&&puedeGastosAMR()}
function importeGastoAMR(raw){
 const s=String(raw??"").trim();if(!/^\d{1,8}(?:[.,]\d{1,2})?$/.test(s))throw Error("Introduce un importe mayor de cero, con hasta dos decimales (ej. 19,50).");
 const [ent,dec=""]=s.replace(",",".").split("."),n=Number(ent)*100+Number(dec.padEnd(2,"0"));
 if(n<=0||!Number.isSafeInteger(n)||n>9999999999)throw Error("Importe no válido.");return n;
}
function validarGastoAMR(raw){
 const fecha=validarDiaCierreAMR(raw.fecha),concepto=String(raw.concepto??"").trim(),proveedor=String(raw.proveedor??"").trim(),referencia=String(raw.referencia??"").trim();
 if(!categoriasGastoAMR.some(([k])=>k===raw.categoria))throw Error("Selecciona una categoría de gasto.");
 if(!concepto||concepto.length>200||proveedor.length>120||referencia.length>100)throw Error("Indica el concepto (máximo 200 caracteres) y comprueba proveedor y referencia.");
 if(!["pendiente","pagado"].includes(raw.estado))throw Error("Selecciona el estado del gasto.");
 let fecha_pago=null,metodo_pago=null;
 if(raw.estado==="pagado"){
  fecha_pago=validarDiaCierreAMR(raw.fecha_pago);
  if(fecha_pago<fecha)throw Error("La fecha de pago no puede ser anterior a la fecha del gasto.");
  if(!metodosGastoAMR.some(([k])=>k===raw.metodo_pago))throw Error("Selecciona la forma de pago.");
  metodo_pago=raw.metodo_pago;
 }
 return {fecha,categoria:raw.categoria,concepto,proveedor,referencia,importe_centimos:importeGastoAMR(raw.importe),fecha_pago,metodo_pago};
}
function prepararBalanceGastosAMR(mes,emitidos,pagados,resumen,periodo=null){
 const l=periodo||limitesMesAMR(mes),enMes=d=>typeof d==="string"&&d>=l.inicio&&d<l.fin;
 const unicos=new Map([...emitidos,...pagados].map(g=>[String(g.id),g]));
 const grupos=Object.fromEntries(categoriasGastoAMR.map(([k])=>[k,{registrado:0,pagado:0,pendiente:0,n:0}]));
 const total={registrado:0,pagado:0,pendiente:0,anulados:0,incidencias:0};
 const filas=[];
 for(const g of unicos.values()){
  const n=Number(g.importe_centimos),enFecha=enMes(g.fecha),enPago=enMes(g.fecha_pago);
  if(!enFecha&&!enPago)continue;
  if(!Number.isSafeInteger(n)||n<=0||!grupos[g.categoria]){total.incidencias++;continue}
  filas.push(g);
  if(g.anulado){total.anulados++;continue}
  const bucket=grupos[g.categoria];
  if(enFecha){bucket.registrado+=n;total.registrado+=n;bucket.n++;if(!g.fecha_pago){bucket.pendiente+=n;total.pendiente+=n}}
  if(enPago){bucket.pagado+=n;total.pagado+=n}
 }
 filas.sort((a,b)=>String(b.fecha_pago&&enMes(b.fecha_pago)?b.fecha_pago:b.fecha).localeCompare(String(a.fecha_pago&&enMes(a.fecha_pago)?a.fecha_pago:a.fecha))||String(a.id).localeCompare(String(b.id)));
 const balance=resumen.totalCobrado-total.pagado;
 return {...l,filas,grupos,total,resumen,balance};
}
function gastoElAMR(k){return document.getElementById("amrGasto"+k)}
function limpiarGastosAMR(eliminar=false,reiniciarPeriodo=true){
 if(eliminar||reiniciarPeriodo)limpiarBalancePeriodoAMR();
 revGastosAMR++;datosGastosAMR=null;cargandoGastosAMR=false;limiteGastosAMR=40;
 if(eliminar){clinicaFormGastosAMR=null;editGastoAMR=null;draftGastoAMR=null;escribiendoGastoAMR=false;document.getElementById("gastosSec")?.remove();document.getElementById("amrGastosNav")?.remove();return}
 gastoElAMR("Vista")?.replaceChildren();
 const estado=gastoElAMR("Aviso"),btn=gastoElAMR("Actualizar"),pdf=gastoElAMR("PDF"),csv=gastoElAMR("CSV");
 if(estado)estado.textContent="Pulsa Actualizar para consultar el mes.";if(btn)btn.disabled=escribiendoGastoAMR;if(pdf)pdf.disabled=true;if(csv)csv.disabled=true;
}
function formularioGastoNuevoAMR(){
 editGastoAMR=null;draftGastoAMR=null;
 for(const k of ["Concepto","Proveedor","Referencia","Importe"])if(gastoElAMR(k))gastoElAMR(k).value="";
 for(const k of ["Fecha","FechaPago"])if(gastoElAMR(k)){gastoElAMR(k).value=hoyCierreAMR();gastoElAMR(k).max=hoyCierreAMR()}
 if(gastoElAMR("Categoria"))gastoElAMR("Categoria").value="";
 if(gastoElAMR("Estado"))gastoElAMR("Estado").value="pendiente";
 if(gastoElAMR("Metodo"))gastoElAMR("Metodo").value="";
 if(gastoElAMR("Titulo"))gastoElAMR("Titulo").textContent="Registrar gasto";
 actualizarPagoGastoAMR();
}
function actualizarPagoGastoAMR(){
 const paid=gastoElAMR("Estado")?.value==="pagado";
 const box=gastoElAMR("PagoCampos");if(box){box.hidden=!paid;box.style.display=paid?"":"none"}
}
function bloqueoFormularioGastoAMR(valor){
 for(const k of ["Fecha","Categoria","Concepto","Proveedor","Referencia","Importe","Estado","FechaPago","Metodo","Guardar","Nuevo","Mes","Actualizar"])if(gastoElAMR(k))gastoElAMR(k).disabled=valor;
 for(const k of ["PDF","CSV"]){const b=gastoElAMR(k);if(b)b.disabled=valor||!datosGastosAMR;}
 const periodoBtn=periodoElAMR("Consultar");if(periodoBtn)periodoBtn.disabled=valor||cargandoBalancePeriodoAMR;
}
function initGastosAMR(){
 const dash=document.getElementById("dashboard");if(!dash)return;
 if(!puedeGastosAMR()){limpiarGastosAMR(true);return}
 if(clinicaFormGastosAMR!==null&&clinicaFormGastosAMR!==String(clinicaActiva.id))limpiarGastosAMR(true);
 clinicaFormGastosAMR=String(clinicaActiva.id);
 if(!document.getElementById("gastosSec")){
  const sec=document.createElement("section");sec.id="gastosSec";sec.className="section";
  const opts=(lst,placeholder)=>'<option value="">'+placeholder+'</option>'+lst.map(([k,n])=>'<option value="'+k+'">'+escapeFactura(n)+'</option>').join("");
  sec.innerHTML='<header class="topbar"><div><h1>Control de gastos</h1><p>Pagos, gastos pendientes y balances de tesorería.</p></div></header><div class="card amr-centro-mutua" id="amrGastoForm"><h2 id="amrGastoTitulo">Registrar gasto</h2><div class="amr-centro-filtros"><label>Fecha del gasto<input type="date" id="amrGastoFecha"></label><label>Categoría<select id="amrGastoCategoria">'+opts(categoriasGastoAMR,"Seleccionar categoría")+'</select></label><label>Importe (€)<input type="text" inputmode="decimal" id="amrGastoImporte" placeholder="0,00" maxlength="11"></label></div><div class="amr-centro-filtros"><label>Concepto<input id="amrGastoConcepto" maxlength="200" placeholder="Ej. Alquiler diciembre" autocomplete="off"></label><label>Proveedor (opcional)<input id="amrGastoProveedor" maxlength="120" autocomplete="off"></label><label>N.º justificante (opcional)<input id="amrGastoReferencia" maxlength="100" autocomplete="off"></label></div><div class="amr-centro-filtros"><label>Estado<select id="amrGastoEstado"><option value="pendiente">Pendiente de pago</option><option value="pagado">Pagado</option></select></label></div><div class="amr-centro-filtros" id="amrGastoPagoCampos" hidden><label>Fecha de pago<input id="amrGastoFechaPago" type="date"></label><label>Forma de pago<select id="amrGastoMetodo">'+opts(metodosGastoAMR,"Seleccionar forma de pago")+'</select></label></div><div class="amr-pendientes-actions"><button type="button" class="btn" id="amrGastoGuardar">Guardar gasto</button><button type="button" class="btn light" id="amrGastoNuevo">Nuevo / limpiar</button></div><p id="amrGastoFormAviso" role="status" aria-live="polite"></p></div><div class="card amr-centro-mutua"><h2>Balance trimestral y anual</h2><div class="amr-monthly-controls"><label>Periodo<select id="amrBalanceTipo"><option value="trimestre">Trimestral</option><option value="anual">Anual</option></select></label><label>Año<input id="amrBalanceAnio" type="number" min="1900" step="1" inputmode="numeric"></label><label id="amrBalanceTrimestreBox">Trimestre<select id="amrBalanceTrimestre"><option value="1">1º · Ene–Mar</option><option value="2">2º · Abr–Jun</option><option value="3">3º · Jul–Sep</option><option value="4">4º · Oct–Dic</option></select></label></div><div class="amr-pendientes-actions"><button type="button" class="btn" id="amrBalanceConsultar">Consultar balance</button><button type="button" class="btn light" id="amrBalancePDF" disabled>Descargar PDF</button><button type="button" class="btn light" id="amrBalanceCSV" disabled>Exportar CSV (Excel)</button></div><p id="amrBalanceAviso" role="status" aria-live="polite"></p><div id="amrBalanceVista"></div></div><div class="card amr-centro-mutua"><div class="amr-monthly-controls"><label>Mes<input id="amrGastoMes" type="month"></label><button type="button" class="btn light" id="amrGastoActualizar">Actualizar</button><button type="button" class="btn" id="amrGastoPDF" disabled>Descargar PDF</button><button type="button" class="btn light" id="amrGastoCSV" disabled>Exportar CSV (Excel)</button></div><div class="amr-centro-filtros"><label>Buscar gasto<input id="amrGastoBuscar" type="search" placeholder="Concepto, proveedor o justificante" autocomplete="off"></label><label>Categoría<select id="amrGastoFiltroCategoria"><option value="todos">Todas</option>'+categoriasGastoAMR.map(([k,n])=>'<option value="'+k+'">'+escapeFactura(n)+'</option>').join("")+'</select></label><label>Estado<select id="amrGastoFiltro"><option value="todos">Todos</option><option value="pagado">Pagados</option><option value="pendiente">Pendientes</option><option value="anulado">Anulados</option></select></label></div><p id="amrGastoAviso" role="status" aria-live="polite"></p><div id="amrGastoVista"></div></div>';
  dash.after(sec);
  gastoElAMR("Mes").value=hoyCierreAMR().slice(0,7);gastoElAMR("Mes").max=hoyCierreAMR().slice(0,7);gastoElAMR("Filtro").value="todos";gastoElAMR("FiltroCategoria").value="todos";
  formularioGastoNuevoAMR();
  gastoElAMR("Estado").addEventListener("change",actualizarPagoGastoAMR);
  gastoElAMR("Guardar").onclick=guardarGastoAMR;
  gastoElAMR("Nuevo").onclick=()=>{if(!escribiendoGastoAMR&&(!hayBorradorGastoAMR()||confirm("¿Descartar los cambios de este formulario?"))){formularioGastoNuevoAMR();gastoElAMR("FormAviso").textContent=""}};
  gastoElAMR("Actualizar").onclick=cargarGastosAMR;
  gastoElAMR("PDF").onclick=descargarBalanceGastosAMR;
  gastoElAMR("CSV").onclick=descargarBalanceCsvAMR;
  iniciarBalancePeriodoAMR();
  gastoElAMR("Mes").addEventListener("change",()=>{limpiarGastosAMR(false,false);cargarGastosAMR()});
  for(const k of ["Buscar","Filtro","FiltroCategoria"])gastoElAMR(k).addEventListener(k==="Buscar"?"input":"change",()=>{limiteGastosAMR=40;renderGastosAMR()});
 }
 const form=gastoElAMR("Form");if(form){form.hidden=!puedeEscribirGastosAMR();form.style.display=puedeEscribirGastosAMR()?"":"none"}
}
function abrirGastosAMR(){if(puedeGastosAMR())abrirContabilidadAMR("gastos")}

async function cargarGastosAMR(){
 if(!puedeGastosAMR()||cargandoGastosAMR||escribiendoGastoAMR)return;
 const epoch=accessEpoch,cid=clinicaId(),rev=++revGastosAMR,vigente=()=>vigenteGastosAMR(epoch,cid,rev);
 const estado=gastoElAMR("Aviso"),vista=gastoElAMR("Vista"),btn=gastoElAMR("Actualizar"),pdf=gastoElAMR("PDF"),csv=gastoElAMR("CSV");
 datosGastosAMR=null;cargandoGastosAMR=true;limiteGastosAMR=40;vista?.replaceChildren();if(btn)btn.disabled=true;if(pdf)pdf.disabled=true;if(csv)csv.disabled=true;if(estado)estado.textContent="Consultando los gastos y cobros del mes...";
 try{
  const mes=gastoElAMR("Mes")?.value||"",l=limitesMesAMR(mes);if(mes>hoyCierreAMR().slice(0,7))throw Error("Selecciona un mes no posterior al actual.");
  const [emitidos,pagados,resumen]=await Promise.all([
   filasResumenAMR("gastos_clinica",colsGastoAMR,[["gte","fecha",l.inicio],["lt","fecha",l.fin]],epoch,cid),
   filasResumenAMR("gastos_clinica",colsGastoAMR,[["eq","anulado",false],["gte","fecha_pago",l.inicio],["lt","fecha_pago",l.fin]],epoch,cid),
   consultarResumenAMR(mes,epoch,cid)
  ]);
  if(!vigente())return;datosGastosAMR=prepararBalanceGastosAMR(mes,emitidos,pagados,resumen);renderGastosAMR();
  if(pdf)pdf.disabled=false;if(csv)csv.disabled=false;if(estado)estado.textContent="Actualizado: "+resumen.generado+".";
 }catch(e){if(vigente()&&estado)estado.textContent="No se pudo consultar el mes: "+(e.message||"error de conexión")}
 finally{if(vigente()){cargandoGastosAMR=false;if(btn)btn.disabled=false}}
}
function estadoGastoAMR(g){return g.anulado?"anulado":g.fecha_pago?"pagado":"pendiente"}
function renderGastosAMR(){
 if(!puedeGastosAMR()||!datosGastosAMR)return;
 const box=gastoElAMR("Vista");if(!box)return;
 const r=datosGastosAMR,t=r.total,fmt=eurosResumenAMR;
 const busq=textoBusquedaAgenda(gastoElAMR("Buscar")?.value||""),cat=gastoElAMR("FiltroCategoria")?.value||"todos",estado=gastoElAMR("Filtro")?.value||"todos";
 const filtradas=r.filas.filter(g=>(cat==="todos"||g.categoria===cat)&&(estado==="todos"||estadoGastoAMR(g)===estado)&&(!busq||busq.split(/\s+/).every(term=>textoBusquedaAgenda(g.concepto+" "+g.proveedor+" "+g.referencia).includes(term))));
 const kpis=[["Cobros registrados",r.resumen.totalCobrado],["Gastos pagados en el mes",t.pagado],["Balance de cobros y pagos",r.balance],["Gastos del mes pendientes",t.pendiente]];
 const categorias=categoriasGastoAMR.map(([k,n])=>[n,fmt(r.grupos[k].registrado),fmt(r.grupos[k].pagado),fmt(r.grupos[k].pendiente)]);
 categorias.push(["TOTAL",fmt(t.registrado),fmt(t.pagado),fmt(t.pendiente)]);
 box.innerHTML='<div class="amr-report-kpis">'+kpis.map(([n,v])=>'<div><small>'+n+'</small><b>'+fmt(v)+'</b></div>').join("")+'</div><p class="amr-report-note">Balance de tesorería de '+escapeFactura(r.titulo)+': cobros registrados (Fraternidad por líquido) menos gastos pagados. Registra aquí las comisiones reales de Softpay; no se descuentan automáticamente. No incluye ingresos o gastos que no se hayan registrado. No es el beneficio fiscal.</p>'+((t.incidencias||Object.values(r.resumen.incidencias).some(Boolean))?'<p role="status">Hay registros contables por revisar en los informes de cobros o gastos. Comprueba los importes y fechas antes de usar este balance.</p>':'')+'<h3>Gastos por categoría</h3>'+tablaCierreAMR(["Categoría","Registrados","Pagados en el mes","Pendientes del mes"],categorias)+'<p class="amr-report-note">Registrados y pendientes: por fecha del gasto y estado actual. Pagados: por fecha de pago, incluso si el gasto es de un mes anterior. Los anulados no suman.</p><h3>Movimientos · '+filtradas.length+'</h3>'+(filtradas.length?'<div class="amr-pendientes-list" id="amrGastoLista"></div>':'<p class="amr-pendientes-empty">No hay gastos para esta selección.</p>');
 const lista=gastoElAMR("Lista");if(!lista)return;
 for(const g of filtradas.slice(0,limiteGastosAMR)){
  const item=document.createElement("div");item.className="amr-pendientes-item";
  const info=document.createElement("div");info.className="amr-pendientes-info";
  const concepto=document.createElement("b");concepto.textContent=g.concepto+" · "+fmt(Number(g.importe_centimos));
  const detalle=document.createElement("small");detalle.textContent=fechaFactura(g.fecha)+" · "+(categoriasGastoAMR.find(([k])=>k===g.categoria)?.[1]||g.categoria)+(g.proveedor?" · "+g.proveedor:"")+(g.referencia?" · Ref. "+g.referencia:"");
  const tag=document.createElement("span");tag.className="amr-pendientes-tag "+(g.anulado?"revisar":g.fecha_pago?"privado":"mutua");tag.textContent=g.anulado?"Anulado":g.fecha_pago?"Pagado "+fechaFactura(g.fecha_pago)+" · "+(metodosGastoAMR.find(([k])=>k===g.metodo_pago)?.[1]||"Sin forma de pago"):"Pendiente de pago";
  info.append(concepto,detalle,tag);
  const acciones=document.createElement("div");acciones.className="amr-pendientes-actions";
  if(puedeEscribirGastosAMR()&&!g.anulado){
   const add=(nombre,fn,clase="btn light")=>{const b=document.createElement("button");b.type="button";b.className=clase;b.textContent=nombre;b.disabled=escribiendoGastoAMR;b.onclick=fn;acciones.append(b)};
   add("Editar",()=>editarGastoAMR(g,false));if(!g.fecha_pago)add("Registrar pago",()=>editarGastoAMR(g,true),"btn");add("Anular",()=>anularGastoAMR(g));
  }
  item.append(info,acciones);lista.append(item);
 }
 if(limiteGastosAMR<filtradas.length){const b=document.createElement("button");b.type="button";b.className="btn light";b.textContent="Mostrar más";b.onclick=()=>{limiteGastosAMR+=40;renderGastosAMR()};box.append(b)}
}
function hayBorradorGastoAMR(){return !!editGastoAMR||!!draftGastoAMR||["Concepto","Proveedor","Referencia","Importe","Categoria"].some(k=>!!gastoElAMR(k)?.value)}
function editarGastoAMR(g,pagar=false){
 if(!puedeEscribirGastosAMR()||escribiendoGastoAMR||cargandoGastosAMR||!datosGastosAMR?.filas.includes(g)||g.anulado)return;
 if(hayBorradorGastoAMR()&&!confirm("El formulario contiene un borrador. ¿Descartarlo y abrir el gasto seleccionado?"))return;
 editGastoAMR=g;draftGastoAMR=null;
 for(const [k,v] of [["Fecha",g.fecha],["Categoria",g.categoria],["Concepto",g.concepto],["Proveedor",g.proveedor],["Referencia",g.referencia],["Importe",(Number(g.importe_centimos)/100).toFixed(2).replace(".",",")],["Estado",g.fecha_pago||pagar?"pagado":"pendiente"],["FechaPago",g.fecha_pago||hoyCierreAMR()],["Metodo",g.metodo_pago||""]])gastoElAMR(k).value=v??"";
 gastoElAMR("Titulo").textContent=pagar?"Registrar pago del gasto":"Editar gasto";
 gastoElAMR("FormAviso").textContent="Revisa los datos y pulsa Guardar gasto.";actualizarPagoGastoAMR();gastoElAMR("Form")?.scrollIntoView?.({behavior:"smooth",block:"start"});
}
function leerGastoAMR(){
 const raw={};for(const [k,n] of [["Fecha","fecha"],["Categoria","categoria"],["Concepto","concepto"],["Proveedor","proveedor"],["Referencia","referencia"],["Importe","importe"],["Estado","estado"],["FechaPago","fecha_pago"],["Metodo","metodo_pago"]])raw[n]=gastoElAMR(k)?.value;
 return validarGastoAMR(raw);
}
function mismoGastoAMR(a,b){return !!a&&Object.keys(b).every(k=>String(a[k]??"")===String(b[k]??""))}
async function guardarGastoAMR(){
 if(!puedeEscribirGastosAMR()||escribiendoGastoAMR||clinicaFormGastosAMR!==String(clinicaActiva.id))return;
 const estado=gastoElAMR("FormAviso");let data;
 try{data=leerGastoAMR()}catch(e){if(estado)estado.textContent=e.message;return}
 const epoch=accessEpoch,cid=clinicaId(),edit=editGastoAMR;
 if(edit&&String(edit.clinica_id)!==String(cid)){if(estado)estado.textContent="La clínica ha cambiado. Abre de nuevo el gasto.";return}
 // Stable UUID survives an ambiguous network response, preventing a second insert on retry.
 if(!edit&&!draftGastoAMR){try{draftGastoAMR=crypto.randomUUID()}catch{if(estado)estado.textContent="Abre la aplicación desde una conexión HTTPS actualizada.";return}}
 const id=edit?.id||draftGastoAMR;
 const vigente=()=>epoch===accessEpoch&&String(clinicaActiva?.id)===String(cid)&&puedeEscribirGastosAMR();
 escribiendoGastoAMR=true;limpiarBalancePeriodoAMR();bloqueoFormularioGastoAMR(true);renderGastosAMR();if(estado)estado.textContent="Guardando en la nube...";
 let guardado=false;
 try{
  let result;
  if(edit)result=await sb.from("gastos_clinica").update(data).eq("id",id).eq("clinica_id",cid).eq("revision",edit.revision).eq("anulado",false).select(colsGastoAMR).single();
  else result=await sb.from("gastos_clinica").insert({...data,id,clinica_id:cid}).select(colsGastoAMR).single();
  if(!vigente())return;
  if(!edit&&result.error?.code==="23505"){
   const existente=await sb.from("gastos_clinica").select(colsGastoAMR).eq("id",id).eq("clinica_id",cid).single();
   if(!vigente())return;
   if(!existente.error&&!existente.data?.anulado&&mismoGastoAMR(existente.data,data))result=existente;
  }
  if(result.error||String(result.data?.id)!==String(id)||String(result.data?.clinica_id)!==String(cid)||!mismoGastoAMR(result.data,data))throw Error(edit?"El gasto no se ha confirmado o cambió desde otro dispositivo. Actualiza el listado y abre el registro antes de volver a guardar.":"No se ha podido confirmar el gasto. Revisa el listado y, si no aparece, reintenta desde este mismo formulario.");
  guardado=true;formularioGastoNuevoAMR();
  const actual=gastoElAMR("Mes").value,fechaMes=data.fecha.slice(0,7),pagoMes=data.fecha_pago?.slice(0,7);
  if(actual!==fechaMes&&actual!==pagoMes)gastoElAMR("Mes").value=pagoMes||fechaMes;
  limpiarGastosAMR();if(estado)estado.textContent="Gasto guardado correctamente.";
 }catch(e){if(vigente()&&estado)estado.textContent=e.message||"No se pudo confirmar. Conserva este formulario y revisa el listado antes de reintentar."}
 finally{if(vigente()){escribiendoGastoAMR=false;bloqueoFormularioGastoAMR(false);renderGastosAMR();if(guardado)await cargarGastosAMR()}}
}
async function anularGastoAMR(g){
 if(!puedeEscribirGastosAMR()||escribiendoGastoAMR||cargandoGastosAMR||!datosGastosAMR?.filas.includes(g)||g.anulado)return;
 if(!confirm("¿Anular el gasto «"+g.concepto+"» de "+eurosResumenAMR(Number(g.importe_centimos))+"? Dejará de sumar en los balances, pero conservarás el registro."))return;
 const epoch=accessEpoch,cid=clinicaId(),vigente=()=>epoch===accessEpoch&&String(clinicaActiva?.id)===String(cid)&&puedeEscribirGastosAMR();
 escribiendoGastoAMR=true;limpiarBalancePeriodoAMR();bloqueoFormularioGastoAMR(true);renderGastosAMR();let ok=false;
 const estado=gastoElAMR("FormAviso");
 try{
  const r=await sb.from("gastos_clinica").update({anulado:true}).eq("id",g.id).eq("clinica_id",cid).eq("revision",g.revision).eq("anulado",false).select(colsGastoAMR).single();
  if(!vigente())return;
  if(r.error||String(r.data?.id)!==String(g.id)||String(r.data?.clinica_id)!==String(cid)||r.data.anulado!==true)throw Error("No se pudo confirmar la anulación. Actualiza los gastos y revisa su estado.");
  ok=true;if(editGastoAMR?.id===g.id)formularioGastoNuevoAMR();limpiarGastosAMR();if(estado)estado.textContent="Gasto anulado; se conserva en el historial.";
 }catch(e){if(vigente())alert(e.message)}
 finally{if(vigente()){escribiendoGastoAMR=false;bloqueoFormularioGastoAMR(false);renderGastosAMR();if(ok)await cargarGastosAMR()}}
}
function descargarBalanceGastosAMR(){
 if(!puedeGastosAMR()||!datosGastosAMR||cargandoGastosAMR||escribiendoGastoAMR)return;
 try{
  const r=datosGastosAMR,pdf=pdfResumenMensualAMR(r.resumen,null,r),url=URL.createObjectURL(new Blob([pdf],{type:"application/pdf"}));
  const link=document.createElement("a");link.href=url;link.download="AMR-balance-gastos-"+r.mes+".pdf";document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  gastoElAMR("Aviso").textContent="PDF generado. Revisa las descargas.";
 }catch(e){gastoElAMR("Aviso").textContent="No se pudo generar el PDF."}
}

/* Exportación agregada para gestoría (CSV UTF-8, separador ; y coma decimal).
   Se usa el mismo balance consultado que el PDF, sin campos libres ni datos de pacientes. */
function balanceCsvAMR(r){
 const l=r.periodo||limitesMesAMR(r.mes),rows=[[r.periodo?"PERIODO":"MES","BLOQUE","FECHA","CONCEPTO","CANTIDAD","IMPORTE EUR"]];
 const importe=n=>{
  if(!Number.isSafeInteger(n))throw Error("Importe inválido en el balance.");
  const a=Math.abs(n);
  return (n<0?"-":"")+Math.floor(a/100)+","+String(a%100).padStart(2,"0");
 };
 const add=(bloque,fecha,concepto,n=null,centimos=null)=>{
  if(n!==null&&(!Number.isSafeInteger(n)||n<0))throw Error("Cantidad inválida en el balance.");
  rows.push([r.periodo?l.clave:l.mes,bloque,fecha,concepto,n===null?"":String(n),centimos===null?"":importe(centimos)]);
 };
 const rr=r.resumen,t=r.total;
 add("RESUMEN","","Cobros registrados por fecha de pago",null,rr.totalCobrado);
 add("RESUMEN","","Gastos pagados por fecha de pago",null,t.pagado);
 add("RESUMEN","","Balance de tesorería registrado",null,r.balance);
 add("RESUMEN","","Gastos registrados por fecha del gasto",null,t.registrado);
 add("RESUMEN","",r.periodo?"Gastos del periodo pendientes":"Gastos del mes pendientes",null,t.pendiente);
 if(r.periodo){
   for(const m of r.meses){
    add("EVOLUCIÓN MENSUAL",m.mes,"Cobros registrados",null,m.cobros);add("EVOLUCIÓN MENSUAL",m.mes,"Gastos pagados",null,m.gastos);add("EVOLUCIÓN MENSUAL",m.mes,"Balance",null,m.balance);add("EVOLUCIÓN MENSUAL",m.mes,"Sesiones pendientes de cobro",m.pendientes,m.pendienteCobro);add("EVOLUCIÓN MENSUAL",m.mes,"Gastos pendientes de pago",null,m.pendienteGasto);add("EVOLUCIÓN MENSUAL",m.mes,"Sesiones realizadas",m.realizadas);
   }
   add("NOTAS",l.inicio,"Inicio del periodo (inclusive)");add("NOTAS",l.fin,"Fin de consulta (exclusivo)");
   add("NOTAS","","Pendientes: estado actual de las citas y gastos del periodo, no saldo histórico ni deuda total. Sesiones Fraternidad pendientes por valor bruto.");
 }
 for(const [k,n] of [["confirmadas","Confirmadas sin realizar"],["pendientesConfirmar","Pendientes de confirmación"],["realizadas","Realizadas"],["pagadas","Realizadas pagadas"],["pendientes","Realizadas pendientes de pago"],["sinVerificar","Realizadas sin estado de pago verificado"],["canceladas","Canceladas"],["otros","Otros estados"]])add("ACTIVIDAD POR FECHA DE CITA","",n,rr.grupos[k].n,rr.grupos[k].centimos);
 for(const [k,n] of metodosResumenAMR)add("COBROS POR MÉTODO","",n,rr.metodos[k].n,rr.metodos[k].centimos);
 const fm=rr.facturasMutua;
 add("FRATERNIDAD","","Facturas cobradas: importe bruto",fm.n,fm.bruto);
 add("FRATERNIDAD","","Retención IRPF de facturas cobradas",null,fm.irpf);
 add("FRATERNIDAD","","Importe líquido (ya incluido en cobros)",null,fm.liquido);
 add("SOFTPAY","","Comisión estimada (no restada del balance)",null,rr.tarjeta.comision);
 for(const [k,n] of categoriasGastoAMR){
  const g=r.grupos[k];
  add("GASTOS REGISTRADOS POR CATEGORÍA","",n,g.n,g.registrado);
  add("GASTOS PAGADOS POR CATEGORÍA","",n,null,g.pagado);
  add("GASTOS PENDIENTES POR CATEGORÍA","",n,null,g.pendiente);
 }
 for(const [fecha,metodos] of r.periodo?[]:rr.dias){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha)||fecha<l.inicio||fecha>=l.fin)throw Error("Fecha inválida en el balance.");
  for(const [k,n] of metodosResumenAMR)if(metodos[k]!==0)add("COBROS DIARIOS",fecha,n,null,metodos[k]);
 }
 add("REVISIÓN","","Gastos anulados",t.anulados);
 add("REVISIÓN","","Gastos con incidencias",t.incidencias);
 for(const [k,n] of [["sinPrecio","Sesiones sin precio"],["sinFechaPago","Sesiones sin fecha de pago"],["sinImporteCobro","Cobros sin importe"],["sinImporteMutua","Facturas mutua con importes incoherentes"]])add("REVISIÓN","",n,rr.incidencias[k]);
 add("NOTAS","","Los bloques son desgloses del mismo resumen: no sumar todos entre sí.");
 add("NOTAS","","El balance refleja tesorería registrada, no beneficio fiscal.");
 add("NOTAS","","Los gastos y cobros pagados se asignan por fecha de pago; los gastos pendientes por fecha del gasto.");
 add("NOTAS","","No incluye movimientos no registrados; revisar incidencias antes de utilizarlo.");
 return "\uFEFF"+rows.map(row=>row.map((v,i)=>i>=4?v:'"'+String(v).replace(/"/g,'""')+'"').join(";")).join("\r\n")+"\r\n";
}
function descargarBalanceCsvAMR(){
 if(!puedeGastosAMR()||!datosGastosAMR||cargandoGastosAMR||escribiendoGastoAMR||datosGastosAMR.mes!==gastoElAMR("Mes")?.value)return;
 const aviso=gastoElAMR("Aviso");
 try{
  const r=datosGastosAMR,csv=balanceCsvAMR(r),url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  const link=document.createElement("a");link.href=url;link.download="AMR-balance-"+r.mes+".csv";document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  if(aviso)aviso.textContent="CSV del mes completo generado. Revisa las descargas.";
 }catch(e){if(aviso)aviso.textContent="No se pudo generar el CSV. Comprueba los importes y actualiza el mes."}
}

/* ===== Balance de tesorería trimestral y anual (solo lectura agregada) ===== */
let balancePeriodoAMR=null,revBalancePeriodoAMR=0,cargandoBalancePeriodoAMR=false;
const camposBalancePeriodoAMR="id,fecha,categoria,importe_centimos,fecha_pago,anulado";
function limitesBalancePeriodoAMR(tipo,anio,trimestre,hoy=hoyCierreAMR()){
 const max=Number(hoy.slice(0,4)),y=Number(anio),q=Number(trimestre);
 if(!/^[0-9]{4}$/.test(String(anio))||!Number.isInteger(y)||y<1900||y>max||y>9998)throw Error("Selecciona un año válido, no posterior al actual.");
 if(!["trimestre","anual"].includes(tipo)||tipo==="trimestre"&&(!Number.isInteger(q)||q<1||q>4))throw Error("Selecciona un periodo válido.");
 const primero=tipo==="anual"?1:(q-1)*3+1,cantidad=tipo==="anual"?12:3;
 const inicio=y+"-"+String(primero).padStart(2,"0")+"-01";
 if(inicio>hoy)throw Error("Selecciona un trimestre que ya haya comenzado.");
 const ultimoMes=y+"-"+String(primero+cantidad-1).padStart(2,"0");
 const finNominal=limitesMesAMR(ultimoMes).fin;
 const d=new Date(hoy+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+1);
 const manana=d.toISOString().slice(0,10),fin=finNominal<manana?finNominal:manana;
 const meses=Array.from({length:cantidad},(_,i)=>y+"-"+String(primero+i).padStart(2,"0")).filter(m=>m+"-01"<fin);
 return {tipo,anio:y,trimestre:tipo==="trimestre"?q:null,clave:tipo==="anual"?String(y):y+"-T"+q,inicio,fin,finNominal,meses,parcial:fin<finNominal,titulo:tipo==="anual"?"Año "+y:q+"º trimestre de "+y,corte:fin<finNominal?hoy:null};
}
function calcularBalancePeriodoAMR(l,filas,clinica,generado=new Date()){
 const {sesiones,cobros,mutua,emitidos,pagados}=filas;
 const resumen=resumenContableAMR(l.meses[0],sesiones,cobros,mutua,clinica,generado,95,l);
 const agregado=prepararBalanceGastosAMR(l.meses[0],emitidos,pagados,resumen,l);
 const meses=l.meses.map(m=>{
  const lm=limitesMesAMR(m);if(lm.fin>l.fin)lm.fin=l.fin;
  const rr=resumenContableAMR(m,sesiones,cobros,mutua,clinica,generado,95,lm);
  const b=prepararBalanceGastosAMR(m,emitidos,pagados,rr,lm);
  return {mes:m,titulo:rr.titulo,cobros:rr.totalCobrado,gastos:b.total.pagado,balance:b.balance,pendienteCobro:rr.grupos.pendientes.centimos,pendienteGasto:b.total.pendiente,realizadas:rr.grupos.realizadas.n,pagadas:rr.grupos.pagadas.n,pendientes:rr.grupos.pendientes.n,comision:rr.tarjeta.comision};
 });
 // Keep annual estimates aligned with the sum of monthly card fee estimates (never deducted).
 resumen.tarjeta.comision=meses.reduce((n,m)=>n+m.comision,0);
 resumen.tarjeta.neto=resumen.tarjeta.bruto-resumen.tarjeta.comision;
 resumen.tarjeta.totalTrasComision=resumen.totalCobrado-resumen.tarjeta.comision;
 // Retain only aggregates. Detailed expenses, appointment IDs and invoice IDs are not held in the UI cache.
 const {filas:detalle,...b}=agregado;
 return {...b,periodo:l,meses};
}
async function consultarBalancePeriodoAMR(l,epoch,cid){
 const cols="id,fecha,estado,precio,estado_pago,metodo_pago,fecha_pago,tratamiento_mutua_id";
 const rango=k=>[["gte",k,l.inicio],["lt",k,l.fin]];
 const [sesiones,cobros,mutua,emitidos,pagados]=await Promise.all([
  filasResumenAMR("citas",cols,rango("fecha"),epoch,cid),
  filasResumenAMR("citas",cols,[["eq","estado_pago","pagado"],["eq","estado","Realizada"],["is","tratamiento_mutua_id",null],...rango("fecha_pago")],epoch,cid),
  filasResumenAMR("facturas","id,tratamiento_mutua_id,estado_cobro,fecha_cobro,total,retencion_irpf,total_liquido",[["eq","estado_cobro","pagada"],...rango("fecha_cobro")],epoch,cid),
  filasResumenAMR("gastos_clinica",camposBalancePeriodoAMR,rango("fecha"),epoch,cid),
  filasResumenAMR("gastos_clinica",camposBalancePeriodoAMR,[["eq","anulado",false],...rango("fecha_pago")],epoch,cid)
 ]);
 if(epoch!==accessEpoch||!puedeGastosAMR()||clinicaId()!==cid)throw Error("La sesión de clínica ha cambiado.");
 return calcularBalancePeriodoAMR(l,{sesiones,cobros,mutua,emitidos,pagados},clinicaActiva?.nombre);
}
function periodoElAMR(k){return document.getElementById("amrBalance"+k)}
function limpiarBalancePeriodoAMR(){
 revBalancePeriodoAMR++;balancePeriodoAMR=null;cargandoBalancePeriodoAMR=false;
 periodoElAMR("Vista")?.replaceChildren();
 const estado=periodoElAMR("Aviso");if(estado)estado.textContent="Selecciona el periodo y pulsa Consultar balance.";
 for(const k of ["PDF","CSV"])if(periodoElAMR(k))periodoElAMR(k).disabled=true;
 const b=periodoElAMR("Consultar");if(b)b.disabled=escribiendoGastoAMR;
}
function periodoSeleccionAMR(){return limitesBalancePeriodoAMR(periodoElAMR("Tipo")?.value,periodoElAMR("Anio")?.value,periodoElAMR("Trimestre")?.value)}
function cambiarBalancePeriodoAMR(){
 const anual=periodoElAMR("Tipo")?.value==="anual";
 const caja=periodoElAMR("TrimestreBox"),trimestre=periodoElAMR("Trimestre");
 if(caja){caja.hidden=anual;caja.style.display=anual?"none":""}if(trimestre)trimestre.disabled=anual;
 limpiarBalancePeriodoAMR();
}
function iniciarBalancePeriodoAMR(){
 const hoy=hoyCierreAMR(),anio=periodoElAMR("Anio");
 if(!anio)return;
 anio.value=hoy.slice(0,4);anio.max=hoy.slice(0,4);periodoElAMR("Tipo").value="trimestre";periodoElAMR("Trimestre").value=String(Math.ceil(Number(hoy.slice(5,7))/3));
 for(const k of ["Tipo","Anio","Trimestre"])periodoElAMR(k).addEventListener("change",cambiarBalancePeriodoAMR);
 periodoElAMR("Consultar").onclick=cargarBalancePeriodoAMR;
 periodoElAMR("PDF").onclick=()=>descargarBalancePeriodoAMR("pdf");
 periodoElAMR("CSV").onclick=()=>descargarBalancePeriodoAMR("csv");
 cambiarBalancePeriodoAMR();
}
function vistaBalancePeriodoAMR(b){
 const r=b.resumen,t=b.total,g=r.grupos,f=r.facturasMutua,l=b.periodo,fmt=eurosResumenAMR;
 const kpis=[["Cobros registrados",r.totalCobrado],["Gastos pagados",t.pagado],["Balance de tesorería",b.balance],["Sesiones pendientes de cobro",g.pendientes.centimos],["Gastos pendientes de pago",t.pendiente]];
 const meses=b.meses.map(m=>[m.titulo,fmt(m.cobros),fmt(m.gastos),fmt(m.balance),fmt(m.pendienteCobro),fmt(m.pendienteGasto)]);
 meses.push(["TOTAL",fmt(r.totalCobrado),fmt(t.pagado),fmt(b.balance),fmt(g.pendientes.centimos),fmt(t.pendiente)]);
 const metodos=metodosResumenAMR.map(([k,n])=>[n,r.metodos[k].n,fmt(r.metodos[k].centimos)]);
 const categorias=categoriasGastoAMR.map(([k,n])=>[n,fmt(b.grupos[k].registrado),fmt(b.grupos[k].pagado),fmt(b.grupos[k].pendiente)]);
 categorias.push(["TOTAL",fmt(t.registrado),fmt(t.pagado),fmt(t.pendiente)]);
 const incidencias=t.incidencias+Object.values(r.incidencias).reduce((a,v)=>a+v,0);
 return '<h3>'+escapeFactura(l.titulo)+(l.parcial?' · hasta '+escapeFactura(fechaFactura(l.corte)):'')+'</h3><div class="amr-report-kpis">'+kpis.map(([n,v])=>'<div><small>'+n+'</small><b>'+fmt(v)+'</b></div>').join("")+'</div><h3>Evolución por meses</h3>'+tablaCierreAMR(["Mes","Cobros","Gastos pagados","Balance","Sesiones pendientes","Gastos pendientes"],meses)+'<h3>Actividad y cobros</h3>'+tablaCierreAMR(["Estado de sesión","Citas","Valor"],[["Confirmadas (programadas)",g.confirmadas.n,"—"],["Realizadas",g.realizadas.n,fmt(g.realizadas.centimos)],["Realizadas pagadas",g.pagadas.n,fmt(g.pagadas.centimos)],["Realizadas pendientes de pago",g.pendientes.n,fmt(g.pendientes.centimos)],["Realizadas sin verificar",g.sinVerificar.n,fmt(g.sinVerificar.centimos)]])+tablaCierreAMR(["Método de cobro","Registros","Importe"],metodos)+'<p>Fraternidad: '+f.n+' facturas cobradas · Bruto '+fmt(f.bruto)+' · IRPF '+fmt(f.irpf)+' · Líquido '+fmt(f.liquido)+'.</p><p>Comisión estimada Softpay (0,95 %): '+fmt(r.tarjeta.comision)+'; no se resta automáticamente.</p><h3>Gastos por categoría</h3>'+tablaCierreAMR(["Categoría","Registrados","Pagados","Pendientes"],categorias)+'<p class="amr-report-note">Cobros y gastos pagados: por fecha de pago. Fraternidad: por líquido de factura, sin duplicar sesiones. Pendientes: según la fecha de la cita o del gasto y su estado actual, no saldo histórico ni deuda total de la clínica. El valor pendiente de sesiones Fraternidad es bruto. Los anulados no suman. Balance de tesorería registrado; no es beneficio fiscal ni sustituye la contabilidad oficial.</p>'+(incidencias?'<p role="alert" class="amr-report-warning">Hay '+incidencias+' incidencias de datos. Revisa los informes mensuales antes de utilizar este balance.</p>':'');
}
async function cargarBalancePeriodoAMR(){
 if(!puedeGastosAMR()||escribiendoGastoAMR||cargandoBalancePeriodoAMR)return;
 limpiarBalancePeriodoAMR();
 const epoch=accessEpoch,cid=clinicaId(),rev=revBalancePeriodoAMR,estado=periodoElAMR("Aviso"),btn=periodoElAMR("Consultar");
 const vigente=()=>epoch===accessEpoch&&clinicaActiva?.id===cid&&rev===revBalancePeriodoAMR&&puedeGastosAMR();
 cargandoBalancePeriodoAMR=true;if(btn)btn.disabled=true;if(estado)estado.textContent="Consultando los registros del periodo…";
 try{
  const l=periodoSeleccionAMR(),b=await consultarBalancePeriodoAMR(l,epoch,cid);
  if(!vigente())return;
  const actual=periodoSeleccionAMR();if(actual.clave!==l.clave||actual.fin!==l.fin){limpiarBalancePeriodoAMR();return}
  const vista=periodoElAMR("Vista");if(vista)vista.innerHTML=vistaBalancePeriodoAMR(b);
  balancePeriodoAMR=b;
  for(const k of ["PDF","CSV"])if(periodoElAMR(k))periodoElAMR(k).disabled=false;
  if(estado)estado.textContent="Actualizado: "+b.resumen.generado+".";
 }catch(e){if(vigente()&&estado)estado.textContent="No se pudo consultar el balance: "+(e.message||"error de conexión")}
 finally{if(vigente()){cargandoBalancePeriodoAMR=false;if(btn)btn.disabled=false}}
}
function descargarBalancePeriodoAMR(tipo){
 if(!puedeGastosAMR()||escribiendoGastoAMR||cargandoBalancePeriodoAMR||!balancePeriodoAMR||!["pdf","csv"].includes(tipo))return;
 const aviso=periodoElAMR("Aviso");
 try{
  const b=balancePeriodoAMR,l=periodoSeleccionAMR();
  if(l.clave!==b.periodo.clave||l.fin!==b.periodo.fin){limpiarBalancePeriodoAMR();return}
  const pdf=tipo==="pdf",data=pdf?pdfResumenMensualAMR(b.resumen,null,b):balanceCsvAMR(b);
  const url=URL.createObjectURL(new Blob([data],{type:pdf?"application/pdf":"text/csv;charset=utf-8"}));
  const link=document.createElement("a");link.href=url;link.download="AMR-balance-"+l.clave+"."+tipo;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  if(aviso)aviso.textContent=(pdf?"PDF":"CSV")+" del periodo generado. Revisa las descargas.";
 }catch(e){if(aviso)aviso.textContent="No se pudo exportar. Actualiza el balance y revisa los importes."}
}

/* ===== Anamnesis clínica y pruebas complementarias privadas ===== */
const colsAnamnesisAMR="clinica_id,paciente_id,fecha_nacimiento,antecedentes,actividad_deportiva,pruebas_complementarias,revision";
const bucketPruebasAMR="amr-pruebas-paciente",maxPruebaAMR=6*1024*1024;
const tiposPruebaAMR={rm:"Resonancia magnética",radiografia:"Radiografía",ecografia:"Ecografía",informe:"Informe clínico",otra:"Otra prueba"};
const formatosPruebaAMR={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","application/pdf":"pdf"};
const patronPruebaAMR=/^(rm|radiografia|ecografia|informe|otra)-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(jpg|png|webp|pdf)$/;
let fichaAnamnesisAMR=null,previewPruebaAMR=null;
function anamElAMR(k){return document.getElementById("amrAnam"+k)}
function puedeAnamnesisAMR(){return !!clinicaActiva?.id&&["admin","fisio","supervisor"].includes(rolActual())&&puedeVerSeccion("pacientes")}
function puedeEditarAnamnesisAMR(){return puedeAnamnesisAMR()&&["admin","fisio"].includes(rolActual())}
function pacienteAnamnesisValidoAMR(id){return Number.isSafeInteger(Number(id))&&Number(id)>0&&!!paciente(id).id}
function vigenteAnamnesisAMR(s){return !!s&&s===fichaAnamnesisAMR&&s.epoch===accessEpoch&&clinicaActiva?.id===s.cid&&puedeAnamnesisAMR()&&String(pacienteId.value)===String(s.pid)&&pacienteAnamnesisValidoAMR(s.pid)}
function revocarPruebaAMR(){
 const img=anamElAMR("Imagen");if(img){img.removeAttribute?.("src");img.hidden=true;img.style.display="none"}
 if(previewPruebaAMR){URL.revokeObjectURL(previewPruebaAMR);previewPruebaAMR=null}
}
function estadoAnamnesisAMR(k,texto){const el=anamElAMR(k);if(el)el.textContent=texto}
function limpiarAnamnesisAMR(eliminar=false){
 fichaAnamnesisAMR=null;revocarPruebaAMR();
 for(const k of ["Nacimiento","Antecedentes","Deporte","Pruebas","Archivo"])if(anamElAMR(k))anamElAMR(k).value="";
 estadoAnamnesisAMR("Edad","");estadoAnamnesisAMR("Aviso","Guarda primero el paciente y abre su ficha.");estadoAnamnesisAMR("ArchivoAviso","");
 anamElAMR("Lista")?.replaceChildren?.();
 const panel=anamElAMR("Panel");if(panel){panel.open=false;panel.hidden=true;if(eliminar)panel.remove?.()}
}
function initAnamnesisAMR(){
 if(!puedeAnamnesisAMR()){if(anamElAMR("Panel"))limpiarAnamnesisAMR(true);return}
 const field=document.getElementById("pacienteId"),card=field?.closest?.(".card")||field?.parentElement;
 if(!card?.append||anamElAMR("Panel"))return;
 const panel=document.createElement("details");panel.id="amrAnamPanel";panel.className="amr-centro-mutua";panel.hidden=true;panel.style.cssText="margin:16px 0;padding:16px;border:1px solid #8da99e;border-radius:14px;min-width:0";
 panel.innerHTML='<summary style="cursor:pointer;font-weight:700">Anamnesis y pruebas complementarias</summary><p class="amr-report-note">Datos clínicos de esta ficha. Se guardan de forma independiente de los datos administrativos.</p><div class="amr-centro-filtros"><label>Fecha de nacimiento<input type="date" id="amrAnamNacimiento" min="1900-01-01"></label><p id="amrAnamEdad" role="status" aria-live="polite"></p></div><label>Enfermedades y patologías previas<textarea id="amrAnamAntecedentes" rows="4" maxlength="10000" placeholder="Antecedentes relevantes, intervenciones, lesiones previas…"></textarea></label><label>Actividad deportiva<textarea id="amrAnamDeporte" rows="3" maxlength="5000" placeholder="Deporte, frecuencia, intensidad o limitaciones referidas…"></textarea></label><label>Pruebas complementarias e informes<textarea id="amrAnamPruebas" rows="5" maxlength="12000" placeholder="Fecha, tipo de prueba y resultado del informe (RM, ecografía, radiografía…)"></textarea></label><div class="amr-pendientes-actions"><button class="btn" type="button" id="amrAnamGuardar">Guardar anamnesis</button><button class="btn light" type="button" id="amrAnamActualizar">Actualizar ficha</button></div><p role="status" aria-live="polite" id="amrAnamAviso"></p><h3>Fotografías e informes adjuntos</h3><div id="amrAnamSubida"><label>Tipo de prueba<select id="amrAnamTipo"><option value="rm">Resonancia magnética</option><option value="radiografia">Radiografía</option><option value="ecografia">Ecografía</option><option value="informe">Informe clínico</option><option value="otra">Otra prueba</option></select></label><label>Seleccionar foto o PDF<input type="file" id="amrAnamArchivo" accept="image/jpeg,image/png,image/webp,application/pdf"></label><p class="amr-report-note">JPG, PNG, WebP o PDF · máximo 6 MB por archivo. Comprueba que corresponde a este paciente antes de adjuntarlo.</p><button class="btn" type="button" id="amrAnamSubir">Adjuntar archivo</button></div><p role="status" aria-live="polite" id="amrAnamArchivoAviso"></p><div id="amrAnamLista" class="amr-pendientes-list"></div><img id="amrAnamImagen" alt="Vista de la prueba complementaria" hidden style="max-width:100%;height:auto;max-height:70vh;object-fit:contain;display:none;margin:12px auto" loading="lazy">';
 card.append(panel);
 anamElAMR("Guardar").onclick=guardarAnamnesisAMR;
 anamElAMR("Actualizar").onclick=()=>{const s=fichaAnamnesisAMR;if(vigenteAnamnesisAMR(s)&&puedeCambiarAnamnesisAMR())abrirAnamnesisAMR(s.pid)};
 anamElAMR("Nacimiento").addEventListener("input",actualizarEdadAnamnesisAMR);
 anamElAMR("Subir").onclick=subirPruebaAMR;
}
function edadAnamnesisAMR(iso,hoy=hoyCierreAMR()){
 if(!iso)return null;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(iso)||iso<"1900-01-01"||iso>hoy)throw Error("La fecha de nacimiento debe ser válida y no futura.");
 const d=new Date(iso+"T12:00:00Z");
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==iso)throw Error("Indica una fecha de nacimiento válida.");
 return Number(hoy.slice(0,4))-Number(iso.slice(0,4))-(hoy.slice(5)<iso.slice(5)?1:0);
}
function actualizarEdadAnamnesisAMR(){
 const el=anamElAMR("Nacimiento");if(!el)return;
 try{const edad=edadAnamnesisAMR(el.value);estadoAnamnesisAMR("Edad",edad===null?"":"Edad: "+edad+" años")}catch(e){estadoAnamnesisAMR("Edad",e.message)}
}
const camposAnamnesisAMR={Nacimiento:"fecha_nacimiento",Antecedentes:"antecedentes",Deporte:"actividad_deportiva",Pruebas:"pruebas_complementarias"};
function valoresAnamnesisAMR(){
 const d=Object.fromEntries(Object.entries(camposAnamnesisAMR).map(([k,col])=>[col,anamElAMR(k)?.value||""]));
 d.fecha_nacimiento=d.fecha_nacimiento||null;return d;
}
function validarAnamnesisAMR(d){
 edadAnamnesisAMR(d.fecha_nacimiento);
 if(d.antecedentes.length>10000||d.actividad_deportiva.length>5000||d.pruebas_complementarias.length>12000)throw Error("Uno de los campos supera su longitud máxima.");
 return d;
}
function igualesAnamnesisAMR(a,b){return !!a&&!!b&&Object.values(camposAnamnesisAMR).every(k=>(a[k]??"")===(b[k]??""))}
function puedeCambiarAnamnesisAMR(){
 const s=fichaAnamnesisAMR;if(!vigenteAnamnesisAMR(s))return true;
 if(s.guardando||s.subiendo){alert("Espera a que termine el guardado o la subida de archivo.");return false}
 if(s.cargada&&!igualesAnamnesisAMR(s.base,valoresAnamnesisAMR())||anamElAMR("Archivo")?.files?.length)
  return confirm("Hay cambios de anamnesis o un archivo sin adjuntar. ¿Descartarlos y cambiar de ficha?");
 return true;
}
function controlesAnamnesisAMR(s){
 if(!vigenteAnamnesisAMR(s))return;
 const editar=puedeEditarAnamnesisAMR(),bloqueado=s.guardando||s.subiendo;
 for(const k of Object.keys(camposAnamnesisAMR))if(anamElAMR(k))anamElAMR(k).disabled=!editar||!s.cargada||bloqueado;
 const guardar=anamElAMR("Guardar");if(guardar){guardar.hidden=!editar;guardar.disabled=!editar||!s.cargada||bloqueado}
 const actualizar=anamElAMR("Actualizar");if(actualizar)actualizar.disabled=bloqueado;
 const subir=anamElAMR("Subida");if(subir){subir.hidden=!editar;subir.style.display=editar?"":"none"}
 for(const k of ["Tipo","Archivo","Subir"])if(anamElAMR(k))anamElAMR(k).disabled=!editar||bloqueado||!s.archivosCargados;
}
async function abrirAnamnesisAMR(id){
 limpiarAnamnesisAMR();
 if(!puedeAnamnesisAMR()||!pacienteAnamnesisValidoAMR(id))return;
 initAnamnesisAMR();const panel=anamElAMR("Panel");if(!panel)return;
 const s={cid:clinicaId(),pid:Number(id),epoch:accessEpoch,cargada:false,revision:null,base:null,guardando:false,subiendo:false,archivosCargados:false,archivos:[],borradorArchivo:null,revArchivo:0};
 fichaAnamnesisAMR=s;panel.hidden=false;panel.open=true;
 const fecha=anamElAMR("Nacimiento");if(fecha)fecha.max=hoyCierreAMR();
 controlesAnamnesisAMR(s);estadoAnamnesisAMR("Aviso","Consultando anamnesis…");
 const load=async()=>{
  try{
   const r=await sb.from("anamnesis_paciente").select(colsAnamnesisAMR).eq("clinica_id",s.cid).eq("paciente_id",s.pid).maybeSingle();
   if(!vigenteAnamnesisAMR(s))return;if(r.error)throw r.error;
   const fila=r.data;
   if(fila&&(String(fila.clinica_id)!==String(s.cid)||String(fila.paciente_id)!==String(s.pid)||!Number.isSafeInteger(Number(fila.revision))||Number(fila.revision)<1))throw Error("Ficha no confirmada.");
   s.base=Object.fromEntries(Object.values(camposAnamnesisAMR).map(k=>[k,fila?.[k]??(k==="fecha_nacimiento"?null:"")]));
   s.revision=fila?Number(fila.revision):null;s.cargada=true;
   for(const [k,col] of Object.entries(camposAnamnesisAMR))anamElAMR(k).value=s.base[col]||"";
   actualizarEdadAnamnesisAMR();estadoAnamnesisAMR("Aviso",fila?"Anamnesis guardada.":"Sin anamnesis registrada.");
  }catch(e){if(vigenteAnamnesisAMR(s))estadoAnamnesisAMR("Aviso","No se pudo consultar la anamnesis. Pulsa Actualizar ficha antes de editar.")}
  finally{controlesAnamnesisAMR(s)}
 };
 await Promise.all([load(),cargarPruebasAMR(s)]);
}
async function guardarAnamnesisAMR(){
 const s=fichaAnamnesisAMR;if(!vigenteAnamnesisAMR(s)||!puedeEditarAnamnesisAMR()||!s.cargada||s.guardando||s.subiendo)return;
 let data;try{data=validarAnamnesisAMR(valoresAnamnesisAMR())}catch(e){estadoAnamnesisAMR("Aviso",e.message);return}
 s.guardando=true;controlesAnamnesisAMR(s);estadoAnamnesisAMR("Aviso","Guardando anamnesis…");
 try{
  const q=s.revision===null?sb.from("anamnesis_paciente").insert({...data,clinica_id:s.cid,paciente_id:s.pid}):sb.from("anamnesis_paciente").update(data).eq("clinica_id",s.cid).eq("paciente_id",s.pid).eq("revision",s.revision);
  const r=await q.select(colsAnamnesisAMR).single();
  if(!vigenteAnamnesisAMR(s))return;
  if(r.error||!r.data||String(r.data.clinica_id)!==String(s.cid)||String(r.data.paciente_id)!==String(s.pid)||!igualesAnamnesisAMR(r.data,data)||Number(r.data.revision)!==(s.revision===null?1:s.revision+1))throw Error("No se confirmó la anamnesis. Conserva el borrador y revisa la ficha antes de reintentar; puede haber cambiado desde otro dispositivo.");
  s.base=data;s.revision=Number(r.data.revision);
  estadoAnamnesisAMR("Aviso","Anamnesis guardada correctamente.");
 }catch(e){if(vigenteAnamnesisAMR(s))estadoAnamnesisAMR("Aviso","No se pudo confirmar el guardado. Conserva el borrador y revisa la ficha antes de reintentar.")}
 finally{if(vigenteAnamnesisAMR(s)){s.guardando=false;controlesAnamnesisAMR(s)}}
}
function carpetaPruebaAMR(s){return String(s.cid)+"/"+String(s.pid)}
function nombrePruebaAMR(nombre){const m=String(nombre).match(patronPruebaAMR);return m?{tipo:m[1],ext:m[2],mime:Object.keys(formatosPruebaAMR).find(k=>formatosPruebaAMR[k]===m[2])}:null}
async function cargarPruebasAMR(s,informar=true){
 if(!vigenteAnamnesisAMR(s))return false;
 const rev=++s.revArchivo;s.archivosCargados=false;controlesAnamnesisAMR(s);
 if(informar)estadoAnamnesisAMR("ArchivoAviso","Consultando archivos privados…");
 try{
  const archivos=[];let offset=0;
  for(;;){
   const r=await sb.storage.from(bucketPruebasAMR).list(carpetaPruebaAMR(s),{limit:100,offset,sortBy:{column:"name",order:"asc"}});
   if(!vigenteAnamnesisAMR(s)||rev!==s.revArchivo)return false;if(r.error)throw r.error;
   const lote=r.data||[];
   archivos.push(...lote.filter(x=>x.id&&nombrePruebaAMR(x.name)));
   if(lote.length<100)break;offset+=lote.length;
  }
  s.archivos=[...new Map(archivos.map(x=>[x.name,x])).values()].sort((a,b)=>String(b.created_at||"").localeCompare(String(a.created_at||""))||a.name.localeCompare(b.name));s.archivosCargados=true;
  renderPruebasAMR(s);
  if(informar)estadoAnamnesisAMR("ArchivoAviso",s.archivos.length?s.archivos.length+" archivo(s) adjunto(s).":"Sin archivos adjuntos.");
  return true;
 }catch(e){if(vigenteAnamnesisAMR(s)&&rev===s.revArchivo){s.archivos=[];renderPruebasAMR(s);estadoAnamnesisAMR("ArchivoAviso","No se pudieron consultar los archivos. Pulsa Actualizar ficha.")}return false}
 finally{if(vigenteAnamnesisAMR(s)&&rev===s.revArchivo)controlesAnamnesisAMR(s)}
}
function renderPruebasAMR(s){
 const lista=anamElAMR("Lista");if(!lista||!vigenteAnamnesisAMR(s))return;lista.replaceChildren();
 for(const a of s.archivos){
  const n=nombrePruebaAMR(a.name);if(!n)continue;
  const item=document.createElement("div");item.className="amr-pendientes-item";
  const info=document.createElement("div");info.className="amr-pendientes-info";
  const b=document.createElement("b");b.textContent=tiposPruebaAMR[n.tipo]+" · "+n.ext.toUpperCase();
  const fecha=document.createElement("small");fecha.textContent=(a.created_at?String(a.created_at).slice(0,10):"Fecha sin verificar")+" · "+a.name.slice(-11,-4);
  info.append(b,fecha);
  const acciones=document.createElement("div");acciones.className="amr-pendientes-actions";
  if(n.ext!=="pdf"){const ver=document.createElement("button");ver.type="button";ver.className="btn light";ver.textContent="Ver foto";ver.onclick=()=>abrirPruebaAMR(a.name,true);acciones.append(ver)}
  const bajar=document.createElement("button");bajar.type="button";bajar.className="btn light";bajar.textContent="Descargar";bajar.onclick=()=>abrirPruebaAMR(a.name,false);acciones.append(bajar);
  item.append(info,acciones);lista.append(item);
 }
}
async function comprobarArchivoPruebaAMR(file,mime=file?.type){
 if(!file||!formatosPruebaAMR[mime]||!Number.isFinite(file.size)||file.size<=0||file.size>maxPruebaAMR)throw Error("Selecciona JPG, PNG, WebP o PDF de hasta 6 MB.");
 const a=new Uint8Array(await file.slice(0,12).arrayBuffer()),ascii=(ini,n)=>String.fromCharCode(...a.slice(ini,ini+n));
 const ok=mime==="image/jpeg"?a[0]===255&&a[1]===216&&a[2]===255:mime==="image/png"?[137,80,78,71,13,10,26,10].every((v,i)=>a[i]===v):mime==="image/webp"?ascii(0,4)==="RIFF"&&ascii(8,4)==="WEBP":ascii(0,5)==="%PDF-";
 if(!ok)throw Error("El contenido no coincide con el formato indicado.");
 return formatosPruebaAMR[mime];
}
async function subirPruebaAMR(){
 const s=fichaAnamnesisAMR;if(!vigenteAnamnesisAMR(s)||!puedeEditarAnamnesisAMR()||!s.archivosCargados||s.guardando||s.subiendo)return;
 const field=anamElAMR("Archivo"),file=field?.files?.[0],tipo=anamElAMR("Tipo")?.value;
 if(!Object.hasOwn(tiposPruebaAMR,tipo)){estadoAnamnesisAMR("ArchivoAviso","Selecciona el tipo de prueba.");return}
 s.subiendo=true;controlesAnamnesisAMR(s);estadoAnamnesisAMR("ArchivoAviso","Comprobando archivo…");
 try{
  const ext=await comprobarArchivoPruebaAMR(file);if(!vigenteAnamnesisAMR(s))return;
  if(!s.borradorArchivo||s.borradorArchivo.file!==file||s.borradorArchivo.tipo!==tipo)s.borradorArchivo={file,tipo,name:tipo+"-"+crypto.randomUUID()+"."+ext};
  const name=s.borradorArchivo.name,path=carpetaPruebaAMR(s)+"/"+name;
  estadoAnamnesisAMR("ArchivoAviso","Subiendo archivo privado…");
  const r=await sb.storage.from(bucketPruebasAMR).upload(path,file,{contentType:file.type,cacheControl:"0",upsert:false});
  if(!vigenteAnamnesisAMR(s))return;
  if(r.error||r.data?.path!==path){
   // Ambiguous response: never overwrite. Verify the same randomly assigned object before allowing a retry.
   const ok=await cargarPruebasAMR(s,false);
   if(!vigenteAnamnesisAMR(s))return;
   if(!ok||!s.archivos.some(a=>a.name===name&&Number(a.metadata?.size)===file.size))throw Error("No se confirmó la subida. Comprueba el listado antes de reintentar con el mismo archivo.");
  }
  s.borradorArchivo=null;field.value="";
  const ok=await cargarPruebasAMR(s,false);
  if(vigenteAnamnesisAMR(s))estadoAnamnesisAMR("ArchivoAviso",ok?"Archivo adjuntado correctamente.":"Archivo adjuntado; actualiza la ficha para consultar el listado.");
 }catch(e){if(vigenteAnamnesisAMR(s))estadoAnamnesisAMR("ArchivoAviso",e.message||"No se pudo confirmar la subida.")}
 finally{if(vigenteAnamnesisAMR(s)){s.subiendo=false;controlesAnamnesisAMR(s)}}
}
async function abrirPruebaAMR(nombre,ver){
 const s=fichaAnamnesisAMR,n=nombrePruebaAMR(nombre);
 if(!vigenteAnamnesisAMR(s)||!s.archivosCargados||!n||!s.archivos.some(a=>a.name===nombre)||s.abriendo)return;
 s.abriendo=true;revocarPruebaAMR();estadoAnamnesisAMR("ArchivoAviso","Abriendo archivo privado…");
 try{
  const r=await sb.storage.from(bucketPruebasAMR).download(carpetaPruebaAMR(s)+"/"+nombre);
  if(!vigenteAnamnesisAMR(s))return;if(r.error||!r.data)throw Error("No se pudo abrir el archivo.");
  await comprobarArchivoPruebaAMR(r.data,n.mime);if(!vigenteAnamnesisAMR(s))return;
  const url=URL.createObjectURL(new Blob([r.data],{type:n.mime}));
  if(ver&&n.ext!=="pdf"&&anamElAMR("Imagen")){
   previewPruebaAMR=url;const img=anamElAMR("Imagen");img.src=url;img.hidden=false;img.style.display="block";
   estadoAnamnesisAMR("ArchivoAviso","Foto abierta en la ficha.");
  }else{
   const link=document.createElement("a");link.href=url;link.download="AMR-"+nombre;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
   estadoAnamnesisAMR("ArchivoAviso","Archivo descargado. Custodia la copia fuera de AMR.");
  }
 }catch(e){if(vigenteAnamnesisAMR(s))estadoAnamnesisAMR("ArchivoAviso","No se pudo abrir el archivo. Actualiza la ficha y vuelve a intentarlo.")}
 finally{if(vigenteAnamnesisAMR(s))s.abriendo=false}
}

/* ===== Historia y documentación legal dentro de la ficha del paciente ===== */
let fichaClinicaAMR=null;
const camposFichaClinicaAMR=[["motivo","Motivo de consulta","histMotivo"],["exploracion","Exploración","histExploracion"],["diagnostico","Diagnóstico fisioterápico","histDiagnostico"],["objetivos","Objetivos","histObjetivos"],["ejercicios","Ejercicios y pautas","histEjercicios"]];
const elFichaClinicaAMR=k=>document.getElementById("amrFicha"+k);
function vigenteFichaClinicaAMR(s){
 return !!s&&s===fichaClinicaAMR&&s.epoch===accessEpoch&&clinicaActiva?.id===s.cid&&puedeAnamnesisAMR()&&String(document.getElementById("pacienteId")?.value)===String(s.pid)&&pacienteAnamnesisValidoAMR(s.pid);
}
function nodoFichaClinicaAMR(tag,txt,cls){
 const e=document.createElement(tag);if(txt!=null)e.textContent=String(txt);if(cls)e.className=cls;return e;
}
function botonFichaClinicaAMR(txt,fn){
 const b=nodoFichaClinicaAMR("button",txt,"btn light");b.type="button";b.onclick=fn;return b;
}
function limpiarFichaClinicaAMR(eliminar=false){
 fichaClinicaAMR=null;
 for(const k of ["RetornoHistoria","RetornoLegal"])elFichaClinicaAMR(k)?.remove?.();
 for(const k of ["HistoriaContenido","LegalContenido"])elFichaClinicaAMR(k)?.replaceChildren?.();
 const panel=elFichaClinicaAMR("Clinica");
 if(panel){panel.hidden=true;for(const k of ["Historia","Legal"]){const d=elFichaClinicaAMR(k);if(d)d.open=false}if(eliminar)panel.remove?.()}
}
function initFichaClinicaAMR(){
 if(!puedeAnamnesisAMR()){if(elFichaClinicaAMR("Clinica"))limpiarFichaClinicaAMR(true);return}
 const field=document.getElementById("pacienteId"),card=field?.closest?.(".card")||field?.parentElement;
 if(!card?.append||elFichaClinicaAMR("Clinica"))return;
 const wrap=nodoFichaClinicaAMR("div");wrap.id="amrFichaClinica";wrap.hidden=true;
 wrap.style.cssText="margin:16px 0;min-width:0";
 const title=nodoFichaClinicaAMR("h3","Historia y documentación del paciente");wrap.append(title,botonFichaClinicaAMR("Actualizar historia y documentos",()=>{const s=fichaClinicaAMR;if(vigenteFichaClinicaAMR(s))abrirFichaClinicaAMR(s.pid)}));
 for(const [suffix,label] of [["Historia","Historial clínico"],["Legal","Documentos legales"]]){
  const panel=nodoFichaClinicaAMR("details");panel.id="amrFicha"+suffix;panel.style.cssText="margin:12px 0;padding:14px;border:1px solid #8da99e;border-radius:14px;min-width:0";
  const summary=nodoFichaClinicaAMR("summary",label);summary.id="amrFicha"+suffix+"Titulo";summary.style.cssText="cursor:pointer;font-weight:700";
  const content=nodoFichaClinicaAMR("div");content.id="amrFicha"+suffix+"Contenido";content.style.cssText="margin-top:12px;overflow-wrap:anywhere";
  panel.append(summary,content);wrap.append(panel);
 }
 card.append(wrap);
}
function fechaFichaClinicaAMR(v){
 if(!v)return "Sin fecha registrada";
 const s=String(v);if(/^\d{4}-\d{2}-\d{2}$/.test(s))return fechaFactura(s);
 const d=new Date(s);return Number.isFinite(d.getTime())?d.toLocaleString("es-ES",{timeZone:"Europe/Madrid"}):"Sin fecha válida";
}
async function filasFichaClinicaAMR(s,tabla,cols){
 const rows=[];let last=null;
 for(;;){
  if(!vigenteFichaClinicaAMR(s))throw Error("La ficha ha cambiado.");
  let q=sb.from(tabla).select(cols).eq("clinica_id",s.cid).eq("paciente_id",s.pid);
  if(last!==null)q=q.gt("id",last);
  const r=await q.order("id",{ascending:true}).limit(150);
  if(!vigenteFichaClinicaAMR(s))throw Error("La ficha ha cambiado.");
  if(r.error)throw r.error;
  const lote=r.data||[];if(!lote.length)return rows;
  if(lote.some(d=>String(d.paciente_id)!==String(s.pid)||String(d.clinica_id)!==String(s.cid)))throw Error("Respuesta de una ficha distinta.");
  const nuevo=lote.at(-1)?.id;if(nuevo==null||nuevo===last)throw Error("Lectura incompleta.");
  rows.push(...lote);last=nuevo;
 }
}
function mensajeFichaClinicaAMR(s,k,msg,recargar=false){
 if(!vigenteFichaClinicaAMR(s))return;
 const body=elFichaClinicaAMR(k+"Contenido");
 if(!body)return;body.replaceChildren(nodoFichaClinicaAMR("p",msg,"amr-report-note"));
 if(recargar)body.append(botonFichaClinicaAMR("Volver a consultar",()=>abrirFichaClinicaAMR(s.pid)));
}
async function abrirFichaClinicaAMR(id){
 if(!puedeAnamnesisAMR()||!pacienteAnamnesisValidoAMR(id)){limpiarFichaClinicaAMR();return}
 initFichaClinicaAMR();
 const panel=elFichaClinicaAMR("Clinica");if(!panel)return;
 const pid=Number(id),anterior=fichaClinicaAMR,mismo=vigenteFichaClinicaAMR(anterior)&&anterior.pid===pid;
 fichaClinicaAMR={pid,cid:clinicaId(),epoch:accessEpoch,historia:null,docs:null,revisionVista:0};
 const s=fichaClinicaAMR;
 if(!mismo)for(const k of ["RetornoHistoria","RetornoLegal"])elFichaClinicaAMR(k)?.remove?.();
 panel.hidden=false;
 for(const k of ["Historia","Legal"]){
  const titulo=elFichaClinicaAMR(k+"Titulo");if(titulo)titulo.textContent=k==="Historia"?"Historial clínico":"Documentos legales";
  const detail=elFichaClinicaAMR(k);if(detail&&!mismo)detail.open=false;
  mensajeFichaClinicaAMR(s,k,"Consultando registros del paciente…");
 }
 const cargarHistoria=async()=>{
  try{
   const r=await sb.from("historias_clinicas").select("*").eq("clinica_id",s.cid).eq("paciente_id",s.pid).maybeSingle();
   if(!vigenteFichaClinicaAMR(s))return;
   if(r.error)throw r.error;
   if(r.data&&(String(r.data.paciente_id)!==String(pid)||String(r.data.clinica_id)!==String(s.cid)))throw Error("Respuesta de otra ficha.");
   s.historia=r.data||null;s.historiaCargada=true;mostrarHistoriaFichaAMR(s);
  }catch{mensajeFichaClinicaAMR(s,"Historia","No se pudo consultar la historia clínica. No se ha modificado ningún dato.",true)}
 };
 const cargarLegal=async()=>{
  try{
   const [docs,firmas]=await Promise.all([
    filasFichaClinicaAMR(s,"consentimientos","id,clinica_id,paciente_id,tipo,fecha,created_at,aceptado,anulado_at,anulado_motivo"),
    filasFichaClinicaAMR(s,"firmas_sesiones","id,clinica_id,paciente_id,fecha,created_at,hora,confirmado,anulado_at,anulado_motivo")
   ]);
   if(!vigenteFichaClinicaAMR(s))return;
   s.docs=[...docs.map(d=>({...d,tabla:"consentimientos"})),...firmas.map(d=>({...d,tipo:"sesion",tabla:"firmas_sesiones"}))].sort((a,b)=>String(b.fecha||b.created_at||"").localeCompare(String(a.fecha||a.created_at||""))||Number(b.id)-Number(a.id));
   mostrarLegalFichaAMR(s);
  }catch{mensajeFichaClinicaAMR(s,"Legal","No se pudieron consultar los documentos. Vuelve a intentarlo.",true)}
 };
 await Promise.all([cargarHistoria(),cargarLegal()]);
}
function renovarFichaClinicaAMR(pid){
 const s=fichaClinicaAMR;
 if(vigenteFichaClinicaAMR(s)&&Number(pid)===s.pid)abrirFichaClinicaAMR(s.pid);
}
function mostrarHistoriaFichaAMR(s){
 if(!vigenteFichaClinicaAMR(s)||!s.historiaCargada)return;
 const body=elFichaClinicaAMR("HistoriaContenido");if(!body)return;
 body.replaceChildren();
 const h=s.historia,evos=Array.isArray(h?.evoluciones)?h.evoluciones:[];
 elFichaClinicaAMR("HistoriaTitulo").textContent="Historial clínico · "+evos.length+(evos.length===1?" evolución":" evoluciones");
 if(!h)body.append(nodoFichaClinicaAMR("p","No hay historia clínica registrada."));
 else{
  for(const [col,label] of camposFichaClinicaAMR){
   const item=nodoFichaClinicaAMR("div",null,"item");
   item.append(nodoFichaClinicaAMR("b",label));const p=nodoFichaClinicaAMR("p",h[col]||"Sin registrar");p.style.whiteSpace="pre-wrap";item.append(p);body.append(item);
  }
  body.append(nodoFichaClinicaAMR("h4","Evoluciones registradas"));
  if(!evos.length)body.append(nodoFichaClinicaAMR("p","Sin evoluciones."));
  for(const e of [...evos].sort((a,b)=>String(b?.fecha||"").localeCompare(String(a?.fecha||"")))){
   const item=nodoFichaClinicaAMR("div",null,"item"),p=nodoFichaClinicaAMR("p",e?.texto||"");p.style.whiteSpace="pre-wrap";
   item.append(nodoFichaClinicaAMR("b",fechaFichaClinicaAMR(e?.fecha)),p);body.append(item);
  }
 }
 if(puedeEditarAnamnesisAMR())body.append(botonFichaClinicaAMR("Editar historia / añadir evolución",()=>abrirHistoriaDesdeFichaAMR(s)));
}
function nombreDocumentoFichaAMR(tipo){return Object.prototype.hasOwnProperty.call(legalDocs,tipo)?legalDocs[tipo][0]:String(tipo||"Documento legal")}
function mostrarLegalFichaAMR(s){
 if(!vigenteFichaClinicaAMR(s)||!s.docs)return;
 const body=elFichaClinicaAMR("LegalContenido");if(!body)return;
 body.replaceChildren();
 const activos=s.docs.filter(d=>!d.anulado_at);elFichaClinicaAMR("LegalTitulo").textContent="Documentos legales · "+activos.length+(activos.length===1?" vigente":" vigentes");
 const descripcion=nodoFichaClinicaAMR("p","Consentimientos, protección de datos y firmas de sesiones archivadas.","amr-report-note");body.append(descripcion);
 if(puedeEditarAnamnesisAMR()){
  const actions=nodoFichaClinicaAMR("div",null,"row");
  for(const [tipo,label] of [["rgpd","Firmar protección de datos"],["fisio","Firmar consentimiento"],["sesion","Firmar sesión"],["whatsapp","Autorización WhatsApp"],["puncion","Consentimiento punción seca"],["ondas","Consentimiento ondas de choque"]])actions.append(botonFichaClinicaAMR(label,()=>abrirLegalDesdeFichaAMR(s,tipo)));
  body.append(actions);
 }
 if(!s.docs.length)body.append(nodoFichaClinicaAMR("p","No hay documentos legales registrados para este paciente."));
 const anulados=nodoFichaClinicaAMR("details");const res=nodoFichaClinicaAMR("summary","Anulados (originales conservados) · "+(s.docs.length-activos.length));anulados.append(res);
 for(const d of s.docs){
  const item=nodoFichaClinicaAMR("div",null,"item");
  const registrado=d.tabla==="firmas_sesiones"?d.confirmado:d.aceptado;
  item.append(nodoFichaClinicaAMR("b",nombreDocumentoFichaAMR(d.tipo)),nodoFichaClinicaAMR("p",fechaFichaClinicaAMR(d.fecha||d.created_at)+(d.hora?" · "+d.hora:"")+" · "+(registrado===true?(d.tabla==="firmas_sesiones"?"Confirmado":"Aceptado"):"Sin confirmación")),botonFichaClinicaAMR("Ver registro y firma",()=>verDocumentoFichaAMR(s,d)));
  if(esAdmin())item.append(botonFichaClinicaAMR("Eliminar documento",()=>borrarDocumentoFichaAMR(s,d)));
  if(d.anulado_at){item.append(nodoFichaClinicaAMR("p","ANULADO · "+(d.anulado_motivo||"")));anulados.append(item)}
  else{if(esAdmin())item.append(botonFichaClinicaAMR("Anular documento erróneo",()=>anularDocumentoFichaAMR(s,d)));body.append(item)}
 }
 if(s.docs.length!==activos.length)body.append(anulados);
 const vista=nodoFichaClinicaAMR("div");vista.id="amrFichaDocumentoVista";body.append(vista);
}
async function verDocumentoFichaAMR(s,d){
 if(!vigenteFichaClinicaAMR(s)||!s.docs?.includes(d))return;
 const revision=++s.revisionVista,actual=()=>vigenteFichaClinicaAMR(s)&&s.revisionVista===revision;
 const vista=elFichaClinicaAMR("DocumentoVista");if(!vista)return;
 vista.replaceChildren(nodoFichaClinicaAMR("p","Abriendo registro…"));
 try{
  const r=await sb.from(d.tabla).select("*").eq("clinica_id",s.cid).eq("paciente_id",s.pid).eq("id",d.id).single();
  if(!actual())return;
  if(r.error||!r.data||String(r.data.clinica_id)!==String(s.cid)||String(r.data.paciente_id)!==String(s.pid)||String(r.data.id)!==String(d.id))throw Error("Documento no disponible.");
  const x=r.data;
  vista.replaceChildren(nodoFichaClinicaAMR("h4",nombreDocumentoFichaAMR(d.tipo)),nodoFichaClinicaAMR("p","Paciente: "+(paciente(s.pid).nombre||"")),nodoFichaClinicaAMR("p","Fecha: "+fechaFichaClinicaAMR(x.fecha||x.created_at)+(x.hora?" · "+x.hora:"")));
  if(x.anulado_at)vista.append(nodoFichaClinicaAMR("p","ANULADO · "+(x.anulado_motivo||"")));
  if(x.profesional)vista.append(nodoFichaClinicaAMR("p","Profesional: "+x.profesional));
  if(x.centro)vista.append(nodoFichaClinicaAMR("p","Centro: "+x.centro));
  if(x.notas){const notas=nodoFichaClinicaAMR("p","Observaciones: "+x.notas);notas.style.whiteSpace="pre-wrap";vista.append(notas)}
  if(typeof x.firma==="string"&&x.firma.length<=3000000&&/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(x.firma)){
   const img=nodoFichaClinicaAMR("img");img.alt="Firma archivada del paciente";img.style.cssText="display:block;max-width:100%;width:360px;background:white;border:1px solid #ccc;border-radius:8px";img.src=x.firma;vista.append(img);
  }else vista.append(nodoFichaClinicaAMR("p","No hay una imagen de firma disponible para mostrar."));
  vista.append(nodoFichaClinicaAMR("p","Se muestran los datos archivados. El texto exacto del documento firmado no se almacena en estos registros.","amr-report-note"),botonFichaClinicaAMR("Cerrar registro",()=>{if(actual()){s.revisionVista++;vista.replaceChildren()}}));
  vista.scrollIntoView?.({block:"nearest",behavior:"smooth"});
 }catch{if(actual())vista.replaceChildren(nodoFichaClinicaAMR("p","No se pudo abrir el documento. Vuelve a intentarlo."))}
}
function borradorHistoriaFichaAMR(){
 const pid=Number(document.getElementById("histPaciente")?.value||0),h=historias.find(x=>Number(x.paciente_id)===pid)||{};
 return !!document.getElementById("nuevaEvolucion")?.value?.trim()||camposFichaClinicaAMR.some(([col,,id])=>String(document.getElementById(id)?.value||"")!==String(h[col]||""));
}
function abrirHistoriaDesdeFichaAMR(s){
 if(!vigenteFichaClinicaAMR(s)||!s.historiaCargada||!puedeEditarAnamnesisAMR()||guardandoHistoria)return;
 if(borradorHistoriaFichaAMR()&&!confirm("Hay cambios sin guardar en el módulo Historia. ¿Descartarlos y abrir el historial de este paciente?"))return;
 const select=document.getElementById("histPaciente");if(!select)return;
 const ev=document.getElementById("nuevaEvolucion");if(ev)ev.value="";
 historias=historias.filter(h=>Number(h.paciente_id)!==s.pid);if(s.historia)historias.push(s.historia);
 const nav=[...document.querySelectorAll("nav button")].find(x=>(x.getAttribute("onclick")||"").includes("showSection('historia'"));
 showSection("historia",nav);select.value=String(s.pid);loadHistoriaToForm();ponerRetornoFichaAMR(s,"Historia",select);
}
function abrirLegalDesdeFichaAMR(s,tipo){
 if(!vigenteFichaClinicaAMR(s)||!puedeEditarAnamnesisAMR()||guardandoLegal||!Object.prototype.hasOwnProperty.call(legalDocs,tipo))return;
 const select=document.getElementById("legalPaciente"),kind=document.getElementById("legalTipo");if(!select||!kind)return;
 const mismo=String(select.value)===String(s.pid)&&kind.value===tipo;
 if(!mismo&&hayBorradorDocsAMR()&&!confirm("Hay un documento en preparación. ¿Descartar ese borrador y abrir el documento de este paciente?"))return;
 if(borradorHistoriaFichaAMR()&&!confirm("Hay cambios sin guardar en el módulo Historia. ¿Descartarlos y continuar con el documento?"))return;
 const evo=document.getElementById("nuevaEvolucion");if(evo)evo.value="";
 if(!mismo){clearFirma();legalNotas.value="";legalAcepta.checked=false}
 const nav=[...document.querySelectorAll("nav button")].find(x=>(x.getAttribute("onclick")||"").includes("showSection('legal'"));
 showSection("legal",nav);select.value=String(s.pid);kind.value=tipo;renderLegalDoc();renderLegalHistory();ponerRetornoFichaAMR(s,"Legal",select);
}

function ponerRetornoFichaAMR(s,modulo,select){
 const id="Retorno"+modulo;elFichaClinicaAMR(id)?.remove?.();
 if(!select?.after)return;
 const b=botonFichaClinicaAMR("Volver a la ficha del paciente",()=>volverFichaClinicaAMR(s.pid,modulo));
 b.id="amrFicha"+id;b.style.margin="8px 0";select.after(b);
}
function volverFichaClinicaAMR(pid,modulo){
 const s=fichaClinicaAMR;
 if(!vigenteFichaClinicaAMR(s)||s.pid!==pid||guardandoHistoria||guardandoLegal)return;
 const select=document.getElementById(modulo==="Historia"?"histPaciente":"legalPaciente");
 if(String(select?.value)!==String(pid)){alert("La selección ha cambiado. Abre la ficha del paciente desde el listado de Pacientes.");return}
 if(borradorHistoriaFichaAMR()&&!confirm("Hay cambios sin guardar en Historia. ¿Descartarlos y volver a la ficha?"))return;
 if(modulo==="Legal"&&hayBorradorDocsAMR()){
  if(!confirm("Hay un documento en preparación. ¿Descartar ese borrador y volver a la ficha?"))return;
  clearFirma();legalNotas.value="";legalAcepta.checked=false;
 }
 const ev=document.getElementById("nuevaEvolucion");if(ev)ev.value="";
 const nav=[...document.querySelectorAll("nav button")].find(x=>(x.getAttribute("onclick")||"").includes("showSection('pacientes'"));
 showSection("pacientes",nav);
 elFichaClinicaAMR(modulo)?.scrollIntoView?.({block:"start",behavior:"smooth"});
}

/* ===== Volantes privados por expediente y hoja de asistencia tras el alta ===== */
let volanteMutuaAMR=null,hojaMutuaAMR=null;
function contextoMutuaVigenteAMR(s){
 if(!s||s.epoch!==accessEpoch||String(clinicaActiva?.id)!==String(s.cid)||!puedeAnamnesisAMR())return false;
 const pid=document.getElementById("pacienteId")?.value||"",t=mutuaSeleccion();
 return String(pid)===String(s.pid)&&!!t&&String(t.id)===String(s.tid)&&String(t.clinica_id)===String(s.cid)&&String(t.paciente_id)===String(s.pid);
}
function volanteVigenteAMR(s){return !!s&&s===volanteMutuaAMR&&contextoMutuaVigenteAMR(s)}
function nombreVolanteAMR(nombre,tid){
 const m=String(nombre).match(/^volante-([1-9][0-9]{0,17})-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|pdf)$/);
 return m&&m[1]===String(tid)?{ext:m[2],mime:Object.keys(formatosPruebaAMR).find(k=>formatosPruebaAMR[k]===m[2])}:null;
}
function revocarVolanteMutuaAMR(s){
 if(!s)return;
 if(s.imagen){s.imagen.removeAttribute?.("src");s.imagen.hidden=true}
 if(s.url){URL.revokeObjectURL(s.url);s.url=null}
}
function limpiarVolanteMutuaAMR(){
 const s=volanteMutuaAMR;volanteMutuaAMR=null;if(!s)return;
 revocarVolanteMutuaAMR(s);s.input.value="";s.archivos=[];s.borrador=null;s.root.replaceChildren();s.root.remove?.();
}
function volantePendienteMutuaAMR(){const s=volanteMutuaAMR;return volanteVigenteAMR(s)&&(s.subiendo||!!s.input.files?.length)}
function puedeSalirVolanteMutuaAMR(){
 const s=volanteMutuaAMR;if(!volanteVigenteAMR(s))return true;
 if(s.subiendo){alert("Espera a que termine la subida del volante.");return false}
 return !s.input.files?.length||confirm("Hay un volante sin adjuntar. ¿Descartarlo y cambiar de expediente o paciente?");
}
function controlesVolanteMutuaAMR(s){
 if(!volanteVigenteAMR(s))return;
 const editable=mutuaPuedeEditar();
 s.controles.hidden=!editable;s.input.disabled=!editable||s.subiendo||!s.cargado;
 s.subir.disabled=!editable||s.subiendo||!s.cargado;s.actualizar.disabled=s.subiendo||s.cargando||s.abriendo;
}
function montarVolanteMutuaAMR(panel,t){
 const slot=panel?.querySelector?.("#amrVolanteMutuaSlot");if(!slot){limpiarVolanteMutuaAMR();return}
 if(!puedeAnamnesisAMR()||!Number.isSafeInteger(Number(t.id))||Number(t.id)<1){limpiarVolanteMutuaAMR();return}
 const actual=volanteMutuaAMR;
 if(volanteVigenteAMR(actual)){slot.append(actual.root);controlesVolanteMutuaAMR(actual);return}
 limpiarVolanteMutuaAMR();
 const s={cid:clinicaId(),pid:t.paciente_id,tid:t.id,epoch:accessEpoch,archivos:[],cargado:false,cargando:false,subiendo:false,abriendo:false,borrador:null,url:null};
 if(!contextoMutuaVigenteAMR(s))return;
 const root=document.createElement("section");root.className="amr-centro-mutua";root.style.cssText="margin:14px 0;padding:14px;border:1px solid #8da99e;border-radius:14px;min-width:0";
 const title=document.createElement("h4");title.textContent="Volante de Fraternidad";
 const note=document.createElement("p");note.className="amr-report-note";note.textContent="Documentos de este expediente. JPG, PNG, WebP o PDF · máximo 6 MB por archivo.";
 const controles=document.createElement("div");controles.className="form";
 const label=document.createElement("label");label.textContent="Añadir volante";const input=document.createElement("input");input.type="file";input.accept="image/jpeg,image/png,image/webp,application/pdf";label.append(input);
 const subir=document.createElement("button");subir.type="button";subir.className="btn";subir.textContent="Adjuntar volante";subir.onclick=()=>subirVolanteMutuaAMR(s);
 controles.append(label,subir);
 const actualizar=document.createElement("button");actualizar.type="button";actualizar.className="btn light";actualizar.textContent="Actualizar volantes";actualizar.onclick=()=>cargarVolantesMutuaAMR(s);
 const aviso=document.createElement("p");aviso.setAttribute("role","status");aviso.setAttribute("aria-live","polite");aviso.className="amr-report-note";
 const lista=document.createElement("div");lista.className="amr-pendientes-list";
 const imagen=document.createElement("img");imagen.alt="Vista del volante privado";imagen.hidden=true;imagen.style.cssText="max-width:100%;max-height:70vh;object-fit:contain;display:block;margin:10px auto";
 root.append(title,note,controles,actualizar,aviso,lista,imagen);Object.assign(s,{root,controles,input,subir,actualizar,aviso,lista,imagen});
 volanteMutuaAMR=s;slot.append(root);controlesVolanteMutuaAMR(s);cargarVolantesMutuaAMR(s);
}
async function cargarVolantesMutuaAMR(s,informar=true){
 if(!volanteVigenteAMR(s)||s.cargando)return false;
 s.cargando=true;s.cargado=false;controlesVolanteMutuaAMR(s);
 if(informar)s.aviso.textContent="Consultando volantes del expediente…";
 try{
  const archivos=[];let offset=0;
  for(;;){
   const r=await sb.storage.from(bucketPruebasAMR).list(carpetaPruebaAMR(s),{limit:100,offset,sortBy:{column:"name",order:"asc"}});
   if(!volanteVigenteAMR(s))return false;if(r.error)throw r.error;
   const lote=r.data||[];archivos.push(...lote.filter(x=>x.id&&nombreVolanteAMR(x.name,s.tid)));
   if(lote.length<100)break;offset+=lote.length;
  }
  s.archivos=[...new Map(archivos.map(x=>[x.name,x])).values()].sort((a,b)=>String(b.created_at||"").localeCompare(String(a.created_at||""))||a.name.localeCompare(b.name));s.cargado=true;
  mostrarVolantesMutuaAMR(s);
  if(informar)s.aviso.textContent=s.archivos.length?s.archivos.length+" volante(s) archivado(s).":"Sin volantes adjuntos a este expediente.";
  return true;
 }catch(e){if(volanteVigenteAMR(s)){revocarVolanteMutuaAMR(s);s.archivos=[];s.lista.replaceChildren();s.aviso.textContent="No se pudieron consultar los volantes. Actualiza el listado e inténtalo de nuevo."}return false}
 finally{if(volanteVigenteAMR(s)){s.cargando=false;controlesVolanteMutuaAMR(s)}}
}
function mostrarVolantesMutuaAMR(s){
 if(!volanteVigenteAMR(s))return;s.lista.replaceChildren();
 for(const a of s.archivos){
  const n=nombreVolanteAMR(a.name,s.tid);if(!n)continue;
  const item=document.createElement("div");item.className="amr-pendientes-item";
  const info=document.createElement("div");info.className="amr-pendientes-info";
  const b=document.createElement("b");b.textContent="Volante · "+n.ext.toUpperCase();
  const fecha=document.createElement("small");fecha.textContent=(a.created_at?String(a.created_at).slice(0,10):"Fecha sin verificar")+" · "+a.name.slice(-11,-4);info.append(b,fecha);
  const acciones=document.createElement("div");acciones.className="amr-pendientes-actions";
  if(n.ext!=="pdf"){const b=document.createElement("button");b.type="button";b.className="btn light";b.textContent="Ver foto";b.onclick=()=>abrirVolanteMutuaAMR(s,a.name,true);acciones.append(b)}
  const bajar=document.createElement("button");bajar.type="button";bajar.className="btn light";bajar.textContent="Descargar";bajar.onclick=()=>abrirVolanteMutuaAMR(s,a.name,false);acciones.append(bajar);
  item.append(info,acciones);s.lista.append(item);
 }
}
async function subirVolanteMutuaAMR(s){
 if(!volanteVigenteAMR(s)||!mutuaPuedeEditar()||!s.cargado||s.subiendo||s.cargando||s.abriendo)return;
 const file=s.input.files?.[0];s.subiendo=true;controlesVolanteMutuaAMR(s);s.aviso.textContent="Comprobando el volante…";
 try{
  const ext=await comprobarArchivoPruebaAMR(file);if(!volanteVigenteAMR(s))return;
  if(!s.borrador||s.borrador.file!==file)s.borrador={file,name:"volante-"+s.tid+"-"+crypto.randomUUID()+"."+ext};
  const name=s.borrador.name,path=carpetaPruebaAMR(s)+"/"+name;
  if(!nombreVolanteAMR(name,s.tid))throw Error("Nombre de archivo no válido.");
  s.aviso.textContent="Subiendo el volante de forma privada…";
  const r=await sb.storage.from(bucketPruebasAMR).upload(path,file,{contentType:file.type,cacheControl:"0",upsert:false});
  if(!volanteVigenteAMR(s))return;
  if(r.error||r.data?.path!==path){
   const ok=await cargarVolantesMutuaAMR(s,false);if(!volanteVigenteAMR(s))return;
   if(!ok||!s.archivos.some(a=>a.name===name&&Number(a.metadata?.size)===file.size))throw Error("No se confirmó la subida. Comprueba el listado antes de reintentar con el mismo archivo.");
  }
  s.borrador=null;s.input.value="";
  const ok=await cargarVolantesMutuaAMR(s,false);
  if(volanteVigenteAMR(s))s.aviso.textContent=ok?"Volante guardado en este expediente.":"Volante adjuntado; actualiza el listado para consultarlo.";
 }catch(e){if(volanteVigenteAMR(s))s.aviso.textContent=e.message||"No se pudo confirmar la subida."}
 finally{if(volanteVigenteAMR(s)){s.subiendo=false;controlesVolanteMutuaAMR(s)}}
}
async function abrirVolanteMutuaAMR(s,nombre,ver){
 const n=nombreVolanteAMR(nombre,s?.tid);
 if(!volanteVigenteAMR(s)||!s.cargado||!n||!s.archivos.some(a=>a.name===nombre)||s.abriendo||s.subiendo)return;
 s.abriendo=true;revocarVolanteMutuaAMR(s);controlesVolanteMutuaAMR(s);s.aviso.textContent="Abriendo volante privado…";
 try{
  const r=await sb.storage.from(bucketPruebasAMR).download(carpetaPruebaAMR(s)+"/"+nombre);
  if(!volanteVigenteAMR(s))return;if(r.error||!r.data)throw Error("No se pudo abrir el archivo.");
  await comprobarArchivoPruebaAMR(r.data,n.mime);if(!volanteVigenteAMR(s))return;
  const url=URL.createObjectURL(new Blob([r.data],{type:n.mime}));
  if(ver&&n.ext!=="pdf"){s.url=url;s.imagen.src=url;s.imagen.hidden=false;s.aviso.textContent="Volante abierto en la ficha."}
  else{const link=document.createElement("a");link.href=url;link.download="AMR-"+nombre;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);s.aviso.textContent="Volante descargado. Custodia la copia fuera de AMR."}
 }catch(e){if(volanteVigenteAMR(s))s.aviso.textContent="No se pudo abrir el volante. Actualiza el listado y vuelve a intentarlo."}
 finally{if(volanteVigenteAMR(s)){s.abriendo=false;controlesVolanteMutuaAMR(s)}}
}
function fechaHojaMutuaValidaAMR(s){
 if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s)||s<"1900-01-01")return false;
 const d=new Date(s+"T12:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;
}
function prepararHojaMutuaAMR(t,p,rows,cid,clinica){
 if(!t||!p||t.estado!=="alta"||!fechaHojaMutuaValidaAMR(t.fecha_alta)||String(t.clinica_id)!==String(cid)||String(p.clinica_id)!==String(cid)||String(t.paciente_id)!==String(p.id)||!String(t.expediente||"").trim()||!String(p.nombre||"").trim())throw Error("El expediente de alta o el paciente no se han confirmado.");
 const sesiones=[],ids=new Set();
 for(const c of rows){
  if(String(c.clinica_id)!==String(cid)||String(c.paciente_id)!==String(p.id)||String(c.tratamiento_mutua_id)!==String(t.id)||!Number.isSafeInteger(Number(c.id))||Number(c.id)<1||ids.has(String(c.id)))throw Error("Hay sesiones de otro expediente o duplicadas. Actualiza y revisa.");
  ids.add(String(c.id));if(c.estado!=="Realizada")continue;
  if(!fechaHojaMutuaValidaAMR(c.fecha)||c.fecha>t.fecha_alta)throw Error("Hay una sesión con fecha no válida o posterior al alta. Revisa el expediente.");
  sesiones.push({id:c.id,fecha:c.fecha,hora:String(c.hora||"")});
 }
 if(!sesiones.length)throw Error("No hay sesiones realizadas para esta hoja.");
 sesiones.sort((a,b)=>a.fecha.localeCompare(b.fecha)||a.hora.localeCompare(b.hora)||Number(a.id)-Number(b.id));
 return {clinica:String(clinica||"AMR Clínicas de Fisioterapia"),paciente:String(p.nombre),expediente:String(t.expediente),alta:t.fecha_alta,sesiones};
}
function pdfHojaMutuaAMR(r){
 const W=595.28,H=841.89,M=34,A=W-2*M,teal="0.05 0.39 0.40",ink="0.10 0.19 0.23",gray="0.74 0.79 0.81";
 const pages=[],n=r.sesiones.length,total=Math.ceil(n/48);let ops=[];
 // Standard WinAnsi text. Never silently replace unsupported characters in a patient's name.
 const esc=value=>{
  const s=String(value??"").normalize("NFC").replace(/[\r\n\t]/g," ").replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,"-");
  if(/[^\x20-\xff]/.test(s))throw Error("Hay caracteres no compatibles con la fuente del PDF. Revisa el nombre o expediente.");
  return s.replace(/([\\()])/g,"\\$1");
 };
 const width=(s,size)=>[...String(s)].reduce((w,c)=>w+("ilI.,:;'!|".includes(c)?0.27:"mwMW@%".includes(c)?0.84:c===" "?0.278:/[0-9]/.test(c)?0.556:/[A-ZÁÉÍÓÚÑ]/.test(c)?0.68:0.53),0)*size;
 const txt=(v,x,y,size=10,bold=false,color=ink)=>ops.push("BT /"+(bold?"F2":"F1")+" "+size+" Tf "+color+" rg "+x.toFixed(2)+" "+(H-y).toFixed(2)+" Td ("+esc(v)+") Tj ET");
 function fit(v,x,y,max,size=12,bold=false,color=ink){
  const raw=String(v??"").replace(/[\r\n\t]/g," "),w=width(raw,size)*(bold?1.08:1);const fs=Math.min(size,Math.floor(size*max/Math.max(1,w)*10)/10);
  if(fs<7)throw Error("El nombre o expediente es demasiado largo para la hoja. Revisa los datos.");
  txt(raw,x,y,fs,bold,color);
 }
 const rect=(x,y,w,h,fill)=>ops.push(fill+" rg "+x.toFixed(2)+" "+(H-y-h).toFixed(2)+" "+w.toFixed(2)+" "+h.toFixed(2)+" re f");
 const line=(x,y,x2,y2)=>ops.push(gray+" RG 0.6 w "+x.toFixed(2)+" "+(H-y).toFixed(2)+" m "+x2.toFixed(2)+" "+(H-y2).toFixed(2)+" l S");
 const caja=(x,y,w,h)=>ops.push(gray+" RG 0.6 w "+x.toFixed(2)+" "+(H-y-h).toFixed(2)+" "+w.toFixed(2)+" "+h.toFixed(2)+" re S");
 for(let pg=0;pg<total;pg++){
  const rows=r.sesiones.slice(pg*48,(pg+1)*48),dos=rows.length>24;
  rect(0,0,W,7,teal);fit(r.clinica,M,34,A,12,true,teal);
  txt("Hoja de firmas de asistencia",M,66,23,true);txt("FRATERNIDAD-MUPRESPA",M,87,12,true,teal);line(M,98,W-M,98);
  txt("PACIENTE",M,121,9,true,teal);fit(r.paciente,M,140,A,13,true);
  txt("EXPEDIENTE",M,158,9,true,teal);fit(r.expediente,M,176,A,12);
  txt("Fecha de alta: "+fechaFactura(r.alta),M,197,11,true);txt("Sesiones realizadas: "+n,W-M-164,197,11,true);
  const colW=dos?(A-12)/2:A,numW=dos?28:40,fechaW=dos?80:120;
  const grupos=dos?[rows.slice(0,24),rows.slice(24)]:[rows];
  const maxRows=Math.max(...grupos.map(x=>x.length)),rowH=Math.min(34,Math.floor(550/maxRows));
  grupos.forEach((g,j)=>{
   const x=M+j*(colW+12),y=215,head=25;
   rect(x,y,colW,head,teal);txt("N.º",x+7,y+16,10,true,"1 1 1");txt("Fecha",x+numW+7,y+16,10,true,"1 1 1");txt("Firma del paciente",x+numW+fechaW+7,y+16,10,true,"1 1 1");
   for(let i=0;i<g.length;i++){
    const yy=y+head+i*rowH;const num=pg*48+j*24+i+1;
    txt(String(num),x+7,yy+rowH/2+3,10);txt(fechaFactura(g[i].fecha),x+numW+7,yy+rowH/2+3,11);
    caja(x,yy,colW,rowH);line(x+numW,yy,x+numW,yy+rowH);line(x+numW+fechaW,yy,x+numW+fechaW,yy+rowH);
   }
  });
  line(M,805,W-M,805);txt("Firmar en la fila de cada sesión. Casillas para firma manuscrita.",M,819,8.5);txt("Página "+(pg+1)+" / "+total,W-M-67,819,8.5);
  pages.push(ops.join("\n"));ops=[];
 }
 const objects=[null,"<< /Type /Catalog /Pages 2 0 R >>",null,"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>","<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"],kids=[];
 for(const stream of pages){const pid=objects.length,sid=pid+1;kids.push(pid+" 0 R");objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+W+" "+H+"] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents "+sid+" 0 R >>","<< /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream")}
 objects[2]="<< /Type /Pages /Kids ["+kids.join(" ")+"] /Count "+pages.length+" >>";let out="%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";const offsets=[0];
 for(let k=1;k<objects.length;k++){offsets[k]=out.length;out+=k+" 0 obj\n"+objects[k]+"\nendobj\n"}
 const xref=out.length;out+="xref\n0 "+objects.length+"\n0000000000 65535 f \n";
 for(let k=1;k<objects.length;k++)out+=String(offsets[k]).padStart(10,"0")+" 00000 n \n";
 out+="trailer\n<< /Size "+objects.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";return Uint8Array.from(out,c=>c.charCodeAt(0));
}
async function descargarHojaMutuaAMR(){
 const t=mutuaSeleccion();if(!puedeAnamnesisAMR()||!t||t.estado!=="alta")return;
 if(hojaMutuaAMR&&contextoMutuaVigenteAMR(hojaMutuaAMR))return;
 const s={cid:clinicaId(),pid:t.paciente_id,tid:t.id,epoch:accessEpoch};hojaMutuaAMR=s;
 const vigente=()=>s===hojaMutuaAMR&&contextoMutuaVigenteAMR(s);
 const estado=texto=>{if(vigente()){const e=document.getElementById("amrMutuaHojaEstado");if(e)e.textContent=texto}};
 const bloquear=v=>{if(vigente()){const e=document.getElementById("amrMutuaHojaFirmas");if(e)e.disabled=v}};
 bloquear(true);estado("Consultando las fechas realizadas…");
 try{
  const [exp,p]=await Promise.all([
   sb.from("tratamientos_mutua").select("id,clinica_id,paciente_id,expediente,estado,fecha_alta").eq("clinica_id",s.cid).eq("paciente_id",s.pid).eq("id",s.tid).single(),
   sb.from("pacientes").select("id,clinica_id,nombre").eq("clinica_id",s.cid).eq("id",s.pid).single()
  ]);
  if(!vigente())return;
  if(exp.error||p.error||String(exp.data?.id)!==String(s.tid)||String(p.data?.id)!==String(s.pid))throw Error("No se pudo confirmar el expediente de alta.");
  const sesiones=[];let last=null;
  for(;;){
   if(!vigente())return;
   let q=sb.from("citas").select("id,clinica_id,paciente_id,tratamiento_mutua_id,fecha,hora,estado").eq("clinica_id",s.cid).eq("paciente_id",s.pid).eq("tratamiento_mutua_id",s.tid).eq("estado","Realizada");
   if(last!==null)q=q.gt("id",last);
   const r=await q.order("id",{ascending:true}).limit(150);if(!vigente())return;if(r.error)throw r.error;
   const lote=r.data||[];if(!lote.length)break;sesiones.push(...lote);
   const siguiente=lote.at(-1)?.id;if(siguiente==null||siguiente===last)throw Error("No se completó el listado de sesiones.");last=siguiente;
  }
  const hoja=prepararHojaMutuaAMR(exp.data,p.data,sesiones,s.cid,clinicaActiva?.nombre);
  const pdf=pdfHojaMutuaAMR(hoja);if(!vigente())return;
  const url=URL.createObjectURL(new Blob([pdf],{type:"application/pdf"})),link=document.createElement("a");link.href=url;link.download="AMR-hoja-asistencia-"+s.tid+".pdf";
  document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  estado("Hoja de "+hoja.sesiones.length+" sesiones generada. Revisa las descargas."+ (hoja.sesiones.length>48?" Se ha repartido en varios folios para poder firmar cómodamente.":" Un folio A4."));
 }catch(e){estado("No se pudo generar la hoja: "+(e.message||"error de conexión"))}
 finally{if(vigente()){bloquear(false);hojaMutuaAMR=null}}
}

/* ===== Contabilidad: un único acceso, cinco pestañas ===== */
let contabilidadTabAMR="resumen";
const pestanasContabilidadAMR=[
 ["resumen","Resumen mensual","amrResumenMensual",puedeResumenMensual],
 ["gastos","Gastos","gastosSec",puedeGastosAMR],
 ["pendientes","Cobros pendientes","amrPendientesPanel",puedeResumenMensual],
 ["cierre","Cierre diario","amrCierreDiarioPanel",puedeResumenMensual],
 ["facturas","Facturas","amrContabilidadFacturas",()=>puedeVerSeccion("facturas")]
];
function initContabilidadAMR(){
 const sec=document.getElementById("facturas"),factura=document.getElementById("amrContabilidadFacturas");
 if(!sec||!factura)return;
 let header=document.getElementById("amrContabilidadHeader"),tabs=document.getElementById("amrContabilidadTabs"),panes=document.getElementById("amrContabilidadPanes");
 if(!header){
  header=document.createElement("header");header.id="amrContabilidadHeader";header.className="amr-contabilidad-header";
  const h=document.createElement("h1");h.textContent="Contabilidad";
  tabs=document.createElement("div");tabs.id="amrContabilidadTabs";tabs.setAttribute("role","group");tabs.setAttribute("aria-label","Apartados de contabilidad");
  panes=document.createElement("div");panes.id="amrContabilidadPanes";
  for(const [key,label,id] of pestanasContabilidadAMR){
   const b=document.createElement("button");b.type="button";b.className="btn light";b.id="amrContaTab_"+key;b.textContent=label;b.setAttribute("aria-controls",id);
   b.onclick=()=>seleccionarContabilidadAMR(key);tabs.append(b);
  }
  header.append(h,tabs);sec.prepend(header);sec.append(panes);
 }
 for(const [key,,id,permiso] of pestanasContabilidadAMR){
  const node=document.getElementById(id),btn=document.getElementById("amrContaTab_"+key);
  if(node&&node.parentElement!==panes){node.classList.remove("section","active");node.classList.add("amr-contabilidad-pane");panes.append(node)}
  if(btn)btn.hidden=!node||!permiso();
 }
 seleccionarContabilidadAMR(contabilidadTabAMR);
}
function seleccionarContabilidadAMR(tab){
 const disponibles=pestanasContabilidadAMR.filter(([, ,id,permiso])=>permiso()&&document.getElementById(id));
 const elegida=disponibles.find(([key])=>key===tab)||disponibles[0];
 contabilidadTabAMR=elegida?.[0]||"resumen";
 for(const [key,,id] of pestanasContabilidadAMR){
  const node=document.getElementById(id),btn=document.getElementById("amrContaTab_"+key),activa=elegida?.[0]===key;
  if(node)node.hidden=!activa;if(btn)btn.setAttribute("aria-pressed",String(activa));
 }
}
function abrirContabilidadAMR(tab){
 const item=pestanasContabilidadAMR.find(([key])=>key===tab);
 if(!item||!item[3]())return;
 showSection("contabilidad",document.getElementById("amrContabilidadNav"),tab);
 if(tab==="pendientes")cargarPendientesAMR();
 if(tab==="cierre")cargarCierreDiarioAMR();
 if(tab==="gastos")cargarGastosAMR();
}

// Subscribe before DOMContentLoaded so a fast recovery redirect cannot race normal login.
if(typeof window!=="undefined"&&document.readyState){
 observarAuthAMR();
 window.addEventListener("storage",event=>{
  if(event.key===AMR_CLAVE_RECUPERACION&&event.newValue==="1"){
   recuperacionPendienteAMR=true;usuarioRecuperacionAMR=null;revisionRecuperacionAMR++;borrarCamposRecuperacionAMR();limpiarAcceso();presentarRecuperacionAMR("Hay una recuperación de contraseña en otra pestaña. Vuelve al acceso cuando termine.");
  }
 });
}

// Correcciones y registro retrospectivo desde la ficha (v27).
function puedeCorregirCitaPagadaAMR(c){return esAdmin()&&c?.estado==="Realizada"&&c.estado_pago==="pagado"&&c.tratamiento_mutua_id==null}
function validarSesionFichaAMR(data,prev,mutua,hoy){
 if(!fechaHojaMutuaValidaAMR(data.fecha)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(data.hora)||!["Confirmada","Pendiente","Realizada","Cancelada"].includes(data.estado)||!Number.isFinite(data.precio)||data.precio<0)throw Error("Revisa fecha, hora, estado e importe.");
 if(data.estado==="Realizada"&&data.fecha>hoy)throw Error("No se puede registrar como realizada una sesión futura.");
 if(prev?.estado==="Realizada"&&data.estado!=="Realizada")throw Error("Una sesión realizada no se cancela desde este formulario.");
 if(prev?.estado_pago==="pagado"&&(!["pendiente","pagado"].includes(data.estado_pago)||data.estado!=="Realizada"||String(data.paciente_id)!==String(prev.paciente_id)))throw Error("Mantén el paciente y la asistencia; elige Pagado o Pendiente.");
 if(mutua&&(data.precio!==19||data.estado_pago==="pagado"))throw Error("Las sesiones Fraternidad son de 19 € y se cobran por expediente.");
 if(data.estado_pago==="pagado"&&(!["efectivo","tarjeta","bizum","transferencia","mutua"].includes(data.metodo_pago)||!fechaHojaMutuaValidaAMR(data.fecha_pago)||data.fecha_pago<data.fecha||data.fecha_pago>hoy))throw Error("Revisa el método y la fecha real del cobro.");
}
function abrirEditorSesionFichaAMR(pid,id=null){
 const p=paciente(pid),c=id?citas.find(x=>x.id==id&&x.paciente_id==pid):null;
 if(!p.id||id&&!c||!["admin","fisio","supervisor"].includes(rolActual())||guardandoCita)return;
 if(esSupervisor()||!["admin","fisio"].includes(rolActual())){if(c)editCita(c.id);return}
 const mutua=c?.tratamiento_mutua_id!=null?tratamientosMutua.find(t=>t.id==c.tratamiento_mutua_id&&t.paciente_id==pid):!c&&p.tipo_paciente==="fraternidad"?tratamientosMutua.find(t=>t.paciente_id==pid&&t.estado==="activo"):null;
 if(!c&&p.archivado_at)return alert("Recupera primero el paciente archivado.");
 if((c?.tratamiento_mutua_id!=null||!c&&p.tipo_paciente==="fraternidad")&&(!mutua||mutua.estado!=="activo"))return alert("Selecciona o crea un expediente activo en Fraternidad. Los expedientes cerrados no se modifican.");
 if(c?.estado_pago==="pagado"&&!puedeCorregirCitaPagadaAMR(c))return alert("Esta sesión cobrada solo se consulta; los expedientes facturados quedan protegidos.");
 const old=document.getElementById("amrEditorSesionFicha");if(old?.open)return;
 old?.remove?.();
 const d=document.createElement("dialog");d.id="amrEditorSesionFicha";d.style.cssText="max-width:min(94vw,560px);width:100%;border:1px solid #9aafa7;border-radius:16px;padding:20px;box-shadow:0 12px 50px #173a4355";
 d.innerHTML='<form class="form"><h3 id="amrSesionFichaTitulo"></h3><label>Fecha<input id="amrSFfecha" type="date" required></label><label>Hora<input id="amrSFhora" type="time" required></label><label>Motivo<input id="amrSFmotivo"></label><label>Importe (€)<input id="amrSFprecio" type="number" min="0" step="0.01" required></label><label>Asistencia<select id="amrSFestado"><option value="Confirmada">Confirmada</option><option value="Pendiente">Pendiente</option><option value="Realizada">Realizada</option><option value="Cancelada">Cancelada</option></select></label><div id="amrSFcobro"><label>Pago<select id="amrSFpago"><option value="pendiente">Pendiente</option><option value="pagado">Pagado</option><option value="">Sin verificar</option></select></label><label>Método<select id="amrSFmetodo"><option value="">Seleccionar</option><option value="efectivo">Efectivo</option><option value="bizum">Bizum</option><option value="tarjeta">Tarjeta</option><option value="transferencia">Transferencia</option><option value="mutua">Mutua</option></select></label><label>Fecha de cobro<input id="amrSFfechaPago" type="date"></label></div><label id="amrSFcorreccionLabel" hidden>Motivo de corrección<textarea id="amrSFcorreccion" maxlength="500"></textarea></label><p id="amrSFmsg" role="status"></p><div class="row"><button id="amrSFguardar" class="btn" type="submit">Guardar sesión</button><button id="amrSFcerrar" class="btn light" type="button">Cerrar</button></div></form>';
 document.body.append(d);
 const el=id=>d.querySelector("#amrSF"+id),paid=c?.estado_pago==="pagado",epoch=accessEpoch,cid=clinicaId();
 d.querySelector("#amrSesionFichaTitulo").textContent=(c?"Editar sesión · ":"Registrar sesión · ")+p.nombre;
 el("fecha").value=c?.fecha||hoyCierreAMR();el("hora").value=horaAgenda(c?.hora||"09:00");el("motivo").value=c?.motivo||(mutua?"Sesión Fraternidad-Muprespa":"");el("precio").value=c?.precio??(mutua?19:35);el("precio").disabled=!!mutua;
 el("estado").value=c?.estado||"Confirmada";el("pago").value=c?.estado_pago??"pendiente";el("metodo").value=c?.metodo_pago||"";el("fechaPago").value=c?.fecha_pago||hoyCierreAMR();
 el("estado").disabled=paid;el("pago").disabled=!!mutua;el("correccionLabel").hidden=!paid;el("correccion").required=paid;
 const vis=()=>{el("cobro").hidden=!!mutua||el("estado").value!=="Realizada";el("metodo").disabled=el("fechaPago").disabled=el("pago").value!=="pagado"};
 el("estado").onchange=el("pago").onchange=vis;vis();el("cerrar").onclick=()=>{if(!guardandoCita)d.close()};d.addEventListener("cancel",e=>{if(guardandoCita)e.preventDefault()});d.addEventListener("close",()=>d.remove());
 d.querySelector("form").onsubmit=async e=>{
  e.preventDefault();if(guardandoCita||epoch!==accessEpoch||clinicaId()!==cid||!["admin","fisio"].includes(rolActual()))return;
  const data={paciente_id:Number(pid),fecha:el("fecha").value,hora:el("hora").value,motivo:el("motivo").value,precio:Number(el("precio").value),estado:el("estado").value};
  const pago=data.estado==="Realizada"?(mutua?"pendiente":el("pago").value||"pendiente"):null;Object.assign(data,{estado_pago:pago,metodo_pago:pago==="pagado"?el("metodo").value:null,fecha_pago:pago==="pagado"?el("fechaPago").value:null});
  try{
   validarSesionFichaAMR(data,c,mutua,hoyCierreAMR());
   if(paid){if(!puedeCorregirCitaPagadaAMR(c))throw Error("Sin permiso.");const motivo=el("correccion").value.trim();if(motivo.length<3||motivo.length>500)throw Error("Indica el motivo de la corrección.");if(["fecha","hora","motivo","precio","estado_pago","metodo_pago","fecha_pago"].every(k=>String(data[k]??"")===String(c[k]??"")))throw Error("No hay cambios que guardar.");data.correccion_at=new Date().toISOString();data.correccion_motivo=motivo;}
   if(!c||data.fecha!==c.fecha||horaAgenda(c.hora)!==data.hora){
    if(citas.some(x=>x.id!=id&&x.paciente_id==pid&&x.estado!=="Cancelada"&&x.fecha===data.fecha&&(mutua?x.tratamiento_mutua_id==mutua.id:horaAgenda(x.hora)===data.hora)))throw Error("Ya hay una sesión de este paciente en esa fecha.");
    if(!bloqueosCargados||!festivosCargados)throw Error("Actualiza el calendario antes de agendar.");
    if(bloqueoHora(data.fecha,data.hora))throw Error("La agenda está cerrada en esa hora.");
    const fs=festivosDia(data.fecha);if(fs.length&&!confirm("Es festivo. ¿Registrar esta sesión excepcionalmente?"))return;
   }
   if(c&&(data.estado==="Cancelada"&&c.estado!=="Cancelada")&&(c.estado==="Realizada"||c.estado_pago!=null||firmasSesiones.some(f=>f.cita_id==c.id)))throw Error("La sesión está protegida.");
   if(pago==="pagado"&&!paid&&!confirm("¿Confirma que este cobro se realizó realmente? No se cargará ninguna tarjeta."))return;
   if(paid&&!confirm(data.estado_pago==="pendiente"?"¿Pasar a Pendiente de pago? El cobro se retira del balance, sin devolución bancaria ni modificación de facturas. Se registra la corrección.":"¿Guardar la corrección y registrar el antes y después en auditoría?"))return;
   guardandoCita=true;el("guardar").disabled=true;
   let q=c?sb.from("citas").update(data).eq("id",c.id).eq("clinica_id",cid).eq("paciente_id",pid):sb.from("citas").insert(withClinica({...data,...(mutua?{tratamiento_mutua_id:mutua.id}:{})}));
   if(c)for(const k of ["fecha","hora","estado","precio","estado_pago","metodo_pago","fecha_pago","tratamiento_mutua_id","correccion_at"])q=c[k]==null?q.is(k,null):q.eq(k,c[k]);
   const r=await q.select("id").single();if(r.error||!r.data?.id)throw r.error||Error("No se confirmó la sesión.");
   if(epoch!==accessEpoch)return;d.close();
   try{await loadCloud();if(String(document.getElementById("pacienteId")?.value)===String(pid)){renderSesionesPaciente(pid);renderMutuaPaciente()}}catch{alert("Sesión guardada. Recarga para actualizar la ficha.");return}
   alert("Sesión guardada.");
  }catch(err){if(epoch===accessEpoch)el("msg").textContent=err.message||"No se pudo guardar la sesión."}
  finally{guardandoCita=false;el("guardar").disabled=false}
 };
 d.showModal();
}
let anulandoDocumentoFichaAMR=false;
async function anularDocumentoFichaAMR(s,d){
 if(anulandoDocumentoFichaAMR||!esAdmin()||!vigenteFichaClinicaAMR(s)||!s.docs?.includes(d)||d.anulado_at||!["consentimientos","firmas_sesiones"].includes(d.tabla))return;
 const motivo=prompt("Motivo de anulación (documento duplicado o registrado por error). El original se conserva:");if(!motivo||motivo.trim().length<3||motivo.trim().length>500)return;
 if(!confirm("¿Anular este documento? Dejará de contar como vigente; su original firmado seguirá disponible en Anulados."))return;
 anulandoDocumentoFichaAMR=true;
 try{
  const r=await sb.from(d.tabla).update({anulado_at:new Date().toISOString(),anulado_motivo:motivo.trim()}).eq("clinica_id",s.cid).eq("paciente_id",s.pid).eq("id",d.id).is("anulado_at",null).select("id,anulado_at,anulado_motivo").single();
  if(r.error||r.data?.id!=d.id||!r.data?.anulado_at)throw r.error||Error("No se confirmó la anulación.");
  if(!vigenteFichaClinicaAMR(s))return;limpiarDocsAMR();await loadCloud();renovarFichaClinicaAMR(s.pid);alert("Documento anulado. El original se conserva.");
 }catch(e){if(vigenteFichaClinicaAMR(s))alert("No se pudo confirmar la anulación: "+e.message)}
 finally{anulandoDocumentoFichaAMR=false}
}

// v28: borrados administrativos explícitos. No se eliminan cuentas Auth ni
// historiales clínicos que deban conservarse; no se realizan cambios bancarios.
async function borrarFichaErrorV28(p){
 if(gestionArchivoPacienteAMR||!esAdmin()||!p?.id)return;
 const cid=clinicaId(),epoch=accessEpoch,pid=Number(p.id);
 const vigente=()=>epoch===accessEpoch&&clinicaId()===cid&&esAdmin();
 const datos={p_clinica_id:cid,p_paciente_id:pid,p_nombre:p.nombre};
 gestionArchivoPacienteAMR=true;actualizarArchivoPacienteAMR(pid);
 let confirmado=false;
 try{
  const pre=await sb.rpc("amr_borrar_ficha_error_v28",datos);
  if(!vigente()||String(document.getElementById("pacienteId")?.value)!==String(pid))return;
  if(pre.error)throw pre.error;
  const x=pre.data;if(x?.id!=pid||!x.huella||![x.citas,x.documentos,x.firmas].every(Number.isSafeInteger))throw Error("No se confirmó el contenido de la ficha.");
  if(!confirm("ELIMINACIÓN DEFINITIVA: "+p.nombre+"\nSe eliminarán "+x.citas+" citas, "+x.documentos+" documentos legales y "+x.firmas+" firmas de sesión.\nSolo para errores o duplicados que no deban conservarse. No se puede deshacer. ¿Continuar?"))return;
  const motivo=prompt("Motivo del borrado (por ejemplo, ficha de prueba o duplicada). No incluyas datos clínicos.");
  if(!motivo||motivo.trim().length<3||motivo.trim().length>500)return;
  if(prompt("Confirma que TODOS los registros son erróneos o pueden eliminarse legalmente. Escribe BORRAR.")!=="BORRAR")return;
  if(!vigente()||String(document.getElementById("pacienteId")?.value)!==String(pid))return;
  const r=await sb.rpc("amr_borrar_ficha_error_v28",{...datos,p_huella:x.huella,p_motivo:motivo.trim(),p_confirmacion:"BORRAR"});
  if(r.error)throw r.error;
  if(r.data?.id!=pid||r.data.eliminado!==true)throw Error("No se confirmó el borrado.");
  confirmado=true;if(!vigente())return;
  pacientes=pacientes.filter(v=>v.id!=pid);citas=citas.filter(v=>v.paciente_id!=pid);consentimientos=consentimientos.filter(v=>v.paciente_id!=pid);firmasSesiones=firmasSesiones.filter(v=>v.paciente_id!=pid);
  if(selectedPacienteId==pid)selectedPacienteId=null;
  limpiarAnamnesisAMR();limpiarFichaClinicaAMR();limpiarWaFichaAMR();limpiarDocsAMR();
  if(String(document.getElementById("pacienteId")?.value)===String(pid)){pacienteId.value="";pacNombre.value="";pacTelefono.value="";pacNif.value="";pacDireccion.value="";pacNotas.value="";mutuaSeleccionada=null;const titulo=document.getElementById("pacienteFormTitulo");if(titulo)titulo.textContent="Nuevo paciente";const tipo=document.getElementById("amrTipoPaciente");if(tipo)tipo.value="privado";}
  render();await loadCloud();
  if(vigente())alert("Ficha eliminada definitivamente junto con sus citas y documentos erróneos.");
 }catch(e){if(vigente())alert((confirmado?"El borrado se ha realizado; recarga la vista. ":"No se pudo eliminar: ")+(e.message||""))}
 finally{gestionArchivoPacienteAMR=false;if(vigente())actualizarArchivoPacienteAMR(document.getElementById("pacienteId")?.value)}
}
async function borrarDocumentoFichaAMR(s,d){
 if(anulandoDocumentoFichaAMR||!esAdmin()||!vigenteFichaClinicaAMR(s)||!s.docs?.includes(d)||!["consentimientos","firmas_sesiones"].includes(d.tabla))return;
 if(!confirm("¿Eliminar definitivamente este documento legal? No se conservará su firma en la aplicación. Solo si es erróneo, duplicado o no existe deber de conservación."))return;
 const motivo=prompt("Motivo de eliminación (sin información clínica):");if(!motivo||motivo.trim().length<3||motivo.trim().length>500)return;
 if(prompt("Escribe BORRAR para confirmar la eliminación definitiva.")!=="BORRAR"||!vigenteFichaClinicaAMR(s))return;
 anulandoDocumentoFichaAMR=true;let confirmado=false;
 try{
  const r=await sb.rpc("amr_borrar_legal_error_v28",{p_clinica_id:s.cid,p_paciente_id:s.pid,p_tabla:d.tabla,p_id:Number(d.id),p_motivo:motivo.trim(),p_confirmacion:"BORRAR"});
  if(r.error||r.data?.id!=d.id||r.data?.eliminado!==true)throw r.error||Error("No se confirmó el borrado.");
  confirmado=true;if(!vigenteFichaClinicaAMR(s))return;
  s.docs=s.docs.filter(x=>!(x.id==d.id&&x.tabla===d.tabla));mostrarLegalFichaAMR(s);
  limpiarDocsAMR();await loadCloud();renovarFichaClinicaAMR(s.pid);alert("Documento eliminado definitivamente.");
 }catch(e){if(vigenteFichaClinicaAMR(s))alert((confirmado?"El documento se ha eliminado; recarga la página. ":"No se pudo eliminar: ")+e.message)}
 finally{anulandoDocumentoFichaAMR=false}
}
async function eliminarUsuarioClinicaV28(id){
 if(guardandoUsuarioAMR||!esAdmin()||recuperacionBloqueadaAMR())return;
 const u=usuariosClinica.find(x=>x.id==id);if(!usuarioGestionableAMR(u))return mensajeUsuariosAMR("Cuenta protegida.");
 const cid=clinicaId(),epoch=accessEpoch;
 if(!confirm("¿Eliminar a "+(u.nombre||"este usuario")+" de esta clínica? Perderá el acceso y desaparecerá del listado. Las cuentas de otras clínicas y sus registros de auditoría se conservan."))return;
 if(prompt("Escribe ELIMINAR para confirmar.")!=="ELIMINAR")return;
 const vigente=()=>epoch===accessEpoch&&esAdmin()&&!recuperacionBloqueadaAMR()&&clinicaActiva?.id===cid;
 bloqueoUsuariosAMR(true);mensajeUsuariosAMR("Eliminando acceso…");
 try{
  const r=await sb.rpc("amr_eliminar_acceso_v28",{p_clinica_id:cid,p_id:Number(id),p_auth_user_id:u.auth_user_id??null,p_confirmacion:"ELIMINAR"});
  if(!vigente())return;
  if(r.error||r.data?.id!=id||r.data?.eliminado!==true)throw r.error||Error("No se confirmó la eliminación.");
  usuariosClinica=usuariosClinica.filter(x=>x.id!=id);bloqueoUsuariosAMR(false);nuevoUsuarioClinicaAMR();
  const actualizada=await cargarUsuariosClinica();if(vigente())mensajeUsuariosAMR("Usuario eliminado de la clínica."+(actualizada?"":" Actualiza la lista."),true);
 }catch(e){if(vigente())mensajeUsuariosAMR(e.message||"No se pudo eliminar el usuario.")}
 finally{if(vigente())bloqueoUsuariosAMR(false)}
}
