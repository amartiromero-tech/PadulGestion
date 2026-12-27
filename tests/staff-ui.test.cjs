const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("fs"),vm=require("vm"),path=require("path");
const source=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
function setup(){
 const ids=["usuariosList","usrNombre","usrAuthId","usrEmail","usrRol","usrActivo","usrModo","amrUsuariosMsg","amrUsrGuardar","amrUsrNuevo","amrUsrActualizar","amrUsrEmailBox","amrUsrUuidBox","amrUsrModoBox","amrUsrTitulo"],elements=Object.fromEntries(ids.map(id=>[id,{value:"",dataset:{},hidden:false,disabled:false,textContent:"",innerHTML:""}]));
 const calls=[],state={error:null,updated:{id:3,clinica_id:1,activo:false},rows:[]};
 const client={auth:{},rpc:async(name,args)=>{calls.push({name,args});return {data:{id:args.p_id,eliminado:true}}},from(table){const c={table};calls.push(c);const q={update(d){c.update=d;return q},eq(k,v){(c.eq??=[]).push([k,v]);return q},select(s){c.select=s;return q},single:async()=>({data:state.updated,error:state.error}),order:async()=>({data:state.rows,error:null})};return q},functions:{invoke:async(name,options)=>{calls.push({name,options});return {data:{ok:true,member:{id:9,clinica_id:1,auth_user_id:"bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb",rol:"fisio",activo:true}},error:null}}}};
 const ctx={document:{addEventListener(){},getElementById:id=>elements[id]||null},localStorage:{getItem:()=>null},supabase:{createClient:()=>client},confirm:()=>true,console,...elements};
 vm.createContext(ctx);vm.runInContext(source,ctx);const run=code=>vm.runInContext(code,ctx);
 run('clinicaActiva={id:1};usuarioClinica={rol:"admin",activo:true,auth_user_id:"aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa"};usuariosClinica=[{id:1,clinica_id:1,auth_user_id:"aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",rol:"admin",activo:true,nombre:"Admin"},{id:3,clinica_id:1,auth_user_id:null,rol:"fisio",activo:true,nombre:"<Demo>"}]');
 ctx.nuevoUsuarioClinicaAMR();return {ctx,run,calls,state,elements}
}
test("admin protected, legacy unlinked worker visible and can be deactivated with verified scoped update",async()=>{
 const s=setup();s.ctx.renderUsuariosClinica();assert.match(s.elements.usuariosList.innerHTML,/Cuenta protegida/);assert.doesNotMatch(s.elements.usuariosList.innerHTML,/toggleUsuarioClinica\(1\)/);assert.match(s.elements.usuariosList.innerHTML,/&lt;Demo&gt;/);
 await s.ctx.toggleUsuarioClinica(1);assert.equal(s.calls.length,0);
 await s.ctx.toggleUsuarioClinica(3);assert.equal(s.calls[0].update.activo,false);assert.deepEqual(s.calls[0].eq,[["id",3],["clinica_id",1]]);assert.match(s.elements.amrUsuariosMsg.textContent,/desactivado/);
});
test("zero returned rows are never reported as success",async()=>{
 const s=setup();s.state.updated=null;await s.ctx.toggleUsuarioClinica(3);assert.match(s.elements.amrUsuariosMsg.textContent,/No se ha confirmado/);assert.equal(s.run("usuariosClinica.find(x=>x.id===3).activo"),true);
});
test("invitation uses email by default and allows only staff roles",async()=>{
 const s=setup();assert.equal(s.elements.usrRol.value,"fisio");assert.equal(s.elements.usrModo.value,"invitar");
 s.elements.usrNombre.value="Demo";s.elements.usrEmail.value="demo@example.invalid";await s.ctx.guardarUsuarioClinica();assert.equal(s.calls[0].name,"amr-usuarios");assert.equal(s.calls[0].options.body.email,"demo@example.invalid");assert.equal(s.calls[0].options.body.clinica_id,1);assert.match(s.elements.amrUsuariosMsg.textContent,/Invitación solicitada/);
});

test("admin can remove staff membership but cannot remove own administrator account",async()=>{const s=setup();s.ctx.prompt=()=>"ELIMINAR";s.ctx.renderUsuariosClinica();assert.match(s.elements.usuariosList.innerHTML,/eliminarUsuarioClinicaV28\(3\)/);assert.doesNotMatch(s.elements.usuariosList.innerHTML,/eliminarUsuarioClinicaV28\(1\)/);await s.ctx.eliminarUsuarioClinicaV28(1);assert.equal(s.calls.length,0);await s.ctx.eliminarUsuarioClinicaV28(3);assert.equal(s.calls[0].name,"amr_eliminar_acceso_v28");assert.equal(s.calls[0].args.p_id,3);assert.match(s.elements.amrUsuariosMsg.textContent,/Usuario eliminado/)})
