const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = readFileSync(process.argv[2] || path.join(__dirname, '../app.js'), 'utf8');
const writes = [], alerts = [];
let fail = false,wait=null;
let confirmRename=true;
const confirmations=[];
const title={textContent:""};
const context = {
  document:{addEventListener(){},getElementById:id=>id==="pacienteFormTitulo"?title:null},
  confirm:message=>{confirmations.push(message);return confirmRename;},
  localStorage:{getItem:()=>null},
  alert:message=>alerts.push(message),
  supabase:{createClient:()=>({from:table=>{
    let op,data,id;const filters=[];
    const q={insert:d=>{op='insert';data=d;return q},update:d=>{op='update';data=d;return q},eq:(key,v)=>{filters.push([key,v]);if(key==='id')id=v;return q},select:v=>{assert.equal(v,'id');return q},single:async()=>{writes.push({op,table,data,id,filters});if(wait)await wait;return {data:fail?null:{id:id??99},error:fail?{message:'simulated'}:null}}};return q;
  }})}
};
for(const id of ['pacienteId','pacNombre','pacTelefono','pacNif','pacDireccion','pacNotas']) context[id]={value:''};
vm.createContext(context);
vm.runInContext(source,context);
vm.runInContext(`
  pacientes=[{id:7,nombre:'Original',telefono:'600000000'}];
  clinicaActiva={id:3}; usuarioClinica={activo:true,rol:'admin',clinica_id:3};
  selectedPacienteId=7;
  loadCloud=async function(){selectedPacienteId=7;};
`,context);
(async()=>{
  // Loading the application selects an existing patient, while the form is new.
  context.pacNombre.value='Nuevo uno';
  await context.savePaciente();
  assert.equal(writes.at(-1).op,'insert');
  assert.equal(writes.at(-1).data.clinica_id,3);
  assert.equal(context.pacienteId.value,'');
  context.pacNombre.value='Nuevo dos';
  await context.savePaciente();
  assert.equal(writes.at(-1).op,'insert');
  console.log('PASS: consecutive new patients insert despite selected existing patient');

  context.editPaciente(7);
  assert.match(title.textContent,/Original/);
  context.pacNombre.value='Otra persona';
  confirmRename=false;
  const writesBeforeRename=writes.length;
  await context.savePaciente();
  assert.equal(writes.length,writesBeforeRename);
  assert.match(confirmations.at(-1),/Original.*Otra persona/);
  confirmRename=true;
  assert.equal(context.pacienteId.value,7);
  context.pacNombre.value='Original';
  assert.equal(context.pacNombre.value,'Original');
  context.pacNombre.value='Edited';
  await context.savePaciente();
  assert.equal(writes.at(-1).op,'update');
  assert.equal(writes.at(-1).id,7);
  assert.ok(writes.at(-1).filters.some(([key,v])=>key==='clinica_id'&&v===3));
  context.pacNombre.value='Nuevo tras editar';
  await context.savePaciente();
  assert.equal(writes.at(-1).op,'insert');
  console.log('PASS: explicit edit updates its ID; next save inserts');

  context.editPaciente(7);
  // A selection in another section must not change the edit target.
  vm.runInContext('selectedPacienteId=99',context);
  await context.savePaciente();
  assert.equal(writes.at(-1).id,7);
  assert.ok(writes.at(-1).filters.some(([key,v])=>key==='clinica_id'&&v===3));
  context.editPaciente(7);
  context.newPaciente();
  for(const id of ['pacienteId','pacNombre','pacTelefono','pacNif','pacDireccion','pacNotas']) assert.equal(context[id].value,'');
  context.pacNombre.value='Nueva ficha';
  await context.savePaciente();
  assert.equal(writes.at(-1).op,'insert');
  console.log('PASS: edit target independent of selection; New clears form and inserts');
  const html=readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const handler=html.match(/onclick="([^"]*)">Pacientes<\/button>/)[1];
  context.showSection=()=>{};
  context.editPaciente(7);
  vm.runInContext(handler,context);
  assert.equal(context.pacienteId.value,'');
  assert.equal(title.textContent,'Nuevo paciente');
  context.pacNombre.value='Alta desde navegación';
  await context.savePaciente();
  assert.equal(writes.at(-1).op,'insert');
  console.log('PASS: navigation clears stale edit and saves a new patient');

  fail=true;
  context.editPaciente(7);
  context.pacNombre.value='Retry';
  await context.savePaciente();
  assert.equal(context.pacienteId.value,7);
  assert.equal(context.pacNombre.value,'Retry');
  assert.match(alerts.at(-1),/simulated/);
  const before=writes.length;
  context.pacNombre.value='';
  await context.savePaciente();
  assert.equal(writes.length,before);
  console.log('PASS: failed save preserves form; empty name never writes');
  fail=false;
  context.editPaciente(7);
  context.loadCloud=async()=>{throw Error('offline')};
  await context.savePaciente();
  assert.equal(context.pacienteId.value,'');
  assert.match(alerts.at(-1),/Paciente guardado, pero no se pudo recargar/);
  console.log('PASS: confirmed save with reload failure reports saved, not retry');
  let release,reloads=0;
  context.loadCloud=async()=>{reloads++};
  context.pacNombre.value='Ficticio';
  wait=new Promise(r=>release=r);
  const pending=context.savePaciente();
  vm.runInContext('accessEpoch++',context);
  context.pacNombre.value='Nueva sesión';
  const previousAlerts=alerts.length;
  release();await pending;
  assert.equal(context.pacNombre.value,'Nueva sesión');
  assert.equal(reloads,0);
  assert.equal(alerts.length,previousAlerts);
  console.log('PASS: delayed patient save cannot reset new session form');

})().catch(error=>{console.error(error);process.exitCode=1;});

