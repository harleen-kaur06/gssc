import { readFile, stat } from "node:fs/promises";

const required = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN", "GOOGLE_DRIVE_FOLDER_ID", "BACKUP_FILE"];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
}

async function googleAccessToken() {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error("Google Drive authorization failed.");
  return data.access_token;
}

const token = await googleAccessToken();
const auth = { Authorization: `Bearer ${token}` };
const parentId = process.env.GOOGLE_DRIVE_FOLDER_ID;

async function driveJson(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...auth, ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `Google Drive request failed (${response.status}).`);
  return data;
}

const folderQuery = `name = 'Backups' and '${parentId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
const folderLookup = await driveJson(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(folderQuery)}&pageSize=100&fields=files(id,name)`);
let backupFolderId = folderLookup.files?.[0]?.id;

if (!backupFolderId) {
  const created = await driveJson("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Backups", mimeType: "application/vnd.google-apps.folder", parents: [parentId] }),
  });
  backupFolderId = created.id;
}

const backupPath = process.env.BACKUP_FILE;
const backupName = backupPath.split("/").pop();
const backupStat = await stat(backupPath);
const fileBytes = await readFile(backupPath);
const metadata = { name: backupName, parents: [backupFolderId], description: `GGSSC Supabase database backup; size ${backupStat.size} bytes.` };
const sessionResponse = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,createdTime,webViewLink", {
  method: "POST",
  headers: { ...auth, "Content-Type": "application/json", "X-Upload-Content-Type": "application/gzip", "X-Upload-Content-Length": String(fileBytes.length) },
  body: JSON.stringify(metadata),
});
if (!sessionResponse.ok) throw new Error("Could not start the Google Drive backup upload.");
const uploadUrl = sessionResponse.headers.get("location");
if (!uploadUrl) throw new Error("Google Drive did not return a resumable upload URL.");
const uploadResponse = await fetch(uploadUrl, {
  method: "PUT",
  headers: { "Content-Type": "application/gzip", "Content-Length": String(fileBytes.length) },
  body: fileBytes,
});
const uploaded = await uploadResponse.json().catch(() => ({}));
if (!uploadResponse.ok || !uploaded.id) throw new Error(uploaded.error?.message || "Google Drive did not confirm the backup upload.");
console.log(`Uploaded ${uploaded.name} (${uploaded.size || backupStat.size} bytes) to the private Backups folder.`);

// Keep the latest 30 days of backups in Drive.
const listQuery = `'${backupFolderId}' in parents and trashed = false`;
const existing = await driveJson(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(listQuery)}&pageSize=1000&orderBy=createdTime&fields=files(id,name,createdTime)`);
const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
for (const file of existing.files || []) {
  if (file.id !== uploaded.id && file.createdTime && Date.parse(file.createdTime) < cutoff) {
    await driveJson(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}`, { method: "DELETE" });
    console.log(`Removed expired backup: ${file.name}`);
  }
}
