import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import { gestionarPersonal } from "./core.mjs";

const appUrl = Deno.env.get("AMR_APP_URL") || "https://padul-gestion.vercel.app/";
let allowedOrigin = "";
try { const configured = new URL(appUrl); if(configured.protocol==="https:"&&!configured.username&&!configured.password&&!configured.hash&&!configured.search) allowedOrigin=configured.origin; } catch { /* configuration validated per request */ }
Deno.serve(async (req: Request) => {
 const origin = req.headers.get("origin");
 const headers = {"Access-Control-Allow-Origin":allowedOrigin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
 const response=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
 if(!allowedOrigin)return response(503,{ok:false,codigo:"configuracion_pendiente"});
 if(origin && origin!==allowedOrigin)return response(403,{ok:false,codigo:"no_autorizado"});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return response(405,{ok:false});
 const authorization=req.headers.get("authorization")||"";
 if(!/^Bearer [^\s]+$/.test(authorization))return response(401,{ok:false,codigo:"no_autorizado"});
 if(Number(req.headers.get("content-length")||"0")>8192)return response(413,{ok:false});
 try{
  const raw=await req.text();if(raw.length>8192)return response(413,{ok:false});
  const body=JSON.parse(raw);
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if(!url||!anon||!service)return response(503,{ok:false});
  const authOptions={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
  const caller=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:authOptions});
  // Privileged client used only for Auth Admin operations, never membership writes.
  const authAdmin=()=>createClient(url,service,{auth:authOptions}).auth.admin;
  const api={
   verificar:async()=>{const r=await caller.auth.getUser(authorization.slice(7));return r.error?null:r.data.user},
   esAdmin:async(cid:number,uid:string)=>{const r=await caller.from("usuarios_clinica").select("rol").eq("clinica_id",cid).eq("auth_user_id",uid).eq("activo",true);return !r.error&&r.data.length>0&&r.data.every(x=>x.rol==="admin")},
   invitar:(email:string,redirectTo:string)=>authAdmin().inviteUserByEmail(email,{redirectTo}),
   buscarAuth:(uid:string)=>authAdmin().getUserById(uid),
   yaVinculado:async(cid:number,uid:string)=>{const r=await caller.from("usuarios_clinica").select("id").eq("clinica_id",cid).eq("auth_user_id",uid).limit(1);if(r.error)throw r.error;return r.data.length>0},
   insertar:async(data:Record<string,unknown>)=>{const r=await caller.from("usuarios_clinica").insert(data).select("id,clinica_id,auth_user_id,rol,activo").single();if(r.error)throw r.error;return r.data}
  };
  const result=await gestionarPersonal(body,api,appUrl);
  return response(result.status,result.body);
 }catch{return response(500,{ok:false,codigo:"no_confirmado"})}
});
