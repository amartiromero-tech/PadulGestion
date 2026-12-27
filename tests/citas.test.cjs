const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
function setup(){
 const rows=[{id:1,paciente_id:7,fecha:'2026-11-06',hora:'10:00',motivo:'Original',precio:0,estado:'Confirmada',clinica_id:3}];
 const calls=[],alerts=[];let failure=null,delay=null;
 const client={from(table){assert.equal(table,'citas');let op,data,id;const filters=[];const q={insert(d){op='insert';data=d;return q},update(d){op='update';data=d;return q},eq(k,v){if(k==='id')id=v;filters.push([k,v]);return q},is(k,v){assert.equal(v,null);filters.push([k,null]);return q},select(v){assert.equal(v,'id');return q},async single(){calls.push({op,data,id,filters});if(delay)await delay;if(failure==='throw')throw Error('Red');if(failure)return {error:{message:failure}};if(op==='update'){const row=rows.find(r=>filters.every(([k,v])=>v===null?r[k]==null:r[k]===v));if(!row)return {error:{code:'PGRST116',message:'0 rows'}};Object.assign(row,data);return {data:{id}}}const row={...data,id:rows.length+1};rows.push(row);return {data:{id:row.id}}}};return q}};
 const ctx={supabase:{createClient:()=>client},document:{addEventListener(){},getElementById:id=>ctx[id]||null,querySelector:()=>null},localStorage:{getItem:()=>null},alert:m=>alerts.push(m),console,Date,setTimeout};
 for(const k of ['citaId','citaPaciente','citaFecha','citaHora','citaMotivo','citaPrecio','citaEstado','amrCobros','amrPago','amrMetodo','amrFechaPago','amrCobroAviso'])ctx[k]={value:''};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 vm.runInContext('showSection=()=>{}; registrarLog=async()=>{}; loadCloud=async()=>{}; clinicaActiva={id:3};usuarioClinica={activo:true,rol:"admin",clinica_id:3}; selectedPacienteId=7;festivosCargados=true;bloqueosCargados=true;',ctx);
 ctx.seed=rows;vm.runInContext('citas=seed;',ctx);
 ctx.newCita();
 return {ctx,rows,calls,alerts,fail:v=>failure=v,wait:p=>delay=p};
}
test('two new appointments insert and survive a simulated reload',async()=>{const s=setup();await s.ctx.saveCita();s.ctx.citaHora.value='11:00';await s.ctx.saveCita();assert.deepEqual(s.calls.map(c=>c.op),['insert','insert']);assert.equal(s.rows.length,3);assert.equal(s.rows[0].motivo,'Original');assert.equal(s.calls[0].data.clinica_id,3);const reloaded=JSON.parse(JSON.stringify(s.rows));assert.equal(new Set(reloaded.map(r=>r.id)).size,3)});
test('edit updates only its id, including zero price; next save inserts',async()=>{const s=setup();s.ctx.editCita(1);assert.equal(s.ctx.citaPrecio.value,0);s.ctx.citaMotivo.value='Edited';await s.ctx.saveCita();assert.equal(s.calls[0].op,'update');assert.equal(s.calls[0].id,1);assert.equal(s.rows.length,1);assert.equal(s.rows[0].motivo,'Edited');assert.equal(s.ctx.citaId.value,'');await s.ctx.saveCita();assert.equal(s.calls[1].op,'insert')});
test('new appointment clears stale edit id and fields',async()=>{const s=setup();s.ctx.editCita(1);s.ctx.newCita('2026-11-08','12:00');assert.equal(s.ctx.citaId.value,'');assert.equal(s.ctx.citaMotivo.value,'');assert.equal(s.ctx.citaFecha.value,'2026-11-08');await s.ctx.saveCita();assert.equal(s.calls[0].op,'insert');assert.equal(s.rows[0].motivo,'Original')});
test('Supabase errors and rejected requests retain edit for retry',async()=>{for(const failure of ['RLS denied','throw']){const s=setup();s.ctx.editCita(1);s.fail(failure);await s.ctx.saveCita();assert.equal(s.ctx.citaId.value,1);assert.equal(s.rows[0].motivo,'Original');assert.match(s.alerts[0],/Error guardando cita/);s.fail(null);await s.ctx.saveCita();assert.equal(s.calls.length,2)}});
test('zero affected rows are reported',async()=>{const s=setup();s.ctx.editCita(1);s.rows.length=0;await s.ctx.saveCita();assert.match(s.alerts[0],/no se ha confirmado una única fila/);assert.equal(s.ctx.citaId.value,1);assert.equal(s.rows.length,0)});
test('double click produces only one write',async()=>{const s=setup();let release;s.wait(new Promise(r=>release=r));const first=s.ctx.saveCita();await s.ctx.saveCita();s.ctx.editCita(1);assert.equal(s.ctx.citaId.value,'');release();await first;assert.equal(s.calls.length,1)});
test('reload failure after save cannot leave form targeting old id',async()=>{const s=setup();s.ctx.editCita(1);vm.runInContext('loadCloud=async()=>{throw Error("offline")}',s.ctx);await s.ctx.saveCita();assert.equal(s.ctx.citaId.value,'');assert.match(s.alerts[0],/Cita guardada.*recargar/)});
test('all explicit new appointment buttons invoke reset',()=>{const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');const buttons=[...html.matchAll(/<button[^>]*onclick="([^"]*)"[^>]*>\+ Nueva cita<\/button>/g)];assert.equal(buttons.length,2);for(const b of buttons)assert.equal(b[1],'newCita()');assert.match(source,/newCita\(iso,h\)/)});
test('stale hidden id cannot turn a new booking into an update',async()=>{const s=setup();s.ctx.citaId.value=52;await s.ctx.saveCita();assert.equal(s.calls[0].op,'insert');assert.equal(s.rows.length,2)});
test('Agenda menu leaves edit mode before a new booking',async()=>{const s=setup();s.ctx.editCita(1);const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');const handler=html.match(/onclick="([^"]*)">Agenda<\/button>/)[1];vm.runInContext(handler,s.ctx);s.ctx.citaMotivo.value='New';await s.ctx.saveCita();assert.equal(s.calls[0].op,'insert');assert.equal(s.rows[0].motivo,'Original')});

test('concurrent change from another device cannot be overwritten by a stale edit',async()=>{const s=setup();s.ctx.editCita(1);s.rows[0].estado='Realizada';s.rows[0].estado_pago='pagado';s.ctx.citaMotivo.value='Stale';await s.ctx.saveCita();assert.equal(s.rows[0].motivo,'Original');assert.equal(s.rows[0].estado_pago,'pagado');assert.match(s.alerts[0],/Recarga la agenda/);assert.equal(s.ctx.citaId.value,1);assert.ok(s.calls[0].filters.some(([k,v])=>k==='clinica_id'&&v===3))});
test('booking is blocked when calendar validation is unavailable',async()=>{const s=setup();vm.runInContext('festivosCargados=false',s.ctx);await s.ctx.saveCita();assert.equal(s.calls.length,0);assert.match(s.alerts[0],/comprobar el calendario/)});

test('admin can change paid appointment to pending and clears payment method and date',async()=>{
 const s=setup();Object.assign(s.rows[0],{estado:'Realizada',estado_pago:'pagado',metodo_pago:'tarjeta',fecha_pago:'2026-11-06',precio:19});s.ctx.confirm=()=>true;s.ctx.prompt=()=>'Cobro anotado por error';s.ctx.editCita(1);
 assert.equal(s.ctx.amrPago.disabled,false);s.ctx.amrPago.value='pendiente';await s.ctx.saveCita();
 assert.equal(s.calls.length,1);assert.equal(s.rows[0].estado,'Realizada');assert.equal(s.rows[0].estado_pago,'pendiente');assert.equal(s.rows[0].metodo_pago,null);assert.equal(s.rows[0].fecha_pago,null);assert.equal(s.calls[0].data.correccion_motivo,'Cobro anotado por error');
});
test('paid appointment correction requires confirmation',async()=>{const s=setup();Object.assign(s.rows[0],{estado:'Realizada',estado_pago:'pagado',metodo_pago:'efectivo',fecha_pago:'2026-11-06',precio:19});s.ctx.confirm=()=>false;s.ctx.editCita(1);s.ctx.amrPago.value='pendiente';await s.ctx.saveCita();assert.equal(s.calls.length,0);assert.equal(s.rows[0].estado_pago,'pagado')});
