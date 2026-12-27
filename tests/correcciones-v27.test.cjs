const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
const src=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),sql=fs.readFileSync(path.join(__dirname,'../sql/AMR-correcciones-y-archivo-v27.sql'),'utf8');
const x={document:{addEventListener(){}},localStorage:{getItem:()=>null},supabase:{createClient:()=>({})},console};
vm.createContext(x);vm.runInContext(src,x);
test('sesión retrospectiva privada o mutua admite fecha anterior y conserva importe autorizado',()=>{
 const data={paciente_id:7,fecha:'2026-12-23',hora:'12:00',estado:'Realizada',precio:19,estado_pago:'pendiente'};
 assert.doesNotThrow(()=>x.validarSesionFichaAMR(data,null,true,'2026-12-27'));
 assert.doesNotThrow(()=>x.validarSesionFichaAMR({...data,precio:35},null,false,'2026-12-27'));
 assert.throws(()=>x.validarSesionFichaAMR({...data,fecha:'2027-01-05'},null,true,'2026-12-27'),/futura/);
 assert.throws(()=>x.validarSesionFichaAMR({...data,precio:20},null,true,'2026-12-27'),/19/);
});
test('sesión cobrada conserva paciente y asistencia y admite rectificación a pendiente',()=>{
 const prev={id:1,paciente_id:7,estado:'Realizada',estado_pago:'pagado'},data={...prev,fecha:'2026-12-23',hora:'09:30',precio:35,metodo_pago:'tarjeta',fecha_pago:'2026-12-27'};
 assert.doesNotThrow(()=>x.validarSesionFichaAMR(data,prev,false,'2026-12-27'));
 assert.doesNotThrow(()=>x.validarSesionFichaAMR({...data,estado_pago:'pendiente',metodo_pago:null,fecha_pago:null},prev,false,'2026-12-27'));
 for(const f of [{paciente_id:8},{estado:'Cancelada'},{fecha_pago:'2026-12-22'}])assert.throws(()=>x.validarSesionFichaAMR({...data,...f},prev,false,'2026-12-27'));
 vm.runInContext('usuarioClinica={rol:"admin",activo:true}',x);assert.equal(x.puedeCorregirCitaPagadaAMR(prev),true);assert.equal(x.puedeCorregirCitaPagadaAMR({...prev,tratamiento_mutua_id:3}),false);vm.runInContext('usuarioClinica={rol:"fisio",activo:true}',x);assert.equal(x.puedeCorregirCitaPagadaAMR(prev),false);
});
test('migración conserva originales, limita acceso y registra antes/después',()=>{
 assert.match(sql,/El original firmado no se modifica/);assert.match(sql,/anulado_por=auth.uid\(\)/);assert.match(sql,/Solo administración puede corregir/);
 assert.match(sql,/jsonb_build_object\('motivo',NEW.correccion_motivo,'antes'/);assert.match(sql,/WHERE f.cita_id=OLD.id AND f.anulado_at IS NULL/);assert.match(sql,/UPDATE public.citas SET estado='Cancelada' WHERE id=ANY\(ids\)/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public.amr_archivar_paciente_con_citas.*TO authenticated/);
 assert.doesNotMatch(sql,/p_inicio<\(now\(\) AT TIME ZONE/);
});

