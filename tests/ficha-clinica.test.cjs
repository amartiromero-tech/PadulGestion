const {test}=require("node:test");
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const doc=(id,pid,more={})=>({id,clinica_id:3,paciente_id:pid,fecha:"2026-12-20",...more});
function setup(role="admin"){
 const trace=[],alerts=[],root={children:[]},state={delay:null,error:null,foreign:false,confirm:true};
 const walk=e=>[e,...(e.children||[]).flatMap(walk)],find=id=>walk(root).find(e=>e.id===id)||null;
 const el=tag=>({tagName:tag.toUpperCase(),children:[],style:{},textContent:"",value:"",append(...es){this.children.push(...es)},replaceChildren(...es){this.children=es;this.textContent=""},remove(){for(const p of walk(root))p.children=p.children.filter(c=>c!==this)},addEventListener(){},getAttribute(){return ""},set innerHTML(x){throw Error("Unexpected HTML parsing")},get innerHTML(){return ""}});
 const fields={};for(const id of ["pacienteId","histPaciente","histMotivo","histExploracion","histDiagnostico","histObjetivos","histEjercicios","nuevaEvolucion","legalPaciente","legalTipo","legalAcepta","legalNotas"]){const e=el("input");e.id=id;fields[id]=e;root.children.push(e)}
 const card=el("div");root.children.push(card);fields.pacienteId.closest=()=>card;fields.pacienteId.value="7";fields.histPaciente.value="7";fields.legalPaciente.value="8";fields.legalTipo.value="rgpd";
 const rows={
  historias_clinicas:[doc(20,7,{motivo:"Dolor ficticio",exploracion:"Exploración ficticia",evoluciones:[{fecha:"2026-12-23",texto:"<img src=x onerror=alert(1)>"}]}),doc(21,8,{motivo:"Segundo paciente",evoluciones:[]})],
  consentimientos:[doc(10,7,{tipo:"rgpd",aceptado:true,firma:"data:image/png;base64,AAAA",notas:"Observación ficticia"}),doc(11,7,{tipo:"fisio",aceptado:false,firma:"javascript:alert(1)"}),doc(12,8,{tipo:"rgpd",aceptado:true,notas:"Otro paciente"}),{...doc(13,7,{tipo:"rgpd"}),clinica_id:4}],
  firmas_sesiones:[doc(30,7,{confirmado:true,hora:"12:00",firma:"data:image/png;base64,BBBB"})]
 };
 const client={from(table){
  const c={table,filters:[],op:"read"};trace.push(c);let q;
  async function result(single){
   if(state.delay)await state.delay;
   if(state.error===table)return {error:{message:"offline"}};
   let data=rows[table].filter(r=>c.filters.every(([k,v])=>String(r[k])===String(v))&&(c.gt==null||r.id>c.gt)).sort((a,b)=>a.id-b.id);
   if(state.foreign&&data.length)data=data.map(d=>({...d,paciente_id:99}));
   if(c.limit)data=data.slice(0,c.limit);
   return {data:single?(data[0]||null):data};
  }
  q={select(cols){c.cols=cols;return q},eq(k,v){c.filters.push([k,v]);return q},gt(k,v){assert.equal(k,"id");c.gt=v;return q},order(k,opts){assert.equal(k,"id");assert.equal(opts.ascending,true);return q},limit(v){c.limit=v;return result(false)},maybeSingle(){return result(true)},single(){return result(true)}};
  return q;
 }};
 const ctx={console,document:{addEventListener(){},getElementById:find,createElement:el,querySelectorAll:()=>[]},window:{},localStorage:{getItem:()=>null},supabase:{createClient:()=>client},alert:m=>alerts.push(m),confirm:()=>state.confirm,...fields};
 vm.createContext(ctx);vm.runInContext(source,ctx);const run=code=>vm.runInContext(code,ctx);
 run(`clinicaActiva={id:3};usuarioClinica={rol:"${role}",activo:true};pacientes=[{id:7,nombre:"Demo Uno"},{id:8,nombre:"Demo Dos"}]`);
 ctx.showSection=(id)=>state.section=id;ctx.loadHistoriaToForm=()=>state.historyLoaded=ctx.histPaciente.value;ctx.renderLegalDoc=()=>state.legalLoaded=ctx.legalTipo.value;ctx.renderLegalHistory=()=>{};ctx.hayBorradorDocsAMR=()=>!!state.draft;ctx.clearFirma=()=>state.cleared=true;
 const text=k=>walk(find(k)||{children:[]}).map(x=>x.textContent).join(" ");
 const button=(k,label)=>walk(find(k)).find(e=>e.tagName==="BUTTON"&&e.textContent===label);
 return {ctx,run,trace,state,rows,find,text,button,walk,alerts,open:(id=7)=>{fields.pacienteId.value=String(id);return ctx.abrirFichaClinicaAMR(id)}};
}
test("history, evolutions, legal records and session signatures appear in the selected patient card",async()=>{
 const s=setup();await s.open();
 assert.match(s.text("amrFichaHistoriaContenido"),/Dolor ficticio/);assert.match(s.text("amrFichaHistoriaContenido"),/<img src=x onerror=alert\(1\)>/);
 assert.equal(s.walk(s.find("amrFichaHistoriaContenido")).some(e=>e.tagName==="IMG"),false);
 assert.match(s.text("amrFichaLegalContenido"),/Protección de datos RGPD/);assert.match(s.text("amrFichaLegalContenido"),/Consentimiento informado de fisioterapia/);assert.match(s.text("amrFichaLegalContenido"),/Firma de sesión/);
 assert.match(s.text("amrFichaLegalTitulo"),/3 vigentes/);assert.equal(s.trace.every(c=>c.filters.some(([k,v])=>k==="clinica_id"&&v===3)&&c.filters.some(([k,v])=>k==="paciente_id"&&v===7)),true);
 assert.equal(s.trace.filter(c=>c.table!=="historias_clinicas").every(c=>!c.cols.split(",").includes("firma")),true);
 await s.open(8);assert.match(s.text("amrFichaHistoriaContenido"),/Segundo paciente/);assert.doesNotMatch(s.text("amrFichaHistoriaContenido"),/Dolor ficticio/);assert.match(s.text("amrFichaLegalTitulo"),/1 vigente/);
});
test("private signature detail is scoped to the exact clinic, patient and document; unsafe image URLs not rendered",async()=>{
 const s=setup();await s.open();const docs=s.run("fichaClinicaAMR.docs");
 await s.ctx.verDocumentoFichaAMR(s.run("fichaClinicaAMR"),docs.find(d=>d.id===10));
 assert.match(s.text("amrFichaDocumentoVista"),/Observación ficticia/);assert.equal(s.walk(s.find("amrFichaDocumentoVista")).find(e=>e.tagName==="IMG").src,"data:image/png;base64,AAAA");
 const req=s.trace.at(-1);assert.deepEqual(req.filters,[["clinica_id",3],["paciente_id",7],["id",10]]);
 await s.ctx.verDocumentoFichaAMR(s.run("fichaClinicaAMR"),docs.find(d=>d.id===11));assert.equal(s.walk(s.find("amrFichaDocumentoVista")).some(e=>e.tagName==="IMG"),false);
 await s.open(8);assert.doesNotMatch(s.text("amrFichaClinica"),/Observación ficticia/);
});
test("reception never requests clinical records; supervisor sees records but cannot open editing or signature actions",async()=>{
 const r=setup("recepcion");await r.open();assert.equal(r.trace.length,0);assert.equal(r.find("amrFichaClinica"),null);
 const s=setup("supervisor");await s.open();assert.match(s.text("amrFichaHistoriaContenido"),/Dolor ficticio/);assert.equal(s.button("amrFichaHistoriaContenido","Editar historia / añadir evolución"),undefined);assert.equal(s.button("amrFichaLegalContenido","Firmar sesión"),undefined);
 const f=setup("fisio");await f.open();assert.ok(f.button("amrFichaLegalContenido","Firmar sesión"));
});
test("navigation opens the exact patient in existing modules; never silently discards a signature or clinical draft",async()=>{
 const s=setup();await s.open();
 s.state.draft=true;s.state.confirm=false;s.button("amrFichaLegalContenido","Firmar consentimiento").onclick();assert.equal(s.ctx.legalPaciente.value,"8");assert.equal(s.state.cleared,undefined);
 s.state.confirm=true;s.button("amrFichaLegalContenido","Firmar consentimiento").onclick();assert.equal(s.ctx.legalPaciente.value,"7");assert.equal(s.ctx.legalTipo.value,"fisio");assert.equal(s.state.section,"legal");assert.equal(s.state.cleared,true);
 s.ctx.nuevaEvolucion.value="Borrador";s.state.confirm=false;s.button("amrFichaHistoriaContenido","Editar historia / añadir evolución").onclick();assert.equal(s.ctx.nuevaEvolucion.value,"Borrador");
 s.state.confirm=true;s.button("amrFichaHistoriaContenido","Editar historia / añadir evolución").onclick();assert.equal(s.state.historyLoaded,"7");assert.equal(s.ctx.nuevaEvolucion.value,"");
});
test("late reads, late signature preview and logout cannot show another patient's information",async()=>{
 const s=setup();let release;s.state.delay=new Promise(r=>release=r);const p=s.open(7);s.state.delay=null;await s.open(8);release();await p;assert.match(s.text("amrFichaHistoriaContenido"),/Segundo paciente/);
 await s.open(7);s.state.delay=new Promise(r=>release=r);const d=s.ctx.verDocumentoFichaAMR(s.run("fichaClinicaAMR"),s.run("fichaClinicaAMR.docs.find(d=>d.id===10)"));s.state.delay=null;await s.open(8);release();await d;assert.doesNotMatch(s.text("amrFichaClinica"),/Observación ficticia/);
 s.state.delay=new Promise(r=>release=r);const q=s.open(7);s.run("accessEpoch++;limpiarFichaClinicaAMR(true);clinicaActiva=null;usuarioClinica=null");release();await q;assert.equal(s.find("amrFichaClinica"),null);
});
test("paging beyond request limits; failure or wrong patient response is not mistaken for an empty record",async()=>{
 const s=setup();for(let i=100;i<420;i++)s.rows.firmas_sesiones.push(doc(i,7,{confirmado:true}));await s.open();assert.match(s.text("amrFichaLegalTitulo"),/323 vigentes/);assert.ok(s.trace.filter(c=>c.table==="firmas_sesiones").length>=3);
 s.state.error="historias_clinicas";await s.open();assert.match(s.text("amrFichaHistoriaContenido"),/No se pudo consultar/);
 s.state.error=null;s.state.foreign=true;await s.open();assert.match(s.text("amrFichaHistoriaContenido"),/No se pudo consultar/);assert.match(s.text("amrFichaLegalContenido"),/No se pudieron consultar/);
});
test("return navigation keeps the same patient and refuses to discard pending work without confirmation",async()=>{
 const s=setup();await s.open();s.ctx.histPaciente.value="7";s.ctx.nuevaEvolucion.value="Borrador";
 s.state.confirm=false;s.ctx.volverFichaClinicaAMR(7,"Historia");assert.equal(s.state.section,undefined);assert.equal(s.ctx.nuevaEvolucion.value,"Borrador");
 s.state.confirm=true;s.ctx.volverFichaClinicaAMR(7,"Historia");assert.equal(s.state.section,"pacientes");assert.equal(s.ctx.pacienteId.value,"7");assert.equal(s.ctx.nuevaEvolucion.value,"");
 s.ctx.histPaciente.value="8";s.state.section="historia";s.ctx.volverFichaClinicaAMR(7,"Historia");assert.equal(s.state.section,"historia");assert.match(s.alerts.at(-1),/selección ha cambiado/);
});

test("anulados no cuentan como vigentes; original permanece consultable; solo administrador anula",async()=>{
 const s=setup();s.rows.consentimientos[0].anulado_at="2026-12-27T09:00:00Z";s.rows.consentimientos[0].anulado_motivo="Duplicado";
 await s.open();assert.match(s.text("amrFichaLegalTitulo"),/2 vigentes/);assert.match(s.text("amrFichaLegalContenido"),/Anulados/);assert.match(s.text("amrFichaLegalContenido"),/Duplicado/);
 const f=setup("fisio");await f.open();assert.equal(f.button("amrFichaLegalContenido","Anular documento erróneo"),undefined);
 assert.ok(s.button("amrFichaLegalContenido","Anular documento erróneo"));
});


test("admin gets real delete action for legal records, other roles do not",async()=>{const a=setup();await a.open();assert.ok(a.button("amrFichaLegalContenido","Eliminar documento"));for(const role of ["fisio","supervisor"]){const b=setup(role);await b.open();assert.equal(b.button("amrFichaLegalContenido","Eliminar documento"),undefined)}});
