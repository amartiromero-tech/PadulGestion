const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");

function setup(){
 const saved=[],blobs=[],calls=[],els={};
 const elem=()=>({value:"",textContent:"",innerHTML:"",style:{},disabled:false,replaceChildren(){this.innerHTML="";this.textContent=""},remove(){},addEventListener(){}});
 for(const k of ["Tipo","Anio","Trimestre","TrimestreBox","Vista","Aviso","Consultar","PDF","CSV"])els["amrBalance"+k]=elem();
 const ctx={console,document:{addEventListener(){},getElementById:id=>els[id],body:{appendChild(){}},createElement:()=>({click(){saved.push(this.download)},remove(){}})},window:{AMR_LOGO:""},supabase:{createClient:()=>({})},localStorage:{getItem:()=>null,removeItem(){}},Blob:class{constructor(parts,opts){blobs.push({data:parts[0],type:opts.type})}},URL:{createObjectURL:()=>"blob:demo",revokeObjectURL(){}},setTimeout:()=>{}};
 vm.createContext(ctx);vm.runInContext(source,ctx);const run=code=>vm.runInContext(code,ctx);
 run(`hoyCierreAMR=()=>"2026-12-26";clinicaActiva={id:3,nombre:"Clínica ficticia"};usuarioClinica={rol:"admin",activo:true};clinicaFormGastosAMR="3";
 const cita=(id,fecha,fecha_pago,precio,metodo_pago="tarjeta",extra={})=>({id,clinica_id:3,fecha,fecha_pago,precio,metodo_pago,estado:"Realizada",estado_pago:"pagado",paciente_id:"PACIENTE PRIVADO",motivo:"NOTAS CLÍNICAS",...extra});
 const gasto=(id,fecha,importe_centimos,fecha_pago=null,extra={})=>({id,clinica_id:3,fecha,categoria:"material",importe_centimos,fecha_pago,anulado:false,concepto:"=HYPERLINK(SECRET)",proveedor:"PROVEEDOR PRIVADO",...extra});
 const factura=(id,fecha_cobro,extra={})=>({id,clinica_id:3,fecha_cobro,estado_cobro:"pagada",tratamiento_mutua_id:9,total:190,retencion_irpf:28.5,total_liquido:161.5,...extra});
 const demo={
   citas:[cita(1,"2025-12-20","2026-01-02",100),cita(2,"2026-01-04","2026-02-01",19,"bizum"),cita(3,"2026-03-31","2026-04-01",30,"efectivo"),cita(4,"2026-03-01","2026-03-04",19,"mutua",{tratamiento_mutua_id:9}),cita(5,"2026-02-12",null,19,"",{estado_pago:"pendiente"}),cita(6,"2026-12-27","2026-12-27",1000),cita(7,"2026-01-02","2026-01-02",500,"efectivo",{clinica_id:4}),cita(8,"2026-01-02",null,35,"",{estado:"Confirmada",estado_pago:null}),cita(9,"2026-12-26","2026-12-26",0.51,"tarjeta")],
   facturas:[factura(1,"2026-03-04"),factura(2,"2026-04-01"),factura(3,"2026-01-03",{tratamiento_mutua_id:null}),factura(4,"2026-03-05",{total_liquido:100})],
   gastos_clinica:[gasto("a","2025-12-31",2000,"2026-01-01"),gasto("b","2026-01-02",3000,"2026-02-02"),gasto("c","2026-02-01",4000),gasto("d","2026-03-01",6000,"2026-04-01"),gasto("e","2026-01-05",9000,"2026-02-01",{anulado:true}),gasto("f","2026-01-01",5000,"2026-01-01",{clinica_id:4}),gasto("g","2026-12-26",500,"2026-12-26"),gasto("h","2026-12-27",99999,"2026-12-27")]
 };
 `);
 let failure=null,wait=null;
 const data=run("demo");
 ctx.mockFrom=tabla=>{
  const c={tabla,ops:[]};let q={};
  for(const op of ["select","eq","is","gte","lt","gt","order"])q[op]=(...args)=>{c.ops.push([op,...args]);return q};
  q.limit=async n=>{calls.push(c);if(wait)await wait;if(tabla===failure)return {error:{message:"offline"}};let list=data[tabla].filter(row=>c.ops.every(([op,k,v])=>op==="eq"?row[k]===v:op==="is"?row[k]==null:op==="gte"?row[k]!=null&&row[k]>=v:op==="lt"?row[k]!=null&&row[k]<v:op==="gt"?row[k]>v:true)).sort((a,b)=>a.id>b.id?1:a.id<b.id?-1:0).slice(0,n);return {data:list};};
  return q;
 };
 run("sb.from=mockFrom;iniciarBalancePeriodoAMR()");
 function select(tipo,anio="2026",q="1"){els.amrBalanceTipo.value=tipo;els.amrBalanceAnio.value=anio;els.amrBalanceTrimestre.value=q;ctx.cambiarBalancePeriodoAMR()}
 return {ctx,run,calls,els,saved,blobs,select,data,fail:v=>failure=v,wait:v=>wait=v};
}

