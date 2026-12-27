const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("fs"),vm=require("vm"),path=require("path");
const source=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const UID="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
function setup(href="https://padul-gestion.vercel.app/?utm_source=chat"){
 const elements={},cache=new Map(),calls=[],alerts=[];
 for(const id of ["loginOverlay","loginEmail","loginPassword","loginMsg","amrAccesoNormal","amrSolicitudClave","amrNuevaClave","amrSolicitudMsg","amrRecuperacionMsg","amrFormNuevaClave","amrEmailRecuperacion","amrEnviarRecuperacion","amrClaveNueva","amrClaveConfirmacion","amrGuardarClave","amrCancelarRecuperacion"])elements[id]={value:"",textContent:"",hidden:false,disabled:false,style:{},classList:{add(){},remove(){}},dataset:{}};
 const state={callback:null,user:{id:UID},resetError:null,updateError:null,signOutError:null,awaited:null};
 const client={auth:{
  onAuthStateChange(fn){state.callback=fn},
  getSession:async()=>({data:{session:state.user?{user:state.user}:null}}),
  getUser:async()=>{calls.push(["getUser"]);if(state.awaited)await state.awaited;return {data:{user:state.user},error:null}},
  resetPasswordForEmail:async(email,options)=>{calls.push(["reset",email,options.redirectTo]);if(state.awaited)await state.awaited;return {error:state.resetError}},
  updateUser:async(data)=>{calls.push(["update",data.password]);return {data:{user:state.user},error:state.updateError}},
  signOut:async(options)=>{calls.push(["signOut",options?.scope]);if(!state.signOutError)state.callback?.("SIGNED_OUT",null);return {error:state.signOutError}},
  signInWithPassword:async()=>{calls.push(["login"]);return {error:null}}
 },from(t){calls.push(["table",t]);throw Error("No database expected")}};
 const ctx={URL,URLSearchParams,Date,console,window:{location:{href},history:{replaceState(...args){calls.push(["replace",args[2]])}},addEventListener(){}},
  document:{addEventListener(){},getElementById:id=>elements[id]||null,querySelectorAll:()=>[],querySelector:()=>null},localStorage:{getItem:k=>cache.get(k)||null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)},supabase:{createClient:()=>client},alert:m=>alerts.push(m),setTimeout(){}};
 for(const id in elements)ctx[id]=elements[id];vm.createContext(ctx);vm.runInContext(source,ctx);const run=code=>vm.runInContext(code,ctx);
 run('setupFirma=()=>{};renderLegalDoc=()=>{};');ctx.observarAuthAMR();
 return {ctx,run,state,calls,elements,cache};
}
test("request uses fixed same-origin route without tracking or arbitrary redirect, and gives generic result",async()=>{
 const s=setup();s.elements.loginEmail.value="demo@example.invalid";s.ctx.abrirSolicitudRecuperacionAMR();assert.equal(s.elements.amrEmailRecuperacion.value,"demo@example.invalid");
 await s.ctx.solicitarRecuperacionAMR();assert.deepEqual(s.calls[0],["reset","demo@example.invalid","https://padul-gestion.vercel.app/"]);assert.match(s.elements.amrSolicitudMsg.textContent,/Si existe una cuenta/);
 await s.ctx.solicitarRecuperacionAMR();assert.equal(s.calls.filter(c=>c[0]==="reset").length,1);
});
test("invalid address sends nothing; error never reveals account existence",async()=>{
 const s=setup();s.elements.amrEmailRecuperacion.value="x";await s.ctx.solicitarRecuperacionAMR();assert.equal(s.calls.length,0);
 s.elements.amrEmailRecuperacion.value="demo@example.invalid";s.state.resetError={message:"User does not exist"};await s.ctx.solicitarRecuperacionAMR();assert.doesNotMatch(s.elements.amrSolicitudMsg.textContent,/User does not exist/);
});
test("forged or expired recovery URL never grants password form or clinic access",async()=>{
 const s=setup("https://padul-gestion.vercel.app/#type=recovery");await s.ctx.init();assert.equal(s.elements.amrFormNuevaClave.hidden,true);
 await s.ctx.guardarNuevaClaveAMR();await s.ctx.login();assert.equal(await s.ctx.checkLogin(),false);assert.equal(s.calls.filter(c=>["table","update","login"].includes(c[0])).length,0);
});
test("verified PASSWORD_RECOVERY clears cached access, enforces matching strong password, updates only verified user, signs out globally",async()=>{
 const s=setup();s.run('pacientes=[{id:1,nombre:"Ficticio"}];clinicaActiva={id:1};usuarioClinica={id:1,rol:"admin",activo:true};');
 s.state.callback("PASSWORD_RECOVERY",{user:{id:UID}});assert.equal(s.run("pacientes.length"),0);assert.equal(s.elements.amrFormNuevaClave.hidden,false);assert.equal(s.cache.get("amr_recuperacion_pendiente"),"1");
 s.elements.amrClaveNueva.value="short";s.elements.amrClaveConfirmacion.value="short";await s.ctx.guardarNuevaClaveAMR();assert.equal(s.calls.length,0);
 s.elements.amrClaveNueva.value="123456789012";s.elements.amrClaveConfirmacion.value="123456789013";await s.ctx.guardarNuevaClaveAMR();assert.equal(s.calls.length,0);
 s.elements.amrClaveConfirmacion.value="123456789012";await s.ctx.guardarNuevaClaveAMR();assert.deepEqual(s.calls.filter(c=>["getUser","update","signOut"].includes(c[0])),[["getUser"],["update","123456789012"],["signOut","global"]]);
 assert.equal(s.cache.has("amr_recuperacion_pendiente"),false);assert.equal(s.elements.amrClaveNueva.value,"");assert.match(s.elements.loginMsg.textContent,/Contraseña cambiada/);
});
test("wrong user, failed update and failed signout cannot expose clinical data",async()=>{
 for(const mode of ["wrong","update","signout"]){
  const s=setup();s.state.callback("PASSWORD_RECOVERY",{user:{id:UID}});s.elements.amrClaveNueva.value=s.elements.amrClaveConfirmacion.value="examplepass123";
  if(mode==="wrong")s.state.user={id:"bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb"};
  if(mode==="update")s.state.updateError={message:"failure"};
  if(mode==="signout")s.state.signOutError={message:"failure"};
  await s.ctx.guardarNuevaClaveAMR();
  assert.equal(await s.ctx.checkLogin(),false);assert.equal(s.calls.filter(c=>c[0]==="table").length,0);assert.equal(s.cache.has("amr_recuperacion_pendiente"),true);
  if(mode==="wrong")assert.equal(s.calls.filter(c=>c[0]==="update").length,0);
 }
});
test("actual invite token enables setup; unrelated sign-in never enables it",()=>{
 const s=setup("https://padul-gestion.vercel.app/#type=invite&access_token=fake-demo-token");
 s.state.callback("SIGNED_IN",{user:{id:UID},access_token:"other"});assert.equal(s.run("usuarioRecuperacionAMR"),null);
 s.state.callback("SIGNED_IN",{user:{id:UID},access_token:"fake-demo-token"});assert.equal(s.elements.amrFormNuevaClave.hidden,false);assert.equal(s.run("usuarioRecuperacionAMR"),UID);
});
test("late password verification cannot update a different session",async()=>{
 const s=setup();s.state.callback("PASSWORD_RECOVERY",{user:{id:UID}});s.elements.amrClaveNueva.value=s.elements.amrClaveConfirmacion.value="examplepass123";
 let release;s.state.awaited=new Promise(r=>release=r);const p=s.ctx.guardarNuevaClaveAMR();s.state.callback("SIGNED_OUT",null);release();await p;
 assert.equal(s.calls.filter(c=>c[0]==="update").length,0);
});
