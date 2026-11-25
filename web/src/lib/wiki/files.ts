// Uploading files into the wiki (runs in the browser with the user's own login).
// Storage: Supabase bucket "wiki-files", path <pageId>/<fileId>.<ext>.
// The database only lets a person upload / read files of pages they can see.
import { createClient } from "@/lib/supabase/client";

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB (also enforced by Supabase)

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
};
export const ACCEPT = Object.keys(EXTENSIONS).join(",");

export type UploadErrorCode = "type" | "size" | "failed";
export class UploadError extends Error {
  constructor(public code: UploadErrorCode) {
    super(code);
  }
}

export function fileUrl(name: string) {
  return `/wiki/datei/${name}`;
}

async function put(name: string, body: Blob, contentType: string) {
  const supabase = createClient();
  const { error } = await supabase.storage
    .from("wiki-files")
    .upload(name, body, { contentType, upsert: false, cacheControl: "31536000" });
  if (error) throw new UploadError("failed");
}

// Image or PDF → returns the URL to put into the page
export async function uploadWikiFile(folder: string, file: File) {
  const ext = EXTENSIONS[file.type];
  if (!ext) throw new UploadError("type");
  if (file.size > MAX_FILE_BYTES) throw new UploadError("size");
  const name = `${folder}/${crypto.randomUUID()}.${ext}`;
  await put(name, file, file.type);
  return fileUrl(name);
}

// Excalidraw drawing: picture (shown on the page) + scene (to edit it again later)
export async function uploadDrawing(folder: string, png: Blob, sceneJson: string) {
  if (png.size > MAX_FILE_BYTES || sceneJson.length > MAX_FILE_BYTES) throw new UploadError("size");
  const id = crypto.randomUUID();
  await put(`${folder}/${id}.drawing.json`, new Blob([sceneJson], { type: "application/json" }), "application/json");
  await put(`${folder}/${id}.drawing.png`, png, "image/png");
  return fileUrl(`${folder}/${id}.drawing.png`);
}

// All drawings used in a page's Markdown (picture URL; the scene has the same name with .json)
export function drawingsIn(markdown: string) {
  const found = markdown.match(/\/wiki\/datei\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.drawing\.png/g) ?? [];
  return [...new Set(found)];
}
export function sceneUrlOf(pngUrl: string) {
  return pngUrl.replace(/\.drawing\.png$/, ".drawing.json");
}

// Markdown for an uploaded file: images are shown, PDFs become a download link
export function markdownFor(url: string, fileName: string) {
  const label = fileName.replace(/[[\]()]/g, " ").trim() || "Datei";
  return url.endsWith(".pdf") ? `[PDF: ${label}](${url})` : `![${label}](${url})`;
}
