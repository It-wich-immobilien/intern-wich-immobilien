// Screenshots/PDFs for tickets – uploaded in the browser with the person's own login.
// Bucket "ticket-files", path <ticketId>/<fileId>.<ext>. The database only allows files of tickets you can see.
import { createClient } from "@/lib/supabase/client";
import { ACCEPT, MAX_FILE_BYTES, UploadError } from "@/lib/wiki/files";
import { registerTicketFile } from "./actions";

export { ACCEPT, MAX_FILE_BYTES };

const EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
};

export function checkFile(file: File) {
  if (!EXT[file.type]) throw new UploadError("type");
  if (file.size > MAX_FILE_BYTES) throw new UploadError("size");
}

export async function uploadTicketFiles(ticketId: string, files: File[]) {
  const supabase = createClient();
  for (const file of files) {
    checkFile(file);
    const path = `${ticketId}/${crypto.randomUUID()}.${EXT[file.type]}`;
    const { error } = await supabase.storage
      .from("ticket-files")
      .upload(path, file, { contentType: file.type, upsert: false, cacheControl: "31536000" });
    if (error) throw new UploadError("failed");
    const res = await registerTicketFile(ticketId, path, file.name || "Screenshot", file.type, file.size);
    if (!res.ok) throw new UploadError("failed");
  }
}

export const ticketFileUrl = (path: string) => `/tickets/datei/${path}`;
