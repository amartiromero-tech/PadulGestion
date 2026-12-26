const {test}=require("node:test");
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const mk=(id,estado,extras={})=>({id,clinica_id:3,paciente_id:7,tratamiento_mutua_id:11,estado,fecha:"2025-12-01",estado_pago:estado==="Realizada"?"pendiente":null,...extras});
function setup(rows,role="admin"){
 const alerts=[],confirmations=[],requests=[],filters=[],field={value:"7"};let confirm=true,readError=null,rpcError=null,afterRead=null,loadError=false,reads=0;
 const sb={from(table){assert.equal(table,"citas");const q={select(){return q},eq(k,v){filters.push([k,v]);return q},neq(k,v){filters.push(["neq",k,v]);return q},order(){return q},async limit(n){assert.equal(n,101);reads++;if(afterRead)afterRead();return readError?{error:{message:readError}}:{data:rows}}};return q},async rpc(name,data){requests.push({name,data});if(rpcError)return {error:{message:rpcError}};return {data:{id:11,clinica_id:3,paciente_id:7,estado:"alta",fecha_alta:"2026-12-26",realizadas:data.p_realizadas.length,canceladas:data.p_cancelar.length}}}};
 const document={addEventListener(){},getElementById:id=>id==="pacienteId"?field:null};
 const ctx={console,document,window:{},localStorage:{getItem:()=>null},supabase:{createClient:()=>sb},alert:s=>alerts.push(s),confirm:s=>{confirmations.push(s);return confirm}};
 vm.createContext(ctx);vm.runInContext(source,ctx);const run=code=>vm.runInContext(code,ctx);
 ctx.mockLoad=async()=>{if(loadError)throw Error("recarga fallida")};
 ctx.fixture=[...rows,mk(99,"Confirmada",{tratamiento_mutua_id:22})];
 run(`clinicaActiva={id:3};usuarioClinica={rol:"${role}",activo:true};tratamientosMutua=[{id:11,clinica_id:3,paciente_id:7,estado:"activo",expediente:"FICTICIO",sesiones_autorizadas:10}];mutuaSeleccionada=11;citas=fixture;loadCloud=mockLoad;`);
 return {ctx,run,alerts,confirmations,requests,filters,field,decline:()=>confirm=false,readError:()=>readError="Sin conexión",rpcError:()=>rpcError="Las sesiones han cambiado",afterRead:f=>afterRead=f,loadError:()=>loadError=true,reads:()=>reads};
}
test("alta anticipada conserva realizadas, cancela únicamente citas pendientes de ese expediente y confirma IDs",async()=>{
 const x=setup([mk(3,"Confirmada"),mk(1,"Realizada"),mk(5,"Pendiente")]);await x.ctx.altaMutua();
 assert.deepEqual(JSON.parse(JSON.stringify(x.requests[0])),{name:"amr_alta_mutua_anticipada",data:{p_clinica_id:3,p_tratamiento_id:11,p_paciente_id:7,p_realizadas:[1],p_cancelar:[3,5]}});
 assert.deepEqual(x.filters,[["clinica_id",3],["paciente_id",7],["tratamiento_mutua_id",11],["neq","estado","Cancelada"]]);
 assert.match(x.confirmations[0],/Sesiones realizadas que se conservan: 1/);assert.match(x.confirmations[0],/Citas pendientes que se cancelarán.*: 2/);
 assert.equal(x.run("tratamientosMutua[0].estado"),"alta");assert.equal(x.run("citas.find(c=>c.id===1).estado"),"Realizada");assert.equal(x.run("citas.find(c=>c.id===3).estado"),"Cancelada");assert.equal(x.run("citas.find(c=>c.id===99).estado"),"Confirmada");
 assert.match(x.alerts[0],/Alta registrada/);
});
test("alta incluso sin asistencia ni citas; expediente cerrado sin factura",async()=>{
 for(const rows of [[],[mk(1,"Confirmada")]]){const x=setup(rows);await x.ctx.altaMutua();assert.equal(x.requests.length,1);assert.match(x.confirmations[0],/sin factura/);assert.match(x.alerts[0],/No hay sesiones que facturar/);}
 const x=setup([]);const t=x.run("tratamientosMutua[0]"),result=x.ctx.prepararCentroMutuaAMR([{...t,estado:"alta",fecha_alta:"2026-12-26"}],[],[],[{id:7,nombre:"Ficticio",tipo_paciente:"fraternidad"}],"2026-12-26");
 assert.equal(result.filas[0].fase,"sinSesiones");assert.equal(result.totales.facturar,0);assert.equal(result.totales.revisar,0);
});
test("cancelar la confirmación, rol sin permiso o consulta fallida no escribe",async()=>{
 const x=setup([mk(1,"Realizada")]);x.decline();await x.ctx.altaMutua();assert.equal(x.requests.length,0);
 for(const role of ["recepcion","supervisor"]){const y=setup([],role);await y.ctx.altaMutua();assert.equal(y.reads(),0);assert.equal(y.requests.length,0)}
 const z=setup([]);z.readError();await z.ctx.altaMutua();assert.equal(z.requests.length,0);assert.match(z.alerts[0],/No se pudo confirmar/);
});
test("cambio de ficha, registro ajeno o inconsistente, y RPC rechazado: sin cambios locales",async()=>{
 const x=setup([]);x.afterRead(()=>x.field.value="8");await x.ctx.altaMutua();assert.equal(x.requests.length,0);
 for(const row of [mk(1,"Realizada",{paciente_id:8}),mk(1,"Pendiente",{estado_pago:"pagado"}),mk(1,"estado falso")]){const y=setup([row]);await y.ctx.altaMutua();assert.equal(y.requests.length,0)}
 const z=setup([mk(2,"Confirmada")]);z.rpcError();await z.ctx.altaMutua();assert.equal(z.run("tratamientosMutua[0].estado"),"activo");assert.equal(z.run("citas[0].estado"),"Confirmada");assert.match(z.alerts[0],/han cambiado/);
});
test("si falla la recarga tras alta confirmada no invita a repetir ni pierde cambios",async()=>{
 const x=setup([mk(1,"Realizada"),mk(2,"Confirmada")]);x.loadError();await x.ctx.altaMutua();assert.match(x.alerts[0],/Alta registrada.*Actualiza la ficha/);assert.equal(x.run("tratamientosMutua[0].estado"),"alta");
});