test("correct inclusive/exclusive boundaries: quarters, year, current partial, leap day, no future period",()=>{
 const s=setup();
 const l=(tipo,anio,q,hoy)=>s.ctx.limitesBalancePeriodoAMR(tipo,anio,q,hoy);
 assert.equal(l("trimestre",2026,1).inicio,"2026-01-01");
 assert.equal(l("trimestre",2026,1).fin,"2026-04-01");
 assert.equal(l("trimestre",2025,4).fin,"2026-01-01");
 assert.equal(l("anual",2026,1).fin,"2026-12-27");
 assert.equal(l("anual",2026,1).parcial,true);
 assert.equal(l("anual",2025,1).meses.length,12);
 assert.equal(l("trimestre",2024,1,"2024-02-29").fin,"2024-03-01");
 for(const args of [["trimestre",2027,1],["trimestre",2026,5],["anual","2026.1",1],["trimestre",2026,4,"2026-09-10"]])assert.throws(()=>l(...args));
});
test("quarter includes cash received from prior year, excludes subsequent payments, avoids mutua duplicates and sums months",async()=>{
 const s=setup();s.select("trimestre");await s.ctx.cargarBalancePeriodoAMR();
 const b=s.run("balancePeriodoAMR");assert.ok(b);
 assert.equal(b.resumen.totalCobrado,28050); // 100 + 19 + 161.50
 assert.equal(b.total.pagado,5000); // 20 prior year and 30 paid in February
 assert.equal(b.total.registrado,13000); // 30+40+60, void excluded
 assert.equal(b.total.pendiente,4000); // April payment not pending today
 assert.equal(b.balance,23050);
 assert.equal(b.resumen.grupos.pendientes.centimos,1900);
 assert.equal(b.resumen.facturasMutua.irpf,2850);
 assert.equal(b.resumen.facturasMutua.n,1);
 assert.equal(b.resumen.incidencias.sinImporteMutua,1);
 assert.equal(b.total.anulados,1); // recorded and paid in different months counted once
 assert.equal(b.meses.reduce((n,m)=>n+m.balance,0),b.balance);
 assert.equal(b.meses[0].balance,8000);assert.equal(b.meses[1].balance,-1100);assert.equal(b.meses[2].balance,16150);
 assert.equal("filas" in b,false);
 assert.equal(s.els.amrBalancePDF.disabled,false);
 assert.match(s.els.amrBalanceVista.innerHTML,/1º trimestre/);
 assert.doesNotMatch(s.els.amrBalanceVista.innerHTML,/PACIENTE PRIVADO|HYPERLINK|PROVEEDOR PRIVADO/);
});
test("year to date includes next-quarter collections, includes today's date and excludes tomorrow and private invoice double count",async()=>{
 const s=setup();s.select("anual");await s.ctx.cargarBalancePeriodoAMR();const b=s.run("balancePeriodoAMR");
 assert.equal(b.resumen.totalCobrado,47251); // 280.50 +30 +161.50 +0.51
 assert.equal(b.total.pagado,11500); // 50+60+5
 assert.equal(b.balance,35751);
 assert.equal(b.meses.length,12);assert.equal(b.meses[11].balance,-449);
 assert.equal(b.meses.reduce((n,m)=>n+m.cobros,0),b.resumen.totalCobrado);
 assert.equal(b.meses.reduce((n,m)=>n+m.gastos,0),b.total.pagado);
 assert.equal(b.resumen.tarjeta.comision,95);
 if(process.env.AMR_ANNUAL_PDF)fs.writeFileSync(process.env.AMR_ANNUAL_PDF,Buffer.from(s.ctx.pdfResumenMensualAMR(b.resumen,null,b)));
});
test("all reads scoped to clinic, pagination covers >500 rows, no free text or patient identifiers requested",async()=>{
 const s=setup();
 for(let i=100;i<605;i++)s.data.citas.push({id:i,clinica_id:3,fecha:"2026-03-01",estado:"Confirmada"});
 s.select("trimestre");await s.ctx.cargarBalancePeriodoAMR();assert.equal(s.run("balancePeriodoAMR.resumen.grupos.confirmadas.n"),506);
 for(const call of s.calls){
  assert.ok(call.ops.some(([op,k,v])=>op==="eq"&&k==="clinica_id"&&v===3));
  assert.doesNotMatch(call.ops.find(o=>o[0]==="select")[1],/paciente_id|motivo|concepto|proveedor|referencia|\*/);
 }
 assert.ok(s.calls.some(c=>c.ops.some(([op,k])=>op==="gt"&&k==="id")));
});
test("PDF and CSV match displayed aggregates, no sensitive fields, correct filenames",async()=>{
 const s=setup();s.select("trimestre");await s.ctx.cargarBalancePeriodoAMR();
 s.ctx.descargarBalancePeriodoAMR("csv");s.ctx.descargarBalancePeriodoAMR("pdf");
 assert.deepEqual(s.saved,["AMR-balance-2026-T1.csv","AMR-balance-2026-T1.pdf"]);
 const csv=s.blobs[0].data,pdf=Buffer.from(s.blobs[1].data);
 assert.equal(csv.charCodeAt(0),0xfeff);assert.match(csv,/"2026-T1";"RESUMEN";"";"Balance de tesorería registrado";;230,50/);
 assert.match(csv,/"EVOLUCIÓN MENSUAL";"2026-02";"Balance";;-11,00/);
 assert.doesNotMatch(csv,/SECRET|PACIENTE PRIVADO|NOTAS CLÍNICAS|PROVEEDOR PRIVADO/);
 assert.match(pdf.toString("latin1"),/\/Count 2/);assert.match(pdf.toString("latin1"),/230,50/);
 assert.doesNotMatch(pdf.toString("latin1"),/SECRET|PACIENTE PRIVADO|PROVEEDOR PRIVADO/);
 if(process.env.AMR_PERIOD_PDF)fs.writeFileSync(process.env.AMR_PERIOD_PDF,pdf);
});
test("period change, logout and failed reads invalidate exports; reception and fisio denied; supervisor read-only",async()=>{
 const s=setup();s.select("trimestre");await s.ctx.cargarBalancePeriodoAMR();
 s.select("anual");s.ctx.descargarBalancePeriodoAMR("csv");assert.equal(s.saved.length,0);
 s.fail("gastos_clinica");await s.ctx.cargarBalancePeriodoAMR();assert.equal(s.run("balancePeriodoAMR"),null);assert.equal(s.els.amrBalanceCSV.disabled,true);assert.match(s.els.amrBalanceAviso.textContent,/offline/);
 s.fail(null);for(const role of ["recepcion","fisio"]){s.run('usuarioClinica.rol="'+role+'"');const n=s.calls.length;await s.ctx.cargarBalancePeriodoAMR();assert.equal(s.calls.length,n)}
 s.run('usuarioClinica.rol="supervisor"');await s.ctx.cargarBalancePeriodoAMR();assert.ok(s.run("balancePeriodoAMR"));
 s.run('accessEpoch++;limpiarGastosAMR(true);usuarioClinica=null;clinicaActiva=null');s.ctx.descargarBalancePeriodoAMR("pdf");assert.equal(s.saved.length,0);assert.equal(s.run("balancePeriodoAMR"),null);
});
test("late response from previous selection or authenticated session never restores stale balance",async()=>{
 for(const mode of ["period","logout"]){
  const s=setup();s.select("trimestre");let release;s.wait(new Promise(r=>release=r));
  const pending=s.ctx.cargarBalancePeriodoAMR();await new Promise(r=>setImmediate(r));
  if(mode==="period")s.select("anual");else s.run("accessEpoch++;limpiarGastosAMR(true);clinicaActiva=null;usuarioClinica=null");
  s.wait(null);release();await pending;
  assert.equal(s.run("balancePeriodoAMR"),null);assert.equal(s.els.amrBalancePDF.disabled,true);
 }
});
test("period write invalidation and date change block a previously generated report",async()=>{
 const s=setup();s.select("anual");await s.ctx.cargarBalancePeriodoAMR();s.run("escribiendoGastoAMR=true");s.ctx.descargarBalancePeriodoAMR("csv");assert.equal(s.saved.length,0);
 s.run('escribiendoGastoAMR=false;hoyCierreAMR=()=>"2026-12-27"');s.ctx.descargarBalancePeriodoAMR("csv");assert.equal(s.saved.length,0);assert.equal(s.run("balancePeriodoAMR"),null);
});
test("monthly selection does not clear the independently consulted balance, but actual expense reload does",async()=>{
 const s=setup();s.select("trimestre");await s.ctx.cargarBalancePeriodoAMR();
 s.run("limpiarGastosAMR(false,false)");assert.ok(s.run("balancePeriodoAMR"));assert.equal(s.els.amrBalanceCSV.disabled,false);
 s.run("limpiarGastosAMR()");assert.equal(s.run("balancePeriodoAMR"),null);assert.equal(s.els.amrBalanceCSV.disabled,true);
});
