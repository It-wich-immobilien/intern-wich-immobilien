// Ticket attachments – uploaded in the browser with the person's own login.
// Images, PDF and (since 0047) Word, Excel, PowerPoint, up to 25 MB each.
// Bucket "ticket-files", path <ticketId>/<fileId>.<ext>. The database only allows files of tickets you can see.
import { createClient } from "@/lib/supabase/client";
import { UploadError } from "@/lib/wiki/files";
import { registerTicketFile } from "./actions";

export const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB (also enforced by Supabase, 0047)

// file type → extension in the bucket
const EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
};
// Windows without Office often sends no type for Office files → decide by the file name
const BY_NAME: Record<string, string> = Object.fromEntries(Object.entries(EXT).map(([mime, ext]) => [ext, mime]));
BY_NAME.jpeg = "image/jpeg";

// what the file picker offers (types + endings, so Office files show up everywhere)
export const ACCEPT = [...Object.keys(EXT), ...Object.keys(BY_NAME).map((e) => `.${e}`)].join(",");

export function fileType(file: File): string | null {
  if (EXT[file.type]) return file.type;
  const ending = (file.name.split(".").pop() ?? "").toLowerCase();
  return BY_NAME[ending] ?? null;
}

export function checkFile(file: File) {
  if (!fileType(file)) throw new UploadError("type");
  if (file.size > MAX_FILE_BYTES) throw new UploadError("size");
}

// commentId: the files belong to this comment and are shown in it (0048); without → ticket attachments
export async function uploadTicketFiles(ticketId: string, files: File[], commentId?: string) {
  const supabase = createClient();
  for (const file of files) {
    checkFile(file);
    const type = fileType(file)!;
    const path = `${ticketId}/${crypto.randomUUID()}.${EXT[type]}`;
    const { error } = await supabase.storage
      .from("ticket-files")
      .upload(path, file, { contentType: type, upsert: false, cacheControl: "31536000" });
    if (error) throw new UploadError("failed");
    const res = await registerTicketFile(ticketId, path, file.name || "Screenshot", type, file.size, commentId);
    if (!res.ok) throw new UploadError("failed");
  }
}

export const ticketFileUrl = (path: string) => `/tickets/datei/${path}`;
