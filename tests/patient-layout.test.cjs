const {test}=require("node:test");
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
function setup(role="admin"){
 const trace=[],alerts=[],confirmations=[];let accept=true;
 const walk=e=>[e,...e.children.flatMap(walk)],root=make("body"),head=make("head");
 function make(tag,id=""){
  const n={tagName:tag.toUpperCase(),id,children:[],dataset:{},attrs:{},style:{},hidden:false,value:"",textContent:"",className:"",parentElement:null,
  append(...es){for(const e of es)this.insertBefore(e,null)},
  insertBefore(e,before){if(e.parentElement)e.parentElement.children=e.parentElement.children.filter(x=>x!==e);const i=before?this.children.indexOf(before):this.children.length;assert.ok(i>=0);this.children.splice(i,0,e);e.parentElement=this},
  after(e){this.parentElement.insertBefore(e,this.parentElement.children[this.parentElement.children.indexOf(this)+1]||null)},
  closest(q){for(let e=this;e;e=e.parentElement)if(q===".card"&&e.className.split(" ").includes("card"))return e;return null},
  querySelector(q){return q==='button[onclick="newPaciente()"]'?walk(this).find(e=>e.attrs.onclick==="newPaciente()")||null:null},
  querySelectorAll(q){return walk(this).filter(e=>q==="button"?e.tagName==="BUTTON":q==="[data-paciente-ficha]"?e.dataset.pacienteFicha!==undefined:false)},
  setAttribute(k,v){this.attrs[k]=String(v)},getAttribute(k){return this.attrs[k]??null},scrollIntoView(){trace.push(["scroll",this.id])},getBoundingClientRect(){return {top:0}},addEventListener(){},
  set innerHTML(v){this.html=v;if(this.id==="pacientesList"){this.children=[];for(const m of v.matchAll(/data-paciente-ficha="(\d+)" aria-pressed="(true|false)"/g)){const b=make("button");b.dataset.pacienteFicha=m[1];b.attrs["aria-pressed"]=m[2];this.append(b)}}},get innerHTML(){return this.html||""}};
  return n;
 }
 const get=id=>[...walk(root),...walk(head)].find(e=>e.id===id)||null;
 const sec=make("section","pacientes"),grid=make("div"),ficha=make("div"),lateral=make("div"),title=make("h2","pacienteFormTitulo"),form=make("div"),alta=make("button"),buscar=make("input","buscarPaciente"),lista=make("div","pacientesList");
 ficha.className=lateral.className="card";alta.attrs.onclick="newPaciente()";root.append(sec);sec.append(grid);grid.append(ficha,lateral);ficha.append(title,form);lateral.append(make("h2"),buscar,lista);
 for(const id of ["pacienteId","pacNombre","pacTelefono","pacNif","pacDireccion","pacNotas","amrTipoPaciente"]){form.append(make("input",id))}form.append(alta);
 const ids=["amrSesionesPanel","amrAnamPanel","amrFichaHistoria","amrFichaLegal","amrMutuaPanel"];
 for(const id of ids){const e=make(id==="amrMutuaPanel"?"div":"details",id);ficha.append(e);e.hidden=true}
 const ctx={document:{head,addEventListener(){},getElementById:get,createElement:make},window:{innerHeight:900},localStorage:{getItem:()=>null},supabase:{createClient:()=>({})},console,alert:m=>alerts.push(m),confirm:m=>{confirmations.push(m);return accept},buscarPaciente:buscar,pacientesList:lista};
 for(const id of ["pacienteId","pacNombre","pacTelefono","pacNif","pacDireccion","pacNotas"])ctx[id]=get(id);
 vm.createContext(ctx);vm.runInContext(source,ctx);const run=code=>vm.runInContext(code,ctx);
 run(`clinicaActiva={id:3};usuarioClinica={rol:"${role}",activo:true};pacientes=[{id:7,nombre:"Álvaro Demo",telefono:"600000001",nif:"X123",tipo_paciente:"privado"},{id:8,nombre:"<Demo B>",telefono:"600000002",tipo_paciente:"fraternidad"}]`);
 ctx.initMutuaUI=()=>{};ctx.renderMutuaPaciente=()=>{get("amrMutuaPanel").hidden=get("amrTipoPaciente").value!=="fraternidad"};
 ctx.renderSesionesPaciente=id=>{get("amrSesionesPanel").hidden=!id||role==="recepcion";trace.push(["sesiones",id])};
 ctx.abrirAnamnesisAMR=id=>{get("amrAnamPanel").hidden=role==="recepcion";trace.push(["anamnesis",id])};
 ctx.abrirFichaClinicaAMR=id=>{get("amrFichaHistoria").hidden=get("amrFichaLegal").hidden=role==="recepcion";trace.push(["historia",id])};
 ctx.limpiarAnamnesisAMR=()=>{get("amrAnamPanel").hidden=true};
 ctx.limpiarFichaClinicaAMR=()=>{get("amrFichaHistoria").hidden=get("amrFichaLegal").hidden=true};
 return {ctx,run,get,grid,ficha,lateral,alta,lista,buscar,title,form,head,trace,alerts,confirmations,choose:v=>accept=v};
}
test("existing cards move once: searchable directory on left and all existing patient fields and panels on right",()=>{
 const s=setup();s.ctx.renderPacientes();assert.deepEqual(s.grid.children.map(e=>e.id),["amrPacientesListado","amrPacienteFicha"]);
 assert.equal(s.ficha.children.includes(s.form),true);assert.equal(s.get("amrAnamPanel").parentElement,s.ficha);
 assert.equal(s.get("amrFichaLegal").parentElement,s.ficha);assert.equal(s.alta.parentElement,s.lateral);
 assert.match(s.get("amrEstiloDistribucionPacientes").textContent,/grid-template-columns:minmax\(235px,310px\) minmax\(0,1fr\)/);
 assert.match(s.get("amrEstiloDistribucionPacientes").textContent,/@media\(max-width:780px\)/);
 s.ctx.renderPacientes();assert.equal(s.head.children.length,1);assert.equal(s.ficha.children.filter(e=>e.id==="amrPacienteAtajos").length,1);
});
test("whole patient row is a button, accented names searchable, phone/NIF search, escaped names, active row follows actual form ID",()=>{
 const s=setup();s.ctx.renderPacientes();assert.match(s.lista.innerHTML,/onclick="abrirPacienteDetalleAMR\(7\)"/);assert.match(s.lista.innerHTML,/&lt;Demo B&gt;/);assert.doesNotMatch(s.lista.innerHTML,/<Demo B>/);
 s.buscar.value="alvaro";s.ctx.renderPacientes();assert.equal(s.lista.children.length,1);assert.equal(s.lista.children[0].dataset.pacienteFicha,"7");
 s.buscar.value="600000002";s.ctx.renderPacientes();assert.equal(s.lista.children[0].dataset.pacienteFicha,"8");
 s.buscar.value="X123";s.ctx.renderPacientes();assert.equal(s.lista.children[0].dataset.pacienteFicha,"7");
 s.buscar.value="";s.ctx.renderPacientes();s.ctx.abrirPacienteDetalleAMR(7);assert.equal(s.title.textContent,"Ficha de Álvaro Demo");assert.equal(String(s.ctx.pacienteId.value),"7");
 assert.equal(s.lista.children[0].attrs["aria-pressed"],"true");assert.deepEqual(s.trace.filter(t=>t[0]!=="scroll"),[["sesiones",7],["anamnesis",7],["historia",7]]);
 s.ctx.abrirPacienteDetalleAMR(8);assert.equal(s.lista.children[0].attrs["aria-pressed"],"false");assert.equal(s.lista.children[1].attrs["aria-pressed"],"true");assert.equal(s.title.textContent,"Ficha de <Demo B>");assert.equal(s.ctx.pacNombre.value,"<Demo B>");
});
test("same patient click preserves drafts; changing patient or new form asks before discarding; blocked while save in flight",()=>{
 const s=setup();s.ctx.renderPacientes();s.ctx.abrirPacienteDetalleAMR(7);s.ctx.pacNombre.value="Draft";
 s.choose(false);const previous=s.trace.length;s.ctx.abrirPacienteDetalleAMR(7);assert.equal(s.trace.length,previous);assert.equal(s.confirmations.length,0);
 s.ctx.abrirPacienteDetalleAMR(8);assert.equal(String(s.ctx.pacienteId.value),"7");assert.equal(s.ctx.pacNombre.value,"Draft");assert.match(s.confirmations.at(-1),/sin guardar/);
 s.ctx.nuevoPacienteDesdeListaAMR();assert.equal(s.ctx.pacNombre.value,"Draft");s.choose(true);s.ctx.abrirPacienteDetalleAMR(8);assert.equal(String(s.ctx.pacienteId.value),"8");
 s.run("guardandoPaciente=true");s.ctx.abrirPacienteDetalleAMR(7);assert.equal(String(s.ctx.pacienteId.value),"8");assert.match(s.alerts.at(-1),/termine el guardado/);
 s.run("guardandoPaciente=false");s.ctx.nuevoPacienteDesdeListaAMR();assert.equal(s.ctx.pacienteId.value,"");assert.equal(s.lista.children.every(e=>e.attrs["aria-pressed"]==="false"),true);
});
test("clinical quick links open the existing detail panel, including history and legal; reception cannot expose them",()=>{
 const s=setup();s.ctx.renderPacientes();s.ctx.abrirPacienteDetalleAMR(7);const nav=s.get("amrPacienteAtajos");
 assert.equal(nav.hidden,false);assert.equal(nav.children.find(e=>e.dataset.destino==="amrFichaHistoria").hidden,false);
 s.ctx.irApartadoFichaAMR("amrFichaLegal");assert.equal(s.get("amrFichaLegal").open,true);assert.deepEqual(s.trace.at(-1),["scroll","amrFichaLegal"]);
 const r=setup("recepcion");r.ctx.renderPacientes();r.ctx.abrirPacienteDetalleAMR(7);assert.equal(r.get("amrPacienteAtajos").children.filter(e=>e.dataset.clinico==="1").every(e=>e.hidden),true);
 r.ctx.irApartadoFichaAMR("amrFichaLegal");assert.ok(!r.trace.some(t=>t[0]==="scroll"&&t[1]==="amrFichaLegal"));
 const supervisor=setup("supervisor");supervisor.ctx.renderPacientes();assert.equal(supervisor.alta.hidden,true);
});
