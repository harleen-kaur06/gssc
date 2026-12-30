import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "https://harleen-kaur06.github.io", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const getLocation = (req: Request) => ({
 country: (req.headers.get("cf-ipcountry") || req.headers.get("x-vercel-ip-country") || req.headers.get("x-geo-country") || req.headers.get("x-country") || "Unknown").slice(0,80),
 city: (req.headers.get("cf-ipcity") || req.headers.get("x-vercel-ip-city") || req.headers.get("x-geo-city") || req.headers.get("x-city") || "Unknown").slice(0,100),
 ip: (req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "").slice(0,64)
});
const isPublicIp = (ip: string) => !!ip && ip!=="Unknown" && ip!=="127.0.0.1" && ip!=="::1" && !/^(10\\.|192\\.168\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.|169\\.254\\.)/.test(ip);
async function resolveIpLocation(admin: ReturnType<typeof createClient>, ip: string, country: string, city: string) {
 if (!isPublicIp(ip) || (country!=="Unknown" && city!=="Unknown")) return {country,city};
 const token=Deno.env.get("IPGEOLOCATION_API_KEY");
 if (!token) return {country,city};
 try {
  const {data:cached}=await admin.from("ip_geolocation_cache").select("country,city,looked_up_at").eq("ip_address",ip).maybeSingle();
  const fresh=cached?.looked_up_at && Date.now()-new Date(cached.looked_up_at).getTime()<30*24*60*60*1000;
  if (fresh) return {country:country==="Unknown"?(cached.country||"Unknown"):country,city:city==="Unknown"?(cached.city||"Unknown"):city};
  const response=await fetch(`https://api.ipgeolocation.io/v3/ipgeo?apiKey=${encodeURIComponent(token)}&ip=${encodeURIComponent(ip)}&fields=location.city,location.country_name,location.country_code2`,{headers:{"Accept":"application/json"},signal:AbortSignal.timeout(4500)});
  if (!response.ok) return {country,city};
  const result=await response.json();
  const location=result?.location||{};
  const resolvedCountryCode=typeof location.country_code2==="string"?location.country_code2.slice(0,2).toUpperCase():"";
  const resolvedCountry=typeof location.country_name==="string"?location.country_name.slice(0,80):"Unknown";
  const resolvedCity=typeof location.city==="string"?location.city.slice(0,100):"Unknown";
  await admin.from("ip_geolocation_cache").upsert({ip_address:ip,country:resolvedCountry,city:resolvedCity,region:typeof result.region==="string"?result.region.slice(0,100):null,country_code:resolvedCountryCode||null,looked_up_at:new Date().toISOString()},{onConflict:"ip_address"});
  return {country:country==="Unknown"?resolvedCountry:country,city:city==="Unknown"?resolvedCity:city};
 } catch (error) {
  console.error("IP geolocation lookup failed:",error instanceof Error?error.message:"Unknown lookup error");
  return {country,city};
 }
}
const getClientInfo = (ua: string) => {
 const browser = /Edg\//.test(ua) ? "Microsoft Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /CriOS\//.test(ua) ? "Chrome (iOS)" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) && !/Chrome\//.test(ua) ? "Safari" : /MSIE|Trident\//.test(ua) ? "Internet Explorer" : "Unknown";
 const device = /iPad/.test(ua) ? "Tablet · iPad" : /Tablet|Android(?!.*Mobile)/i.test(ua) ? "Tablet" : /iPhone|iPod|Android.*Mobile|Mobile/i.test(ua) ? "Mobile" : /Windows|Macintosh|Linux|X11/i.test(ua) ? "Desktop" : "Unknown";
 return {browser,device};
};
Deno.serve(async req => {
 if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
 const url=Deno.env.get("SUPABASE_URL")!, key=Deno.env.get("SECRET_KEYS");
 if(!url||!key) return json({error:"Analytics service is not configured."},500);
 const admin=createClient(url,key,{auth:{persistSession:false}});
 if(req.method==="POST"){
  if(req.headers.get("origin")!=="https://harleen-kaur06.github.io") return json({error:"Origin not allowed."},403);
  let body:any; try{body=await req.json();}catch{return json({error:"Invalid request."},400);}
  if(body?.type==="visit"){
   const id=typeof body.visitorId==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.visitorId)?body.visitorId:null;
   if(!id)return json({error:"A valid visitor identifier is required."},400);
   const rawLocation=getLocation(req),loc=await resolveIpLocation(admin,rawLocation.ip,rawLocation.country,rawLocation.city),page=typeof body.page==="string"&&/^\/[a-zA-Z0-9/_-]{0,180}$/.test(body.page)?body.page:"/";
   const {error}=await admin.rpc("record_site_visit",{p_visitor_id:id,p_country:loc.country,p_city:loc.city,p_page_path:page,p_ip_address:rawLocation.ip});
   if(error)return json({error:"Visit could not be recorded."},500);
   const client=getClientInfo(req.headers.get("user-agent")||"");
   const {error:clientError}=await admin.from("site_visitors").update(client).eq("visitor_id",id);
   if(clientError)console.error("Visitor browser/device update failed:",clientError.message);
   return json({ok:true});
  }
  if(body?.type==="activity"){
   const jwt=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,""); if(!jwt)return json({error:"Unauthorized."},401);
   const {data:u,error:e}=await admin.auth.getUser(jwt); if(e||!u.user)return json({error:"Unauthorized."},401);
   const {data:staff}=await admin.from("staff_roles").select("role").eq("user_id",u.user.id).maybeSingle(); if(!staff?.role)return json({error:"Staff access required."},403);
   const allowed:Record<string,string[]>={login:["login_success","logout"],content:["content_created","content_updated","content_deleted"],participants:["participant_status_changed"],submissions:["submission_approved","submission_private","submission_rejected"],settings:["submission_settings_updated","audit_record_updated","audit_record_deleted"]};
   if(!allowed[body.category]?.includes(body.action))return json({error:"Unsupported activity."},400);
   const d=body.details&&typeof body.details==="object"?body.details:{},safe=Object.fromEntries(Object.entries(d).filter(([k,v])=>["title","status","kind"].includes(k)&&["string","number","boolean"].includes(typeof v))),loc=getLocation(req);
   const {error}=await admin.from("staff_activity_logs").insert({category:body.category,action:body.action,actor_id:u.user.id,actor_email:u.user.email||null,location_country:body.category==="login"?loc.country:"Unknown",location_city:body.category==="login"?loc.city:"Unknown",entity_type:typeof body.entityType==="string"?body.entityType.slice(0,60):null,entity_id:typeof body.entityId==="string"?body.entityId.slice(0,80):null,details:safe});
   if(error)return json({error:"Activity could not be recorded."},500); return json({ok:true});
  }
  return json({error:"Unsupported request."},400);
 }
 if(req.method==="GET"){
  const auth=req.headers.get("Authorization")||"";
  if(!auth){const {count,error}=await admin.from("site_visitors").select("visitor_id",{count:"exact",head:true});if(error)return json({error:"Unique visitor count unavailable."},500);return json({uniqueVisitors:count||0});}
  const jwt=auth.replace(/^Bearer\s+/i,""),{data:u,error:e}=await admin.auth.getUser(jwt);if(e||!u.user)return json({error:"Unauthorized."},401);
  const anon=Deno.env.get("SUPABASE_ANON_KEY")||Deno.env.get("SUPABASE_PUBLISHABLE_KEY");if(!anon)return json({error:"Analytics authorization is not configured."},500);
  const user=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${jwt}`}},auth:{persistSession:false}});
  const {data:staff,error:se}=await user.from("staff_roles").select("role").eq("user_id",u.user.id).maybeSingle();if(se||!["admin","super_admin"].includes(staff?.role||""))return json({error:"Security oversight access required."},403);
  const {data:activity,error:ae}=await admin.from("staff_activity_logs").select("id,category,action,actor_email,location_country,location_city,entity_type,entity_id,details,created_at").order("created_at",{ascending:false}).limit(1000);if(ae)return json({error:"Audit history could not be loaded."},500);
  if(staff?.role==="super_admin")return json({activity:activity||[],visits:[],visitors:[],uniqueVisitors:0,totalVisits:0,access:"audit_only"});
  const [visits,total,visitors,unique]=await Promise.all([
   admin.from("site_visit_daily").select("visit_date,country,city,page_path,visits").order("visit_date",{ascending:false}).range(0,9999),
   admin.from("site_visit_daily").select("visits"),
   admin.from("site_visitors").select("visitor_id,first_seen,last_seen,visit_count,ip_address,country,city,last_page").order("last_seen",{ascending:false}).range(0,9999),
   admin.from("site_visitors").select("visitor_id",{count:"exact",head:true})
  ]);
  if(visits.error||total.error||visitors.error||unique.error)return json({error:"Analytics could not be loaded."},500);
  return json({activity:activity||[],visits:visits.data||[],visitors:visitors.data||[],uniqueVisitors:unique.count||0,totalVisits:(total.data||[]).reduce((n,r)=>n+Number(r.visits||0),0),access:"admin"});
 }
 return json({error:"Method not allowed."},405);
});
