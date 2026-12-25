import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://harleen-kaur06.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
async function driveToken() {
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
  const refreshToken = Deno.env.get("GOOGLE_REFRESH_TOKEN");
  if (!clientId || !clientSecret || !refreshToken) throw new Error("Google Drive is not configured. Check the existing community upload Drive secrets.");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error("Google Drive authorization failed. Reconnect the existing Drive account.");
  return data.access_token as string;
}
async function studyGuidesFolder(parentId: string, auth: HeadersInit) {
  const q = "name = 'Study Guides' and '" + parentId + "' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false";
  const lookup = await fetch("https://www.googleapis.com/drive/v3/files?q=" + encodeURIComponent(q) + "&pageSize=100&fields=files(id)", { headers: auth });
  const found = await lookup.json();
  if (!lookup.ok) throw new Error("Could not access the existing GGSSC Google Drive folder.");
  if (found.files?.[0]?.id) return found.files[0].id as string;
  const createdResponse = await fetch("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST", headers: { ...Object.fromEntries(new Headers(auth).entries()), "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Study Guides", mimeType: "application/vnd.google-apps.folder", parents: [parentId] }),
  });
  const created = await createdResponse.json();
  if (!createdResponse.ok || !created.id) throw new Error("Could not create the Study Guides folder in Google Drive.");
  return created.id as string;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.headers.get("origin") !== "https://harleen-kaur06.github.io") return reply({ error: "Origin not allowed." }, 403);
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const adminKey = keys.default;
    const authHeader = req.headers.get("Authorization") || "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    if (!url || !adminKey || !jwt) return reply({ error: "Staff authentication is required." }, 401);
    const admin = createClient(url, adminKey, { auth: { persistSession: false } });
    const { data: userData, error: userError } = await admin.auth.getUser(jwt);
    if (userError || !userData.user) return reply({ error: "Please sign in again." }, 401);
    const { data: staff, error: staffError } = await admin.from("staff_roles").select("role").eq("user_id", userData.user.id).maybeSingle();
    if (staffError || !staff?.role) return reply({ error: "Staff access is required." }, 403);

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return reply({ error: "Please select a study guide file." }, 400);
    if (file.size < 1 || file.size > 20 * 1024 * 1024) return reply({ error: "Study guides must be smaller than 20 MB." }, 400);
    const allowed = ["application/pdf", "image/jpeg", "image/png"];
    if (!allowed.includes(file.type)) return reply({ error: "Only PDF, JPG and PNG files are supported." }, 400);
    const parentId = Deno.env.get("GOOGLE_DRIVE_FOLDER_ID");
    if (!parentId) throw new Error("The existing Google Drive parent folder is not configured.");
    const token = await driveToken();
    const auth = { Authorization: "Bearer " + token };
    const folderId = await studyGuidesFolder(parentId, auth);
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-140) || "study-guide";
    const metadata = { name: safeName, parents: [folderId], mimeType: file.type };
    const boundary = "ggssc_study_guide_upload";
    const bytes = new Uint8Array(await file.arrayBuffer());
    const prefix = new TextEncoder().encode("--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(metadata) + "\r\n--" + boundary + "\r\nContent-Type: " + file.type + "\r\n\r\n");
    const suffix = new TextEncoder().encode("\r\n--" + boundary + "--");
    const body = new Uint8Array(prefix.length + bytes.length + suffix.length);
    body.set(prefix); body.set(bytes, prefix.length); body.set(suffix, prefix.length + bytes.length);
    const uploadedResponse = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink,webContentLink", {
      method: "POST", headers: { ...auth, "Content-Type": "multipart/related; boundary=" + boundary }, body,
    });
    const uploaded = await uploadedResponse.json();
    if (!uploadedResponse.ok || !uploaded.id) throw new Error("Google Drive upload failed.");
    const permissionResponse = await fetch("https://www.googleapis.com/drive/v3/files/" + uploaded.id + "/permissions", {
      method: "POST", headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({ type: "anyone", role: "reader" }),
    });
    if (!permissionResponse.ok) {
      await fetch("https://www.googleapis.com/drive/v3/files/" + uploaded.id, { method: "DELETE", headers: auth });
      throw new Error("Could not enable visitor access to this study guide. Check Google Drive sharing permissions.");
    }
    const link = uploaded.webViewLink || ("https://drive.google.com/file/d/" + uploaded.id + "/view");
    return reply({ ok: true, name: uploaded.name || safeName, url: link, fileId: uploaded.id }, 201);
  } catch (error) {
    console.error("Study guide upload error:", error);
    return reply({ error: error instanceof Error ? error.message : "Study guide upload failed." }, 500);
  }
});
