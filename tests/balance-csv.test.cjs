const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
function setup(){
 const saved=[],blobs=[],els={amrGastoMes:{value:"2026-12"},amrGastoAviso:{textContent:""}};
 const ctx={console,document:{addEventListener(){},getElementById:id=>els[id],body:{appendChild(){}},createElement:()=>({click(){saved.push(this.download)},remove(){}})},window:{AMR_LOGO:""},supabase:{createClient:()=>({})},localStorage:{getItem:()=>null},Blob:class{constructor(parts,opts){blobs.push({data:parts.join(""),type:opts.type})}},URL:{createObjectURL:()=>"blob:demo",revokeObjectURL(){}},setTimeout:()=>{}};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 const run=code=>vm.runInContext(code,ctx);
 run(`clinicaActiva={id:1};usuarioClinica={rol:"admin",activo:true};clinicaFormGastosAMR="1";
 const demoGasto=(id,fecha,importe_centimos,fecha_pago=null,anulado=false)=>({id,fecha,importe_centimos,fecha_pago,anulado,categoria:"material",concepto:"=HYPERLINK(SECRET)",proveedor:"PROVEEDOR PRIVADO",referencia:"REFERENCIA PRIVADA"});
 const eg=[demoGasto("a","2026-12-01",1900,"2026-12-02"),demoGasto("b","2026-12-01",3000),demoGasto("c","2026-12-05",5000,null,true),demoGasto("d","2026-12-01",2000,"2027-01-02")];
 const pg=[eg[0],demoGasto("e","2026-11-30",1000,"2026-12-02")];
 const demoCita=(fecha,fecha_pago,metodo_pago,precio)=>({fecha,fecha_pago,metodo_pago,precio,estado:"Realizada",estado_pago:"pagado",paciente_id:"PACIENTE PRIVADO",motivo:"DIAGNOSTICO"});
 const citasDemo=[demoCita("2026-11-22","2026-12-01","tarjeta",100.01),demoCita("2026-12-04","2026-12-04","bizum",19),{fecha:"2026-12-04",estado:"Confirmada"},{fecha:"2026-12-04",estado:"Realizada",estado_pago:"pendiente",precio:19}];
 const rr=resumenContableAMR("2026-12",citasDemo,citasDemo,[{fecha_cobro:"2026-12-07",estado_cobro:"pagada",tratamiento_mutua_id:2,total:190,retencion_irpf:28.5,total_liquido:161.5}]);
 datosGastosAMR=prepararBalanceGastosAMR("2026-12",eg,pg,rr);`);
 return {ctx,run,saved,blobs,els};
}
function rows(csv){
 assert.equal(csv.charCodeAt(0),0xfeff);
 return csv.slice(1).trimEnd().split("\r\n").map(line=>{
  const out=[];let field="",quoted=false;
  for(let i=0;i<line.length;i++){
   const c=line[i];
   if(c==='"'){if(quoted&&line[i+1]==='"'){field+='"';i++}else quoted=!quoted}
   else if(c===";"&&!quoted){out.push(field);field=""}
   else field+=c;
  }
  assert.equal(quoted,false);out.push(field);return out;
 });
}
test("BOM, six columns, comma decimal, same balance as PDF and no duplicate collections",()=>{
 const s=setup(),csv=s.run("balanceCsvAMR(datosGastosAMR)"),list=rows(csv);
 assert.ok(list.every(r=>r.length===6));
 const value=(block,concept,date="")=>list.find(r=>r[1]===block&&r[2]===date&&r[3]===concept).slice(4);
 assert.deepEqual(value("RESUMEN","Cobros registrados por fecha de pago"),["","280,51"]);
 assert.deepEqual(value("RESUMEN","Gastos pagados por fecha de pago"),["","29,00"]);
 assert.deepEqual(value("RESUMEN","Balance de tesorería registrado"),["","251,51"]);
 assert.deepEqual(value("RESUMEN","Gastos del mes pendientes"),["","30,00"]);
 assert.deepEqual(value("COBROS POR MÉTODO","Tarjeta"),["1","100,01"]);
 assert.deepEqual(value("COBROS DIARIOS","Tarjeta","2026-12-01"),["","100,01"]);
 assert.deepEqual(value("GASTOS PAGADOS POR CATEGORÍA","Material fungible"),["","29,00"]);
 assert.deepEqual(value("FRATERNIDAD","Retención IRPF de facturas cobradas"),["","28,50"]);
 assert.deepEqual(value("ACTIVIDAD POR FECHA DE CITA","Realizadas pendientes de pago"),["1","19,00"]);
 assert.deepEqual(value("REVISIÓN","Gastos anulados"),["1",""]);
 assert.deepEqual(value("SOFTPAY","Comisión estimada (no restada del balance)"),["","0,95"]);
 assert.doesNotMatch(csv,/SECRET|HYPERLINK|PRIVADO|DIAGNOSTICO|REFERENCIA/);
 assert.match(csv,/no sumar todos entre sí/);
});
test("negative balances retain their sign and numeric decimal format",()=>{
 const s=setup();
 s.run("datosGastosAMR.balance=-123");
 const line=rows(s.run("balanceCsvAMR(datosGastosAMR)")).find(r=>r[3]==="Balance de tesorería registrado");
 assert.equal(line[5],"-1,23");
});
test("download works for authorized roles only; no stale month or pending operations",()=>{
 const s=setup();
 s.ctx.descargarBalanceCsvAMR();
 assert.deepEqual(s.saved,["AMR-balance-2026-12.csv"]);
 assert.equal(s.blobs[0].type,"text/csv;charset=utf-8");
 assert.match(s.els.amrGastoAviso.textContent,/mes completo/);
 s.els.amrGastoMes.value="2026-11";s.ctx.descargarBalanceCsvAMR();
 s.els.amrGastoMes.value="2026-12";
 s.run("cargandoGastosAMR=true");s.ctx.descargarBalanceCsvAMR();
 s.run("cargandoGastosAMR=false;escribiendoGastoAMR=true");s.ctx.descargarBalanceCsvAMR();
 s.run('escribiendoGastoAMR=false;usuarioClinica.rol="recepcion"');s.ctx.descargarBalanceCsvAMR();
 s.run('usuarioClinica.rol="supervisor"');s.ctx.descargarBalanceCsvAMR();
 assert.equal(s.saved.length,2);
});
test("invalid amounts stop download instead of returning misleading totals",()=>{
 const s=setup();s.run("datosGastosAMR.balance=NaN");s.ctx.descargarBalanceCsvAMR();
 assert.equal(s.saved.length,0);assert.match(s.els.amrGastoAviso.textContent,/No se pudo generar/);
});
