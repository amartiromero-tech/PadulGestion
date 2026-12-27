const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
function setup(role='admin'){
 const elements=Object.fromEntries(['pacienteId','pacNombre','pacTelefono','pacNif','pacDireccion','pacNotas','amrArchivoPaciente','amrArchivoEstado','amrArchivarPacienteBtn','amrEliminarPacienteBtn','amrVistaPaciente','pacienteFormTitulo'].map(id=>[id,{value:'',hidden:false,textContent:''}]));
 elements.pacienteId.value='7';elements.pacNombre.value='Ficticio';elements.amrVistaPaciente.value='activos';
 const calls=[],alerts=[],questions=[],state={error:null,confirm:true,typed:'BORRAR',row:{id:7,archivado_at:'2026-12-27T18:00:00Z'}};
 const sb={rpc:async(name,args)=>{calls.push({op:'rpc',name,args});return {data:state.error?null:state.row,error:state.error}},from(table){const c={table,filters:[]};calls.push(c);const q={update(data){c.op='update';c.data=data;return q},delete(){c.op='delete';return q},eq(k,v){c.filters.push([k,v]);return q},is(k,v){c.filters.push([k,v]);return q},select(...a){return q},single:async()=>({data:state.error?null:state.row,error:state.error})};return q}};
 const ctx={...elements,document:{addEventListener(){},getElementById:id=>elements[id]||null},localStorage:{getItem:()=>null},supabase:{createClient:()=>sb},alert:s=>alerts.push(s),confirm:msg=>{questions.push(msg);return state.confirm},prompt:()=>state.typed,console};
 vm.createContext(ctx);vm.runInContext(source,ctx);const run=code=>vm.runInContext(code,ctx);
 run(`clinicaActiva={id:3};usuarioClinica={rol:"${role}",activo:true};pacientes=[{id:7,nombre:'Ficticio'}];selectedPacienteId=7;`);
 for(const name of ['limpiarAnamnesisAMR','limpiarFichaClinicaAMR','limpiarWaFichaAMR','render'])ctx[name]=()=>{};
 ctx.loadCloud=async()=>{};ctx.puedeSalirVolanteMutuaAMR=ctx.puedeCambiarAnamnesisAMR=ctx.puedeCambiarWaFichaAMR=()=>true;
 return {ctx,run,calls,alerts,questions,state,elements};
}
test('archivo confirmado conserva paciente y confirma clínica e identidad',async()=>{const s=setup();s.state.row.canceladas=0;await s.ctx.gestionarArchivoPacienteAMR('archivo');assert.equal(s.calls[0].name,'amr_archivar_paciente_con_citas');assert.equal(s.calls[0].args.p_clinica_id,3);assert.equal(s.calls[0].args.p_paciente_id,7);assert.equal(s.calls[0].args.p_citas.length,0);assert.ok(s.run('pacientes[0].archivado_at'));assert.equal(s.elements.pacienteId.value,'');assert.equal(s.elements.amrVistaPaciente.value,'activos');assert.match(s.alerts.at(-1),/archivado/)});
test('recuperar limpia marca de archivo; selección obsoleta no escribe',async()=>{const s=setup();s.run('pacientes[0].archivado_at="2026-12-27T18:00:00Z"');s.state.row.archivado_at=null;await s.ctx.gestionarArchivoPacienteAMR('archivo',8);assert.equal(s.calls.length,0);await s.ctx.gestionarArchivoPacienteAMR('archivo');assert.equal(s.calls[0].data.archivado_at,null);assert.equal(s.run('pacientes[0].archivado_at'),null)});
test('ningún otro rol escribe, cancelar conserva ficha, el borrado exige confirmación escrita',async()=>{const a=setup('fisio');await a.ctx.gestionarArchivoPacienteAMR('archivo');assert.equal(a.calls.length,0);const s=setup();s.state.confirm=false;await s.ctx.gestionarArchivoPacienteAMR('archivo');assert.equal(s.calls.length,0);s.state.confirm=true;s.state.typed='no';await s.ctx.gestionarArchivoPacienteAMR('borrar');assert.equal(s.calls.length,0);assert.equal(s.elements.pacienteId.value,'7')});
test('ficha con citas no solicita borrado; servidor protege cualquier otra actividad',async()=>{const s=setup();s.run('citas=[{id:1,paciente_id:7}]');await s.ctx.gestionarArchivoPacienteAMR('borrar');assert.equal(s.calls.length,0);assert.match(s.alerts.at(-1),/información protegida/);s.run('citas=[]');s.state.error={message:'La ficha tiene información asociada'};await s.ctx.gestionarArchivoPacienteAMR('borrar');assert.equal(s.run('pacientes.length'),1);assert.equal(s.elements.pacienteId.value,'7');assert.match(s.alerts.at(-1),/No se pudo completar/)});
test('borrado vacío confirmado retira solo ese paciente',async()=>{const s=setup();s.run('pacientes.push({id:9,nombre:"Otro"})');s.state.row={id:7,citas_eliminadas:0};await s.ctx.gestionarArchivoPacienteAMR('borrar');assert.equal(s.calls[0].name,'amr_borrar_paciente_error');assert.equal(s.run('pacientes.map(p=>p.id).join()'),'9');assert.match(s.alerts.at(-1),/eliminada/)});

