const {test}=require("node:test"),assert=require("node:assert/strict");
const ADMIN="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",STAFF="bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb",APP="https://padul-gestion.vercel.app/";
function setup(){
 const calls=[],state={admin:true,user:{id:ADMIN},exists:false,inviteError:null,insertError:null};
 const api={verificar:async()=>state.user,esAdmin:async(cid,uid)=>{calls.push(["admin",cid,uid]);return state.admin&&cid===1&&uid===ADMIN},invitar:async(email,url)=>{calls.push(["invite",email,url]);return {data:{user:{id:STAFF}},error:state.inviteError}},buscarAuth:async(id)=>{calls.push(["lookup",id]);return {data:{user:{id:STAFF}}}},yaVinculado:async()=>state.exists,insertar:async(row)=>{calls.push(["insert",row]);if(state.insertError)throw Error("denied");return {...row,id:7}}};
 const body={modo:"invitar",clinica_id:1,nombre:"Personal ficticio",rol:"fisio",activo:true,email:"demo@example.invalid"};
 return {calls,state,api,body};
}
test("invite authorized staff, fixed redirect, and assigned clinic membership",async()=>{
 const {gestionarPersonal}=await import("../supabase/functions/amr-usuarios/core.mjs"),s=setup();
 const r=await gestionarPersonal(s.body,s.api,APP);assert.equal(r.status,200);assert.deepEqual(s.calls[1],["invite","demo@example.invalid",APP]);assert.equal(r.body.member.auth_user_id,STAFF);assert.equal(r.body.member.clinica_id,1);assert.equal(r.body.member.rol,"fisio");
});
test("no invite or lookup for non-admin, anonymous, other clinic, or admin role",async()=>{
 const {gestionarPersonal}=await import("../supabase/functions/amr-usuarios/core.mjs");
 for(const mode of ["role","anonymous","clinic","nonadmin","unauthenticated"]){
  const s=setup();if(mode==="role")s.body.rol="admin";if(mode==="anonymous")s.state.user.is_anonymous=true;if(mode==="clinic")s.body.clinica_id=2;if(mode==="nonadmin")s.state.admin=false;if(mode==="unauthenticated")s.state.user=null;
  const r=await gestionarPersonal(s.body,s.api,APP);assert.ok(r.status>=400);assert.equal(s.calls.filter(x=>["invite","lookup","insert"].includes(x[0])).length,0);
 }
});
test("existing UUID links without inviting, and duplicate or self links are rejected",async()=>{
 const {gestionarPersonal}=await import("../supabase/functions/amr-usuarios/core.mjs"),s=setup();
 s.body.modo="vincular";s.body.auth_user_id=STAFF;assert.equal((await gestionarPersonal(s.body,s.api,APP)).status,200);assert.equal(s.calls.filter(x=>x[0]==="invite").length,0);
 const d=setup();d.body={...s.body};d.state.exists=true;assert.equal((await gestionarPersonal(d.body,d.api,APP)).body.codigo,"ya_vinculado");assert.equal(d.calls.filter(x=>x[0]==="insert").length,0);
 d.body.auth_user_id=ADMIN;assert.equal((await gestionarPersonal(d.body,d.api,APP)).body.codigo,"cuenta_invalida");
});
test("delivery error never creates membership; partial success returns UUID for completing access without resending",async()=>{
 const {gestionarPersonal}=await import("../supabase/functions/amr-usuarios/core.mjs"),s=setup();
 s.state.inviteError={code:"email_exists"};assert.equal((await gestionarPersonal(s.body,s.api,APP)).body.codigo,"correo_existente");assert.equal(s.calls.filter(x=>x[0]==="insert").length,0);
 const f=setup();f.state.insertError=true;const r=await gestionarPersonal(f.body,f.api,APP);assert.equal(r.body.codigo,"enviado_sin_vinculo");assert.equal(r.body.auth_user_id,STAFF);
});
