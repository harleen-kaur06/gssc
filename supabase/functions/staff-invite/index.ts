import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigin = "https://harleen-kaur06.github.io";
const cors = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function sendInvitation(email: string, link: string) {
  const clientId = Deno.env.get("GMAIL_CLIENT_ID") || Deno.env.get("GOOGLE_CLIENT_ID");
  const clientSecret = Deno.env.get("GMAIL_CLIENT_SECRET") || Deno.env.get("GOOGLE_CLIENT_SECRET");
  const refreshToken = Deno.env.get("GMAIL_REFRESH_TOKEN");
  const sender = Deno.env.get("GMAIL_SENDER_EMAIL");
  if (!clientId || !clientSecret || !refreshToken || !sender) {
    throw new Error("Gmail invitation is not configured. Add GOOGLE_CLIENT_ID (or GMAIL_CLIENT_ID), GOOGLE_CLIENT_SECRET (or GMAIL_CLIENT_SECRET), GMAIL_REFRESH_TOKEN and GMAIL_SENDER_EMAIL to Supabase Edge Function secrets.");
  }
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenData.access_token) {
    throw new Error("Gmail could not authorize the invitation sender. Check the Gmail OAuth secrets.");
  }
  const subject = "Invitation to the GGSSC Canada Staff Portal";
  const message = [
    `To: ${email}`,
    `From: GGSSC Canada <${sender}>`,
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "",
    "You have been invited to the GGSSC Canada Staff Portal.",
    "",
    "Use the secure link below to accept your invitation and set up your account:",
    link,
    "",
    "If you were not expecting this invitation, you can ignore this email.",
    "",
    "GGSSC Canada",
  ].join("\r\n");
  const bytes = new TextEncoder().encode(message);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const raw = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  const sendResponse = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenData.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw }),
  });
  if (!sendResponse.ok) throw new Error("Gmail could not send the invitation. Check Gmail API access and the authorized sender account.");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.headers.get("origin") !== allowedOrigin) return json({ error: "Origin not allowed." }, 403);

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SECRET_KEYS");
  if (!url || !key) return json({ error: "Staff management service is not configured." }, 500);

  const auth = req.headers.get("Authorization") || "";
  const jwt = auth.replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "Unauthorized." }, 401);

  const service = createClient(url, key, { auth: { persistSession: false } });
  const { data: authData, error: authError } = await service.auth.getUser(jwt);
  if (authError || !authData.user) return json({ error: "Unauthorized." }, 401);

  const { data: actorRole, error: roleError } = await service
    .from("staff_roles").select("role").eq("user_id", authData.user.id).maybeSingle();
  if (roleError || actorRole?.role !== "admin") return json({ error: "Only administrators can manage staff accounts." }, 403);

  const redirectTo = "https://harleen-kaur06.github.io/gssc/staff?invite=1";
  if (req.method === "GET") {
    const { data, error } = await service.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) return json({ error: "Staff accounts could not be loaded." }, 500);
    const { data: roles, error: rolesError } = await service.from("staff_roles").select("user_id,role");
    if (rolesError) return json({ error: "Staff roles could not be loaded." }, 500);
    const roleMap = new Map((roles || []).map((r: any) => [r.user_id, r.role]));
    const users = (data.users || [])
      .map((u: any) => ({ id: u.id, email: u.email, role: roleMap.get(u.id) || null, confirmed: !!u.email_confirmed_at, bannedUntil: u.banned_until || null, createdAt: u.created_at }))
      .filter((u: any) => u.role && u.role !== "super_admin");
    return json({ users });
  }

  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid request." }, 400); }

  const logEvent = async (action: string, targetEmail: string, details: Record<string, unknown> = {}) => {
    await service.from("staff_activity_logs").insert({
      category: "settings", action, actor_id: authData.user.id,
      actor_email: authData.user.email || null, entity_type: "staff_roles",
      entity_id: targetEmail, details: { email: targetEmail, ...details },
    });
  };

  if (body.action === "invite") {
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const role = body.role;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return json({ error: "Enter a valid email address." }, 400);
    if (!["admin", "editor"].includes(role)) return json({ error: "Choose Admin or Editor. Super Admin can only be assigned manually in Supabase." }, 400);

    const { data: listed, error: listError } = await service.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (listError) return json({ error: "Could not check existing accounts." }, 500);
    const existing = (listed.users || []).find((u: any) => (u.email || "").toLowerCase() === email);
    if (existing?.email_confirmed_at) return json({ error: "This email already has a confirmed account. Use the role controls below instead of sending another invitation." }, 409);

    const generated = await service.auth.admin.generateLink({ type: "invite", email, options: { redirectTo } });
    if (generated.error || !generated.data?.properties?.action_link || !generated.data.user) {
      return json({ error: generated.error?.message || "A secure invitation link could not be generated." }, 500);
    }
    const invitedUser = generated.data.user;
    const { error: assignError } = await service.from("staff_roles").upsert({ user_id: invitedUser.id, role }, { onConflict: "user_id" });
    if (assignError) return json({ error: "The invitation account was created, but its staff role could not be assigned. Contact the administrator." }, 500);
    try {
      await sendInvitation(email, generated.data.properties.action_link);
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "Invitation email could not be sent. Configure Gmail secrets and retry the invitation." }, 502);
    }
    await logEvent("staff_invited", email, { role });
    return json({ ok: true, message: `Invitation sent to ${email}.` });
  }

  const userId = typeof body.userId === "string" ? body.userId : "";
  if (!userId) return json({ error: "A staff account is required." }, 400);
  if (userId === authData.user.id) return json({ error: "You cannot change your own staff access here." }, 400);
  const { data: targetRole, error: targetError } = await service.from("staff_roles").select("role").eq("user_id", userId).maybeSingle();
  if (targetError || !targetRole?.role || targetRole.role === "super_admin") return json({ error: "This account cannot be managed from the staff portal." }, 403);
  const { data: targetUser } = await service.auth.admin.getUserById(userId);
  const targetEmail = targetUser.user?.email || userId;

  if (body.action === "update_role") {
    if (!["admin", "editor"].includes(body.role)) return json({ error: "Choose Admin or Editor. Super Admin is managed manually in Supabase." }, 400);
    const { error } = await service.from("staff_roles").update({ role: body.role }).eq("user_id", userId);
    if (error) return json({ error: "Staff role could not be updated." }, 500);
    await logEvent("staff_role_updated", targetEmail, { role: body.role });
    return json({ ok: true, message: "Staff role updated." });
  }
  if (body.action === "deactivate" || body.action === "reactivate") {
    const { error } = await service.auth.admin.updateUserById(userId, {
      ban_duration: body.action === "deactivate" ? "876000h" : "none",
    });
    if (error) return json({ error: "Staff access could not be updated." }, 500);
    await logEvent(body.action === "deactivate" ? "staff_access_deactivated" : "staff_access_reactivated", targetEmail);
    return json({ ok: true, message: body.action === "deactivate" ? "Staff access deactivated." : "Staff access reactivated." });
  }
  return json({ error: "Unsupported staff management action." }, 400);
});
