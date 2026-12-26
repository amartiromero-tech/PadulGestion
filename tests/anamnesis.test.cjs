const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const id="rm-12345678-1234-4234-9234-123456789012.jpg",photo=()=>new Blob([Uint8Array.from([255,216,255,1,2,3,4,5,6,7,8,9])],{type:"image/jpeg"});
function setup(role="admin"){
 const els={},calls=[],downloads=[],revoked=[],alerts=[],rows=new Map(),storage=new Map();let delay=null,dbError=false,storageError=false,choose=true,serial=0;
 const el=(tag="div")=>({tagName:tag.toUpperCase(),value:"",textContent:"",style:{},hidden:false,disabled:false,children:[],append(...x){this.children.push(...x);for(const n of x)if(n.id)els[n.id]=n},replaceChildren(...x){this.children=x},addEventListener(){},removeAttribute(k){delete this[k]},remove(){if(this.id)delete els[this.id]},click(){downloads.push(this.download)},set innerHTML(v){this._html=v;for(const m of v.matchAll(/id="([^"]+)"/g))els[m[1]]=el()},get innerHTML(){return this._html||""}});
 const card=el(),field=els.pacienteId=el();field.value=7;field.closest=()=>card;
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
 run(`hoyCierreAMR=()=>"2026-12-26";clinicaActiva={id:3};usuarioClinica={rol:"${role}",activo:true};pacientes=[{id:7,nombre:"Demo"},{id:8,nombre:"Demo dos"}]`);
 return {ctx,run,els,calls,rows,storage,downloads,revoked,alerts,open:()=>ctx.abrirAnamnesisAMR(field.value),delay:v=>delay=v,dbError:v=>dbError=v,storageError:v=>storageError=v,choose:v=>choose=v,select:id=>field.value=id};
}
test("birth date validation and birthday calculation",()=>{
 const s=setup();assert.equal(s.ctx.edadAnamnesisAMR("1980-12-27"),45);assert.equal(s.ctx.edadAnamnesisAMR("1980-12-26"),46);assert.equal(s.ctx.edadAnamnesisAMR("2026-12-26"),0);assert.equal(s.ctx.edadAnamnesisAMR(null),null);
 for(const d of ["2026-02-29","2027-01-01","1899-12-31","2026-13-01","not a date"])assert.throws(()=>s.ctx.edadAnamnesisAMR(d));
});
test("new anamnesis and edit are scoped to saved patient, preserve all other patients, and show age",async()=>{
 const s=setup();await s.open();s.els.amrAnamNacimiento.value="1980-12-27";s.els.amrAnamAntecedentes.value="Antecedentes ficticios";s.els.amrAnamDeporte.value="Pádel, 2/semana";s.els.amrAnamPruebas.value="RM ficticia";s.ctx.actualizarEdadAnamnesisAMR();assert.match(s.els.amrAnamEdad.textContent,/45 años/);await s.ctx.guardarAnamnesisAMR();
 assert.equal(s.rows.get("3/7").pruebas_complementarias,"RM ficticia");assert.equal(s.rows.get("3/7").revision,1);
 s.els.amrAnamDeporte.value="Caminar";await s.ctx.guardarAnamnesisAMR();
 assert.equal(s.rows.get("3/7").revision,2);assert.equal(s.rows.get("3/7").actividad_deportiva,"Caminar");
 const write=s.calls.filter(c=>c.op==="update")[0];assert.ok(write.filters.some(([k,v])=>k==="revision"&&v===1));assert.ok(write.filters.some(([k,v])=>k==="clinica_id"&&v===3));
 s.select(8);await s.open();assert.equal(s.els.amrAnamAntecedentes.value,"");s.els.amrAnamAntecedentes.value="Otro registro";await s.ctx.guardarAnamnesisAMR();assert.equal(s.rows.size,2);assert.equal(s.rows.get("3/7").antecedentes,"Antecedentes ficticios");
});
test("stale revision, failed reads, and unsaved patient cannot overwrite clinical data",async()=>{
 const s=setup();await s.open();s.els.amrAnamAntecedentes.value="Original";await s.ctx.guardarAnamnesisAMR();s.rows.get("3/7").revision++;s.rows.get("3/7").antecedentes="Otro dispositivo";s.els.amrAnamAntecedentes.value="Borrador";await s.ctx.guardarAnamnesisAMR();
 assert.equal(s.rows.get("3/7").antecedentes,"Otro dispositivo");assert.equal(s.els.amrAnamAntecedentes.value,"Borrador");assert.match(s.els.amrAnamAviso.textContent,/No se pudo confirmar/);s.choose(false);assert.equal(s.ctx.puedeCambiarAnamnesisAMR(),false);
 s.dbError(true);await s.open();assert.equal(s.els.amrAnamGuardar.disabled,true);const n=s.calls.length;await s.ctx.guardarAnamnesisAMR();assert.equal(s.calls.length,n);
 s.select("");await s.open();await s.ctx.guardarAnamnesisAMR();assert.equal(s.calls.length,n);
});
test("reception never reads anamnesis or storage; supervisor cannot write; physio can write",async()=>{
 for(const r of ["recepcion","supervisor","fisio"]){
  const s=setup(r);await s.open();if(r==="recepcion"){assert.equal(s.calls.length,0);assert.equal(s.els.amrAnamPanel,undefined);continue}
  s.els.amrAnamAntecedentes.value="Ficticio";s.els.amrAnamArchivo.files=[photo()];s.els.amrAnamTipo.value="rm";await s.ctx.guardarAnamnesisAMR();await s.ctx.subirPruebaAMR();
  assert.equal(s.rows.size,r==="fisio"?1:0);assert.equal(s.storage.size,r==="fisio"?1:0);
 }
});
test("private photo upload, preview, download and patient isolation; no public links or original filenames",async()=>{
 const s=setup();await s.open();s.els.amrAnamTipo.value="rm";s.els.amrAnamArchivo.files=[photo()];await s.ctx.subirPruebaAMR();
 assert.deepEqual([...s.storage.keys()],["3/7/"+id]);const req=s.calls.find(c=>c.op==="upload");assert.equal(req.opts.upsert,false);assert.equal(req.opts.cacheControl,"0");
 await s.ctx.abrirPruebaAMR(id,true);assert.match(s.els.amrAnamImagen.src,/^blob:/);assert.equal(s.els.amrAnamImagen.hidden,false);
 await s.ctx.abrirPruebaAMR(id,false);assert.equal(s.downloads.length,1);assert.ok(s.revoked.length>=2);
 s.select(8);await s.open();assert.equal(s.els.amrAnamImagen.hidden,true);assert.equal(s.run("fichaAnamnesisAMR.archivos.length"),0);
 const n=s.calls.length;await s.ctx.abrirPruebaAMR(id,false);assert.equal(s.calls.length,n);
});
test("file signature, size, allowed formats; SVG and disguised executable rejected before upload",async()=>{
 const s=setup();await s.open();s.els.amrAnamTipo.value="rm";
 for(const file of [new Blob(["<svg/>"],{type:"image/svg+xml"}),new Blob(["not a JPEG"],{type:"image/jpeg"}),new Blob([new Uint8Array(6291457)],{type:"application/pdf"})]){
  s.els.amrAnamArchivo.files=[file];await s.ctx.subirPruebaAMR();assert.equal(s.calls.filter(c=>c.op==="upload").length,0);
 }
 const pdf=new Blob(["%PDF-1.4\n"],{type:"application/pdf"});s.els.amrAnamArchivo.files=[pdf];await s.ctx.subirPruebaAMR();assert.ok([...s.storage.keys()][0].endsWith(".pdf"));
});
test("ambiguous upload response is confirmed using same object, without duplicate upload",async()=>{
 const s=setup();await s.open();s.storageError(true);s.els.amrAnamTipo.value="rm";s.els.amrAnamArchivo.files=[photo()];await s.ctx.subirPruebaAMR();
 assert.equal(s.storage.size,1);assert.equal(s.calls.filter(c=>c.op==="upload").length,1);assert.match(s.els.amrAnamArchivoAviso.textContent,/adjuntado correctamente/);
});
test("late read after switching patient and late preview after logout cannot leak into new session",async()=>{
 const s=setup();let release;s.delay(new Promise(r=>release=r));
 const pending=s.open();s.select(8);s.delay(null);await s.open();release();await pending;assert.equal(s.run("fichaAnamnesisAMR.pid"),8);
 s.storage.set("3/8/"+id,photo());await s.open();s.delay(new Promise(r=>release=r));const view=s.ctx.abrirPruebaAMR(id,true);s.run("accessEpoch++;limpiarAnamnesisAMR(true);clinicaActiva=null;usuarioClinica=null");release();await view;
 assert.equal(s.run("fichaAnamnesisAMR"),null);assert.equal(s.els.amrAnamImagen.hidden,true);assert.equal(s.downloads.length,0);
});
