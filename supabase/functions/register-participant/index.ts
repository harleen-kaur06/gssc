import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigin = "https://harleen-kaur06.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
async function verifyTurnstile(token: string, secret: string) {
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ secret, response: token }),
  });
  if (!response.ok) return false;
  const result = await response.json();
  return result.success === true && (!result.hostname || result.hostname === "harleen-kaur06.github.io");
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.headers.get("origin") !== allowedOrigin) return reply({ error: "Origin not allowed." }, 403);
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  try {
    const body = await req.json();
    const token = typeof body.turnstileToken === "string" ? body.turnstileToken.trim() : "";
    const secret = Deno.env.get("TURNSTILE_SECRET_KEY") ?? "";
    if (!token || !secret || !(await verifyTurnstile(token, secret))) return reply({ error: "Security verification failed. Please refresh and try again." }, 403);
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const secretKey = keys.default;
    if (!supabaseUrl || !secretKey) throw new Error("Registration service is not configured.");
    const admin = createClient(supabaseUrl, secretKey, { auth: { persistSession: false } });
    const { data, error } = await admin.rpc("register_event_participant", {
      p_event_id: body.eventId || null,
      p_participant_name: String(body.name ?? "").trim().slice(0, 120),
      p_guardian_name: String(body.guardianName ?? "").trim().slice(0, 120),
      p_email: String(body.email ?? "").trim().slice(0, 254),
      p_phone: String(body.phone ?? "").trim().slice(0, 30),
      p_city: String(body.city ?? "").trim().slice(0, 100),
      p_whatsapp_opt_in: body.whatsapp === true,
      p_event_updates_opt_in: body.updates === true,
      p_registered_by_guardian: body.guardian === true,
    });
    if (error) {
      console.error("Participant registration RPC failed:", error.message);
      return reply({ error: error.message || "Registration could not be completed." }, 400);
    }
    return reply({ ok: true, rollNumber: data }, 201);
  } catch (error) {
    console.error("Participant registration error:", error);
    return reply({ error: error instanceof Error ? error.message : "Registration failed. Please try again." }, 500);
  }
});
