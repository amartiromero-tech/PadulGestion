const {test}=require("node:test");
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8"),html=fs.readFileSync(path.join(__dirname,"../index.html"),"utf8");
function setup(role="admin"){
 function make(tag,id=""){
  const n={tagName:tag.toUpperCase(),id,children:[],attrs:{},style:{},hidden:false,value:"",textContent:"",className:"",parentElement:null,checked:false,disabled:false,
   append(...es){for(const e of es){if(e.parentElement)e.parentElement.children=e.parentElement.children.filter(x=>x!==e);e.parentElement=this;this.children.push(e)}},
   prepend(e){this.append(e);this.children.unshift(this.children.pop())},
   setAttribute(k,v){this.attrs[k]=String(v)},getAttribute(k){return this.attrs[k]??null},
   addEventListener(){},classList:{add(...cs){n.className=[...new Set(n.className.split(" ").concat(cs))].join(" ")},remove(...cs){n.className=n.className.split(" ").filter(c=>!cs.includes(c)).join(" ")}},
   set innerHTML(v){this.html=v},get innerHTML(){return this.html||""}};
  return n
 }
 const root=make("body"),walk=e=>[e,...e.children.flatMap(walk)],get=id=>walk(root).find(e=>e.id===id)||null;
 const facturas=make("section","facturas"),gastos=make("section","gastosSec"),ficha=make("div","amrPacienteFicha"),wa=make("section","whatsappPro");
 gastos.className=wa.className="section active";root.append(facturas,gastos,ficha,wa);
 for(const id of ["amrContabilidadFacturas","amrResumenMensual","amrPendientesPanel","amrCierreDiarioPanel"])facturas.append(make("div",id));
 ficha.append(make("input","pacienteId"));for(const id of ["Paciente","Cita","Tipo","Mensaje","Permiso","Fuente","GuardarPermiso","Simular","Enviar","Registro","AutoEstado"])wa.append(make("input","wa"+id));
 const opens=[],alerts=[],ctx={document:{addEventListener(){},getElementById:get,createElement:make},window:{open:(...xs)=>opens.push(xs)},localStorage:{getItem:()=>null},supabase:{createClient:()=>({})},console,alert:m=>alerts.push(m),confirm:()=>false};
 vm.createContext(ctx);vm.runInContext(source,ctx);const run=code=>vm.runInContext(code,ctx);
 run(`clinicaActiva={id:3};usuarioClinica={rol:"${role}",activo:true};pacientes=[{id:7,nombre:"Demo A",telefono:"600000001"},{id:8,nombre:"Demo B",telefono:"600000002"}];citas=[{id:11,paciente_id:7,fecha:"2027-01-02",hora:"09:00",estado:"Confirmada"},{id:12,paciente_id:8,fecha:"2027-01-02",hora:"10:00",estado:"Confirmada"}]`);
 return {ctx,run,get,root,facturas,gastos,ficha,wa,opens,alerts}
}
test("sidebar has one accounting entry; legacy entries are not generated",()=>{
 const nav=html.match(/<nav[^>]*>[\s\S]*?<\/nav>/)[0];assert.match(nav,/Contabilidad/);assert.doesNotMatch(nav,/>\s*(Historia|Legal\/Firmas|Documentación|WhatsApp PRO|Facturas|Gastos)\s*</);assert.doesNotMatch(source,/\.id="amr(?:Docs|Gastos)Nav"/);
});
test("five modules share one accounting page, moving the original controls once and preserving draft values",()=>{
 const s=setup();s.ctx.initContabilidadAMR();const panes=s.get("amrContabilidadPanes");
 assert.equal(panes.children.length,5);assert.equal(s.gastos.parentElement,panes);assert.doesNotMatch(s.gastos.className,/\bsection\b/);assert.equal(s.get("amrResumenMensual").hidden,false);
 const invoice=s.get("amrContabilidadFacturas");invoice.value="draft";s.get("amrContaTab_facturas").onclick();assert.equal(invoice.hidden,false);assert.equal(s.get("amrResumenMensual").hidden,true);
 s.get("amrContaTab_gastos").onclick();assert.equal(s.gastos.hidden,false);s.ctx.initContabilidadAMR();assert.equal(panes.children.length,5);assert.equal(invoice.value,"draft");assert.equal(s.get("amrContaTab_gastos").attrs["aria-pressed"],"true");
});
test("reception can open invoices only; physiotherapy role has no accounting access",()=>{
 const r=setup("recepcion");r.ctx.initContabilidadAMR();assert.equal(r.get("amrContabilidadFacturas").hidden,false);assert.equal(r.get("amrContaTab_gastos").hidden,true);r.ctx.seleccionarContabilidadAMR("gastos");assert.equal(r.get("amrContabilidadFacturas").hidden,false);assert.equal(r.gastos.hidden,true);
 const f=setup("fisio");f.ctx.initContabilidadAMR();assert.equal(f.ctx.puedeVerSeccion("contabilidad"),false);assert.equal(f.get("amrContabilidadPanes").children.every(e=>e.hidden),true);
});
test("WhatsApp is moved into the patient card, is hidden for new patients, and cannot use a different patient or appointment",()=>{
 const s=setup();s.ctx.sincronizarWaFichaAMR();const panel=s.get("amrWhatsAppFicha");assert.equal(panel.parentElement,s.ficha);assert.equal(s.wa.parentElement,panel);assert.equal(panel.hidden,true);
 s.get("pacienteId").value="7";s.ctx.sincronizarWaFichaAMR();assert.equal(panel.hidden,false);assert.equal(s.get("waPaciente").value,"7");assert.equal(s.get("waPaciente").disabled,true);assert.match(s.get("waCita").innerHTML,/value="11"/);assert.doesNotMatch(s.get("waCita").innerHTML,/value="12"/);
 s.get("waMensaje").value="Borrador";assert.equal(s.ctx.puedeCambiarWaFichaAMR(),false);
 s.get("waCita").value="12";s.ctx.abrirWhatsappPro();assert.equal(s.opens.length,0);s.get("waCita").value="11";s.ctx.generarWhatsappPro();s.ctx.abrirWhatsappPro();assert.equal(s.opens.length,1);assert.match(s.opens[0][0],/^https:\/\/wa.me\/34600000001\?/);
 s.get("pacienteId").value="8";s.ctx.sincronizarWaFichaAMR();assert.equal(s.get("waPaciente").value,"8");assert.doesNotMatch(s.get("waMensaje").value,/Demo A/);assert.match(s.get("waCita").innerHTML,/value="12"/);
 s.get("pacienteId").value="";s.ctx.sincronizarWaFichaAMR();assert.equal(panel.hidden,true);assert.equal(s.get("waMensaje").value,"");assert.equal(s.get("waRegistro").innerHTML,"");
});
test("a modified appointment invalidates the previously generated reminder",()=>{
 const s=setup();s.get("pacienteId").value="7";s.ctx.sincronizarWaFichaAMR();
 assert.match(s.get("waMensaje").value,/09:00/);
 s.run('citas[0].hora="11:00"');s.ctx.sincronizarWaFichaAMR();assert.equal(s.get("waMensaje").value,"");
 s.ctx.abrirWhatsappPro();assert.equal(s.opens.length,0);s.ctx.generarWhatsappPro();assert.match(s.get("waMensaje").value,/11:00/);
});