test('archivo con citas futuras cancela solo las confirmadas y conserva datos legales',async()=>{
 const s=setup();s.run("citas=[{id:12,paciente_id:7,fecha:'2099-12-29',hora:'09:00',estado:'Confirmada'},{id:13,paciente_id:9,fecha:'2099-12-29',estado:'Pendiente'},{id:11,paciente_id:7,fecha:'2026-01-01',estado:'Realizada',estado_pago:'pagado'}];consentimientos=[{id:1,paciente_id:7}]");
 s.state.row.canceladas=1;await s.ctx.gestionarArchivoPacienteAMR('archivo');assert.match(s.questions.at(-1),/1 citas/);assert.equal(s.calls[0].args.p_citas.join(),'12');assert.equal(s.run('citas.find(c=>c.id===12).estado'),'Cancelada');assert.equal(s.run('citas.find(c=>c.id===13).estado'),'Pendiente');assert.equal(s.run('citas.find(c=>c.id===11).estado'),'Realizada');assert.equal(s.run('consentimientos.length'),1);
});
test('borrar cita errónea y paciente exige confirmación; cobra y firma protegidos',async()=>{
 const s=setup();s.run("citas=[{id:11,paciente_id:7,estado:'Confirmada',fecha:'2026-12-29',hora:'10:00'},{id:12,paciente_id:9,estado:'Confirmada'}];pacientes.push({id:9,nombre:'Otro'})");
 s.state.typed='';await s.ctx.gestionarArchivoPacienteAMR('borrar');assert.equal(s.calls.length,0);assert.match(s.questions.at(-1),/1 citas/);
 s.state.typed='BORRAR';s.state.row={id:7,citas_eliminadas:1};await s.ctx.gestionarArchivoPacienteAMR('borrar');
 assert.equal(s.calls[0].name,'amr_borrar_paciente_error');assert.equal(s.calls[0].args.p_citas[0].id,'11');assert.equal(s.run('citas.map(c=>c.id).join()'),'12');assert.equal(s.run('pacientes.map(p=>p.id).join()'),'9');
 for(const item of [{estado:'Realizada'},{estado:'Confirmada',estado_pago:'pagado'},{estado:'Confirmada',tratamiento_mutua_id:3}]){
  const t=setup();t.run('citas='+JSON.stringify([{id:1,paciente_id:7,...item}]));await t.ctx.gestionarArchivoPacienteAMR('borrar');assert.equal(t.calls.length,0);
 }
});
test('rechazo del servidor conserva citas y ficha',async()=>{const s=setup();s.run("citas=[{id:11,paciente_id:7,estado:'Pendiente',fecha:'2026-12-29',hora:'10:00'}]");s.state.error={message:'Cita cambiada'};await s.ctx.gestionarArchivoPacienteAMR('borrar');assert.equal(s.run('pacientes.length'),1);assert.equal(s.run('citas.length'),1);assert.match(s.alerts.at(-1),/No se pudo completar/)});
