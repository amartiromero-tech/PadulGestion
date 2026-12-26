const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const id="rm-12345678-1234-4234-9234-123456789012.jpg",photo=()=>new Blob([Uint8Array.from([255,216,255,1,2,3,4,5,6,7,8,9])],{type:"image/jpeg"});
function setup(role="admin"){
 const els={},calls=[],downloads=[],revoked=[],alerts=[],rows=new Map(),storage=new Map();let delay=null,dbError=false,storageError=false,choose=true,serial=0;
 const el=(tag="div")=>({tagName:tag.toUpperCase(),value:"",textContent:"",style:{},hidden:false,disabled:false,children:[],append(...x){this.children.push(...x);for(const n of x)if(n.id)els[n.id]=n},replaceChildren(...x){this.children=x},addEventListener(){},setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},remove(){if(this.id)delete els[this.id]},click(){downloads.push(this.download)},set innerHTML(v){this._html=v;for(const m of v.matchAll(/id="([^"]+)"/g))els[m[1]]=el()},get innerHTML(){return this._html||""}});
 const slot=el(),panel={querySelector:q=>q==="#amrVolanteMutuaSlot"?slot:null};const card=el(),field=els.pacienteId=el();field.value=7;field.closest=()=>card;
 const client={from(table){
  assert.equal(table,"anamnesis_paciente");
  const c={table,filters:[],op:"read"};let q={select(v){c.select=v;return q},eq(k,v){c.filters.push([k,v]);return q},insert(d){c.op="insert";c.data=d;return q},update(d){c.op="update";c.data=d;return q},maybeSingle(){return q.single()},async single(){
   calls.push(c);if(delay)await delay;if(dbError)return {error:{message:"offline"}};
   if(c.op==="insert"){const key=c.data.clinica_id+"/"+c.data.paciente_id;if(rows.has(key))return {error:{code:"23505"}};const row={...c.data,revision:1};rows.set(key,row);return {data:{...row}}}
   const r=[...rows.values()].find(x=>c.filters.every(([k,v])=>x[k]===v));
   if(c.op==="read")return {data:r?{...r}:null};
   if(!r)return {error:{code:"PGRST116"}};
   Object.assign(r,c.data,{revision:r.revision+1});return {data:{...r}};
  }};return q;
 },storage:{from(bucket){assert.equal(bucket,"amr-pruebas-paciente");return {
   async list(folder,opts){calls.push({op:"list",folder,opts});if(delay)await delay;return {data:[...storage.entries()].filter(([k])=>k.startsWith(folder+"/")).map(([k,v])=>({id:k,name:k.split("/").at(-1),created_at:"2026-12-26",metadata:{size:v.size}})).slice(opts.offset,opts.offset+opts.limit)}},
   async upload(path,file,opts){calls.push({op:"upload",path,opts});if(delay)await delay;if(storage.has(path))return {error:{message:"Duplicate"}};storage.set(path,file);return storageError?{error:{message:"lost response"}}:{data:{path}}},
   async download(path){calls.push({op:"download",path});if(delay)await delay;return {data:storage.get(path)}}
  }}}};
 const ctx={console,document:{addEventListener(){},getElementById:id=>els[id]||null,body:{appendChild(){}},createElement:tag=>el(tag)},pacienteId:field,window:{},localStorage:{getItem:()=>null},supabase:{createClient:()=>client},Blob,URL:{createObjectURL:()=>"blob:fiction-"+(++serial),revokeObjectURL:v=>revoked.push(v)},setTimeout:fn=>fn(),crypto:{randomUUID:()=>"12345678-1234-4234-9234-123456789012"},alert:m=>alerts.push(m),confirm:()=>choose};
 vm.createContext(ctx);vm.runInContext(source,ctx);const run=code=>vm.runInContext(code,ctx);
 run(`hoyCierreAMR=()=>"2026-12-26";clinicaActiva={id:3,nombre:"AMR Clínica ficticia"};usuarioClinica={rol:"${role}",activo:true};pacientes=[{id:7,clinica_id:3,nombre:"María Muñoz (Demo)",tipo_paciente:"fraternidad"},{id:8,clinica_id:3,nombre:"Demo dos"}];tratamientosMutua=[{id:11,clinica_id:3,paciente_id:7,expediente:"EXP-123",estado:"alta",fecha_alta:"2026-12-26"},{id:12,clinica_id:3,paciente_id:7,expediente:"EXP-456",estado:"activo"}];mutuaSeleccionada=11`);
 return {ctx,run,els,calls,rows,storage,downloads,revoked,alerts,open:async ()=>{ctx.montarVolanteMutuaAMR(panel,run("mutuaSeleccion()"));await new Promise(r=>setImmediate(r));return run("volanteMutuaAMR")},delay:v=>delay=v,dbError:v=>dbError=v,storageError:v=>storageError=v,choose:v=>choose=v,select:id=>field.value=id};
}

const volante=(tid,ext="jpg")=>`volante-${tid}-12345678-1234-4234-9234-123456789012.${ext}`;
const pdfFile=()=>new Blob(["%PDF-1.4\n"],{type:"application/pdf"});
test("volantes privados: expediente exacto, PDF, foto, descargas y sin sobrescritura",async()=>{
 const x=setup();x.storage.set("3/7/"+volante(12),photo());x.storage.set("3/7/"+id,photo());
 const s=await x.open();assert.equal(s.archivos.length,0);
 s.input.files=[pdfFile()];await x.ctx.subirVolanteMutuaAMR(s);
 assert.ok(x.storage.has("3/7/"+volante(11,"pdf")));assert.equal(s.archivos.length,1);
 const r=x.calls.find(z=>z.op==="upload");assert.equal(r.opts.upsert,false);assert.equal(r.opts.cacheControl,"0");
 await x.ctx.abrirVolanteMutuaAMR(s,volante(11,"pdf"),false);assert.equal(x.downloads.length,1);
 const n=x.calls.length;await x.ctx.abrirVolanteMutuaAMR(s,volante(12),false);assert.equal(x.calls.length,n);
 x.run("mutuaSeleccionada=12");const b=await x.open();assert.equal(b.archivos.length,1);assert.equal(b.archivos[0].name,volante(12));
 await x.ctx.abrirVolanteMutuaAMR(b,volante(12),true);assert.match(b.imagen.src,/^blob:/);assert.equal(b.imagen.hidden,false);
});
test("roles: recepción no accede; supervisor solo consulta; fisio adjunta",async()=>{
 for(const r of ["recepcion","supervisor","fisio"]){const x=setup(r);const s=await x.open();if(r==="recepcion"){assert.equal(s,null);assert.equal(x.calls.length,0);continue}
 s.input.files=[photo()];await x.ctx.subirVolanteMutuaAMR(s);assert.equal(x.storage.size,r==="fisio"?1:0);}
});
test("subida no válida rechazada; respuesta perdida no duplica; expediente cambia y descarta resultados",async()=>{
 const x=setup();const s=await x.open();for(const f of [new Blob(["mal"],{type:"application/pdf"}),new Blob(["<svg/>"],{type:"image/svg+xml"}),new Blob([new Uint8Array(6291457)],{type:"application/pdf"})]){
 s.input.files=[f];await x.ctx.subirVolanteMutuaAMR(s);assert.equal(x.storage.size,0);}
 x.storageError(true);s.input.files=[photo()];await x.ctx.subirVolanteMutuaAMR(s);assert.equal(x.storage.size,1);assert.match(s.aviso.textContent,/guardado/);
 let release;x.delay(new Promise(r=>release=r));const pending=x.ctx.abrirVolanteMutuaAMR(s,volante(11),true);x.run("mutuaSeleccionada=12");x.delay(null);const b=await x.open();release();await pending;assert.equal(b.imagen.hidden,true);assert.equal(x.downloads.length,0);
});
test("hoja A4: solo fechas realizadas, orden cronológico, sin duplicados ni cruce de expediente",()=>{
 const x=setup(),t=x.run("tratamientosMutua[0]"),p=x.run("pacientes[0]");
 const f=(id,fecha,estado="Realizada")=>({id,clinica_id:3,paciente_id:7,tratamiento_mutua_id:11,fecha,hora:"09:00",estado});
 const data=x.ctx.prepararHojaMutuaAMR(t,p,[f(1,"2026-12-24"),f(2,"2026-12-22"),f(3,"2026-12-23","Cancelada"),f(4,"2026-12-25","Confirmada")],3,"AMR Clínica");
 assert.equal(data.sesiones.map(c=>c.fecha).join(","),"2026-12-22,2026-12-24");
 assert.throws(()=>x.ctx.prepararHojaMutuaAMR({...t,estado:"activo"},p,[f(1,"2026-12-24")],3,"AMR"));
 assert.throws(()=>x.ctx.prepararHojaMutuaAMR(t,p,[f(1,"2026-12-27")],3,"AMR"));
 assert.throws(()=>x.ctx.prepararHojaMutuaAMR(t,p,[f(1,"2026-12-24"),f(1,"2026-12-24")],3,"AMR"));
 assert.throws(()=>x.ctx.prepararHojaMutuaAMR(t,p,[{...f(1,"2026-12-24"),tratamiento_mutua_id:12}],3,"AMR"));
 for(const n of [10,24,48,49,100]){
  const r={...data,sesiones:Array.from({length:n},(_,i)=>f(i+1,`2026-12-${String(1+i%26).padStart(2,"0")}`))};
  const b=Buffer.from(x.ctx.pdfHojaMutuaAMR(r)),txt=b.toString("latin1");
  assert.match(txt,new RegExp("/Count "+Math.ceil(n/48)+" "));
  assert.equal((txt.match(/\(\d{2}\/12\/2026\) Tj/g)||[]).length,n);
  if(process.env.AMR_PDF_PREVIEW)fs.writeFileSync("/tmp/amr-hoja-"+n+".pdf",b);
 }
});
