// Public GGSSC community upload endpoint.
// Required Edge Function secrets:
// GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN,
// GOOGLE_DRIVE_FOLDER_ID. Supabase provides SUPABASE_URL and
// SUPABASE_SECRET_KEYS to Edge Functions.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigin = "https://harleen-kaur06.github.io";
const folderId = Deno.env.get("GOOGLE_DRIVE_FOLDER_ID") ?? "";
const maxBytes = 12 * 1024 * 1024;
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function safeText(value: FormDataEntryValue | null, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function validSignature(bytes: Uint8Array, mime: string) {
  const starts = (...v: number[]) => v.every((b, i) => bytes[i] === b);
  if (mime === "image/jpeg") return starts(0xff, 0xd8, 0xff);
  if (mime === "image/png") return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  if (mime === "image/webp") return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  if (mime === "audio/wav" || mime === "audio/x-wav") return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WAVE";
  if (mime === "audio/mpeg") return starts(0x49, 0x44, 0x33) || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  if (mime === "audio/mp4" || mime === "audio/x-m4a") return String.fromCharCode(...bytes.slice(4, 8)) === "ftyp";
  if (mime === "audio/ogg") return String.fromCharCode(...bytes.slice(0, 4)) === "OggS";
  return false;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.headers.get("origin") !== allowedOrigin) return reply({ error: "Origin not allowed." }, 403);
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);

  try {
    const form = await req.formData();
    // Quiet honeypot field; legitimate users leave it blank.
    if (safeText(form.get("website"), 200)) return reply({ ok: true });
    const type = safeText(form.get("submissionType"), 30);
    const displayName = safeText(form.get("displayName"), 80);
    const message = safeText(form.get("message"), 2000);
    const eventSlug = safeText(form.get("eventSlug"), 120);
    const shabadTitle = safeText(form.get("shabadTitle"), 180);
    const guardianConsent = form.get("guardianConsent") === "true";
    const publicationConsent = form.get("publicationConsent") === "true";
    const file = form.get("file");

    if (!["feedback", "dastaar_photo", "shabad_recitation"].includes(type)) return reply({ error: "Invalid submission type." }, 400);
    if (!displayName) return reply({ error: "Please enter a display name." }, 400);
    if (type !== "feedback" && !guardianConsent) return reply({ error: "A parent or guardian must provide consent for media submissions." }, 400);
    if (type === "feedback" && !message) return reply({ error: "Please enter your feedback." }, 400);
    if (type === "dastaar_photo" && !(file instanceof File)) return reply({ error: "Please attach a photo." }, 400);
    if (type === "shabad_recitation" && (!(file instanceof File) || !shabadTitle)) return reply({ error: "Please provide the Shabad title and an audio recording." }, 400);
    if (file instanceof File) {
      if (file.size < 1 || file.size > maxBytes) return reply({ error: "Files must be smaller than 12 MB." }, 400);
      const allowed = type === "dastaar_photo"
        ? ["image/jpeg", "image/png", "image/webp"]
        : ["audio/mpeg", "audio/wav", "audio/x-wav", "audio/mp4", "audio/x-m4a", "audio/ogg"];
      if (!allowed.includes(file.type)) return reply({ error: "Unsupported file type." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const keyMap = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const secretKey = keyMap.default;
    if (!supabaseUrl || !secretKey || !folderId) throw new Error("Backend configuration is incomplete.");
    const admin = createClient(supabaseUrl, secretKey, { auth: { persistSession: false } });

    // Database-backed per-IP limit (3 submissions per hour). The IP is hashed and not stored.
    const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const ipHash = await sha256(forwarded);
    const { data: allowed, error: limitError } = await admin.rpc("ggssc_allow_community_submission", { p_ip_hash: ipHash });
    if (limitError) throw new Error("Submission rate check failed.");
    if (allowed !== true) return reply({ error: "Too many submissions. Please try again later." }, 429);

    let driveFileId = "";
    let driveFileName = "";
    let driveMimeType = "";
    if (file instanceof File) {
      const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
      const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
      const refreshToken = Deno.env.get("GOOGLE_REFRESH_TOKEN");
      if (!clientId || !clientSecret || !refreshToken) throw new Error("Google Drive integration is not fully configured.");
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
      });
      const tokenData = await tokenResponse.json();
      if (!tokenResponse.ok || !tokenData.access_token) throw new Error("Google authorization failed. Reconnect the Drive account.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!validSignature(bytes, file.type)) return reply({ error: "The file content does not match its declared type." }, 400);
      // Keep each media category in its own child folder inside the configured GGSSC Drive folder.
      const categoryFolderName = type === "dastaar_photo" ? "Dastaar" : "ShabadRecitation";
      const folderQuery = `name = '${categoryFolderName}' and '${folderId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
      const folderLookup = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(folderQuery)}&pageSize=100&fields=files(id,name)`, {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const folderLookupData = await folderLookup.json();
      if (!folderLookup.ok) throw new Error("Could not access the community upload folders in Google Drive.");
      let categoryFolderId = folderLookupData.files?.[0]?.id;
      if (!categoryFolderId) {
        const createFolder = await fetch("https://www.googleapis.com/drive/v3/files?fields=id,name", {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenData.access_token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ name: categoryFolderName, mimeType: "application/vnd.google-apps.folder", parents: [folderId] }),
        });
        const createdFolder = await createFolder.json();
        if (!createFolder.ok || !createdFolder.id) throw new Error("Could not create the category folder in Google Drive.");
        categoryFolderId = createdFolder.id;
      }
      const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) || "submission";
      driveFileName = `${type}_${Date.now()}_${cleanName}`;
      driveMimeType = file.type;
      const metadata = { name: driveFileName, parents: [categoryFolderId], mimeType: file.type };
      const boundary = "ggssc_upload_boundary";
      const prefix = new TextEncoder().encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${file.type}\r\n\r\n`);
      const suffix = new TextEncoder().encode(`\r\n--${boundary}--`);
      const body = new Uint8Array(prefix.length + bytes.length + suffix.length);
      body.set(prefix); body.set(bytes, prefix.length); body.set(suffix, prefix.length + bytes.length);
      const upload = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenData.access_token}`, "Content-Type": `multipart/related; boundary=${boundary}` },
        body,
      });
      const uploaded = await upload.json();
      if (!upload.ok || !uploaded.id) throw new Error("Google Drive upload failed.");
      driveFileId = uploaded.id;
    }

    const { error: insertError } = await admin.from("community_submissions").insert({
      submission_type: type, display_name: displayName, event_slug: eventSlug,
      message, shabad_title: shabadTitle, drive_file_id: driveFileId || null,
      drive_file_name: driveFileName, drive_mime_type: driveMimeType,
      guardian_consent: guardianConsent, publication_consent: publicationConsent,
      status: "pending",
    });
    if (insertError) {
      console.error("GGSSC community submission database insert failed:", {
        code: insertError.code,
        message: insertError.message,
        details: insertError.details,
        hint: insertError.hint,
      });
      if (driveFileId) {
        const cleanupToken = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ client_id: Deno.env.get("GOOGLE_CLIENT_ID")!, client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET")!, refresh_token: Deno.env.get("GOOGLE_REFRESH_TOKEN")!, grant_type: "refresh_token" }),
        }).then(r => r.json());
        if (cleanupToken.access_token) await fetch(`https://www.googleapis.com/drive/v3/files/${driveFileId}`, { method: "DELETE", headers: { Authorization: `Bearer ${cleanupToken.access_token}` } });
      }
      throw new Error("Could not save the submission record.");
    }
    return reply({ ok: true, message: "Thank you. Your submission has been received for review." }, 201);
  } catch (error) {
    console.error("GGSSC community upload error:", error);
    return reply({ error: error instanceof Error ? error.message : "Submission failed. Please try again." }, 500);
  }
});
