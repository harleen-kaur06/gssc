import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "https://harleen-kaur06.github.io", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  let secrets: Record<string,string> = {};
  try { secrets = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); } catch {}
  const serviceKey = secrets.default;
  if (!url || !serviceKey) return json({ error: "Analytics service is not configured." }, 500);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  if (req.method === "POST") {
    let body: any;
    try { body = await req.json(); } catch { return json({ error: "Invalid request." }, 400); }
    if (body?.type === "visit") {
      const country = (req.headers.get("cf-ipcountry") || req.headers.get("x-vercel-ip-country") || "Unknown").slice(0, 80);
      const city = (req.headers.get("cf-ipcity") || req.headers.get("x-vercel-ip-city") || "Unknown").slice(0, 100);
      const page = typeof body.page === "string" && /^\/[a-zA-Z0-9/_-]{0,180}$/.test(body.page) ? body.page : "/";
      const { error } = await admin.from("site_visit_events").insert({ country, city, page_path: page });
      if (error) return json({ error: "Visit could not be recorded." }, 500);
      return json({ ok: true });
    }
    if (body?.type === "activity") {
      const auth = req.headers.get("Authorization") || "";
      const jwt = auth.replace(/^Bearer\s+/i, "");
      if (!jwt) return json({ error: "Unauthorized." }, 401);
      const userClient = createClient(url, secrets.anon || Deno.env.get("SUPABASE_ANON_KEY") || "", { global: { headers: { Authorization: `Bearer ${jwt}` } }, auth: { persistSession: false } });
      const { data: userData, error: userError } = await userClient.auth.getUser(jwt);
      if (userError || !userData.user) return json({ error: "Unauthorized." }, 401);
      const { data: staff } = await admin.from("staff_roles").select("role").eq("user_id", userData.user.id).maybeSingle();
      if (!staff?.role) return json({ error: "Staff access required." }, 403);
      const allowed: Record<string,string[]> = { login: ["login_success","logout"], content: ["content_created","content_updated","content_deleted"], participants: ["participant_status_changed"], submissions: ["submission_approved","submission_private","submission_rejected"], settings: ["submission_settings_updated"] };
      const category = body.category;
      if (!allowed[category]?.includes(body.action)) return json({ error: "Unsupported activity." }, 400);
      const details = body.details && typeof body.details === "object" ? body.details : {};
      const safeDetails = Object.fromEntries(Object.entries(details).filter(([k,v]) => ["title","status","kind"].includes(k) && ["string","number","boolean"].includes(typeof v)));
      const { error } = await admin.from("staff_activity_logs").insert({ category, action: body.action, actor_id: userData.user.id, actor_email: userData.user.email || null, entity_type: typeof body.entityType === "string" ? body.entityType.slice(0,60) : null, entity_id: typeof body.entityId === "string" ? body.entityId.slice(0,80) : null, details: safeDetails });
      if (error) return json({ error: "Activity could not be recorded." }, 500);
      return json({ ok: true });
    }
    return json({ error: "Unsupported request." }, 400);
  }
  if (req.method === "GET") {
    const auth = req.headers.get("Authorization") || "";
    if (!auth) {
      const { count, error } = await admin.from("site_visit_events").select("*", { count: "exact", head: true });
      if (error) return json({ error: "Visit count unavailable." }, 500);
      return json({ totalVisits: count || 0 });
    }
    const jwt = auth.replace(/^Bearer\s+/i, "");
    const userClient = createClient(url, secrets.anon || Deno.env.get("SUPABASE_ANON_KEY") || "", { global: { headers: { Authorization: `Bearer ${jwt}` } }, auth: { persistSession: false } });
    const { data: userData, error: userError } = await userClient.auth.getUser(jwt);
    if (userError || !userData.user) {
      const { count, error } = await admin.from("site_visit_events").select("*", { count: "exact", head: true });
      if (error) return json({ error: "Visit count unavailable." }, 500);
      return json({ totalVisits: count || 0 });
    }
    const { data: staff } = await admin.from("staff_roles").select("role").eq("user_id", userData.user.id).maybeSingle();
    if (staff?.role !== "admin") return json({ error: "Administrator access required." }, 403);
    const [activity, visits, total] = await Promise.all([
      admin.from("staff_activity_logs").select("id,category,action,actor_email,entity_type,entity_id,details,created_at").order("created_at", { ascending: false }).limit(1000),
      admin.from("site_visit_events").select("country,city,page_path,created_at").order("created_at", { ascending: false }).limit(10000),
      admin.from("site_visit_events").select("*", { count: "exact", head: true })
    ]);
    if (activity.error || visits.error || total.error) return json({ error: "Analytics could not be loaded." }, 500);
    return json({ activity: activity.data || [], visits: visits.data || [], totalVisits: total.count || 0 });
  }
  return json({ error: "Method not allowed." }, 405);
});
