// Pure, dependency-injected invitation/linking handler. Run auth checks before
// accessing privileged auth administration. All membership I/O uses caller RLS.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLES=["fisio","recepcion","supervisor"];
export async function gestionarPersonal(body, api, appUrl){
 const user=await api.verificar();
 if(!user?.id||user.is_anonymous||!UUID.test(user.id))return {status:401,body:{ok:false,codigo:"no_autorizado"}};
 const cid=body?.clinica_id,modo=body?.modo,rol=body?.rol,nombre=typeof body?.nombre==="string"?body.nombre.trim():"",activo=body?.activo;
 if(!Number.isSafeInteger(cid)||cid<=0||!["invitar","vincular"].includes(modo)||!ROLES.includes(rol)||!nombre||nombre.length>120||typeof activo!=="boolean"){
  return {status:400,body:{ok:false,codigo:"datos_invalidos"}};
 }
 if(!await api.esAdmin(cid,user.id))return {status:403,body:{ok:false,codigo:"no_autorizado"}};
 let uid,invited=false;
 if(modo==="invitar"){
  const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
  if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return {status:400,body:{ok:false,codigo:"datos_invalidos"}};
  const r=await api.invitar(email,appUrl);
  if(r.error||!r.data?.user?.id)return {status:400,body:{ok:false,codigo:["email_exists","user_already_exists"].includes(r.error?.code)?"correo_existente":"correo_no_enviado"}};
  uid=r.data.user.id;invited=true;
 }else{
  uid=typeof body.auth_user_id==="string"?body.auth_user_id.trim().toLowerCase():"";
  if(!UUID.test(uid)||uid===user.id)return {status:400,body:{ok:false,codigo:"cuenta_invalida"}};
  const r=await api.buscarAuth(uid);
  if(r.error||r.data?.user?.id!==uid||r.data.user.is_anonymous)return {status:400,body:{ok:false,codigo:"cuenta_invalida"}};
 }
 if(!UUID.test(uid)||uid===user.id)return {status:400,body:{ok:false,codigo:"cuenta_invalida"}};
 const partial=()=>({status:409,body:{ok:false,codigo:"enviado_sin_vinculo",auth_user_id:uid}});
 try{
  // Recheck clinic permission after the Auth call, and preserve existing roles.
  if(!await api.esAdmin(cid,user.id))return {status:403,body:{ok:false,codigo:"no_autorizado"}};
  if(await api.yaVinculado(cid,uid))return {status:409,body:{ok:false,codigo:"ya_vinculado"}};
  const row=await api.insertar({clinica_id:cid,auth_user_id:uid,nombre,rol,activo});
  if(!row?.id||row.clinica_id!==cid||row.auth_user_id!==uid||row.rol!==rol||row.activo!==activo)throw Error("No confirmado");
  return {status:200,body:{ok:true,member:row}};
 }catch{return invited?partial():{status:409,body:{ok:false,codigo:"no_confirmado"}}}
}
