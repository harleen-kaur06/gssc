import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "https://harleen-kaur06.github.io", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  // Supabase Edge Function secret is stored as SECRET_KEYS and contains
  // the raw sb_secret_ API key (not a JSON object).
  const serviceKey = Deno.env.get("SECRET_KEYS");
  if (!url || !serviceKey) return json({ error: "Analytics service is not configured." }, 500);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  if (req.method === "POST") {
    if (req.headers.get("origin") !== "https://harleen-kaur06.github.io") return json({ error: "Origin not allowed." }, 403);
    let body: any;
    try { body = await req.json(); } catch { return json({ error: "Invalid request." }, 400); }
    if (body?.type === "visit") {
      const country = (req.headers.get("cf-ipcountry") || req.headers.get("x-vercel-ip-country") || req.headers.get("x-geo-country") || req.headers.get("x-country") || "Unknown").slice(0, 80);
      const city = (req.headers.get("cf-ipcity") || req.headers.get("x-vercel-ip-city") || req.headers.get("x-geo-city") || req.headers.get("x-city") || "Unknown").slice(0, 100);
      const page = typeof body.page === "string" && /^\/[a-zA-Z0-9/_-]{0,180}$/.test(body.page) ? body.page : "/";
      const { error } = await admin.rpc("increment_site_visit", { p_country: country, p_city: city, p_page_path: page });
      if (error) return json({ error: "Visit could not be recorded." }, 500);
      return json({ ok: true });
    }
    if (body?.type === "activity") {
      const auth = req.headers.get("Authorization") || "";
      const jwt = auth.replace(/^Bearer\s+/i, "");
      if (!jwt) return json({ error: "Unauthorized." }, 401);
      const { data: userData, error: userError } = await admin.auth.getUser(jwt);
      if (userError || !userData.user) return json({ error: "Unauthorized." }, 401);
      const { data: staff } = await admin.from("staff_roles").select("role").eq("user_id", userData.user.id).maybeSingle();
      if (!staff?.role) return json({ error: "Staff access required." }, 403);
      const allowed: Record<string,string[]> = { login: ["login_success","logout"], content: ["content_created","content_updated","content_deleted"], participants: ["participant_status_changed"], submissions: ["submission_approved","submission_private","submission_rejected"], settings: ["submission_settings_updated","audit_record_updated","audit_record_deleted"] };
      const category = body.category;
      if (!allowed[category]?.includes(body.action)) return json({ error: "Unsupported activity." }, 400);
      const details = body.details && typeof body.details === "object" ? body.details : {};
      const safeDetails = Object.fromEntries(Object.entries(details).filter(([k,v]) => ["title","status","kind"].includes(k) && ["string","number","boolean"].includes(typeof v)));
      const locationCountry = (req.headers.get("cf-ipcountry") || req.headers.get("x-vercel-ip-country") || req.headers.get("x-geo-country") || "Unknown").slice(0,80);
      const locationCity = (req.headers.get("cf-ipcity") || req.headers.get("x-vercel-ip-city") || req.headers.get("x-geo-city") || "Unknown").slice(0,100);
      const { error } = await admin.from("staff_activity_logs").insert({ category, action: body.action, actor_id: userData.user.id, actor_email: userData.user.email || null, location_country: category === "login" ? locationCountry : "Unknown", location_city: category === "login" ? locationCity : "Unknown", entity_type: typeof body.entityType === "string" ? body.entityType.slice(0,60) : null, entity_id: typeof body.entityId === "string" ? body.entityId.slice(0,80) : null, details: safeDetails });
      if (error) return json({ error: "Activity could not be recorded." }, 500);
      return json({ ok: true });
    }
    return json({ error: "Unsupported request." }, 400);
  }
  if (req.method === "GET") {
    const auth = req.headers.get("Authorization") || "";
    if (!auth) {
      const { data, error } = await admin.from("site_visit_daily").select("visits").range(0,9999);
      if (error) return json({ error: "Visit count unavailable." }, 500);
      return json({ totalVisits: (data || []).reduce((sum, row) => sum + Number(row.visits || 0), 0) });
    }
    const jwt = auth.replace(/^Bearer\s+/i, "");
    const { data: userData, error: userError } = await admin.auth.getUser(jwt);
    if (userError || !userData.user) {
      const { data, error } = await admin.from("site_visit_daily").select("visits");
      if (error) return json({ error: "Visit count unavailable." }, 500);
      return json({ totalVisits: (data || []).reduce((sum, row) => sum + Number(row.visits || 0), 0) });
    }
    // Verify the signed-in user's own role with their JWT so this check follows
    // the same RLS-protected path as the Staff Portal role lookup.
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    if (!anonKey) return json({ error: "Analytics authorization is not configured." }, 500);
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false },
    });
    const { data: staff, error: staffError } = await userClient.from("staff_roles")
      .select("role").eq("user_id", userData.user.id).maybeSingle();
    if (staffError) return json({ error: "Administrator role could not be verified." }, 403);
    if (!["admin", "super_admin"].includes(staff?.role || "")) return json({ error: "Security oversight access required." }, 403);
    const { data: activity, error: activityError } = await admin.from("staff_activity_logs")
      .select("id,category,action,actor_email,location_country,location_city,entity_type,entity_id,details,created_at")
      .order("created_at", { ascending: false }).limit(1000);
    if (activityError) return json({ error: "Audit history could not be loaded." }, 500);
    // Super Admin is a dedicated, read-only audit role; website analytics and
    // operational portal data remain available only to ordinary administrators.
    if (staff?.role === "super_admin") return json({ activity: activity || [], visits: [], totalVisits: 0, access: "audit_only" });
    const [visits, total] = await Promise.all([
      admin.from("site_visit_daily").select("visit_date,country,city,page_path,visits").order("visit_date", { ascending: false }).range(0,9999),
      admin.from("site_visit_daily").select("visits")
    ]);
    if (visits.error || total.error) return json({ error: "Analytics could not be loaded." }, 500);
    return json({ activity: activity || [], visits: visits.data || [], totalVisits: (total.data || []).reduce((sum, row) => sum + Number(row.visits || 0), 0), access: "admin" });
  }
  return json({ error: "Method not allowed." }, 405);
});
