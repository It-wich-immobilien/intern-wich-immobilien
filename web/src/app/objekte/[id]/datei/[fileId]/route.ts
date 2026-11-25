// /objekte/<id>/datei/<fileId> – delivers one file of a property from onOffice (also internal files and
// Maklerbuch attachments). Read live, read only, never stored. Only for signed-in team members with
// authenticator code; every download is logged (log_onoffice_view, migration 0028).
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { onofficeConfigured } from "@/lib/onoffice/client";
import { estateFileContent } from "@/lib/onoffice/estateExtra";

const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  tif: "image/tiff",
  tiff: "image/tiff",
  txt: "text/plain; charset=utf-8",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  eml: "message/rfc822",
  msg: "application/vnd.ms-outlook",
  zip: "application/zip",
};
// shown in the browser; everything else is downloaded
const INLINE = new Set(["pdf", "png", "jpg", "jpeg", "gif", "webp", "txt"]);

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; fileId: string }> }) {
  const { id, fileId } = await params;
  if (!/^\d{1,10}$/.test(id) || !/^\d{1,12}$/.test(fileId)) return new NextResponse("Not found", { status: 404 });

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims || auth.claims.aal !== "aal2") return new NextResponse("Unauthorized", { status: 401 });
  if (!onofficeConfigured()) return new NextResponse("onOffice not configured", { status: 503 });

  // logging is the condition: no log entry → no file
  const { error: logError } = await supabase.rpc("log_onoffice_view", { p_what: "datei", p_estate: id, p_detail: fileId });
  if (logError) {
    console.error(`[objekt ${id} datei ${fileId}] Protokoll:`, logError.message);
    return new NextResponse("Unauthorized", { status: 401 });
  }

  let file: Awaited<ReturnType<typeof estateFileContent>> = null;
  try {
    file = await estateFileContent(id, fileId);
  } catch (err) {
    console.error(`[objekt ${id} datei ${fileId}]`, err instanceof Error ? err.message : err);
    return new NextResponse("Die Datei konnte nicht aus onOffice geladen werden. Bitte in onOffice öffnen.", {
      status: 502,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  if (!file) {
    return new NextResponse("Diese Datei gibt onOffice über die Schnittstelle nicht heraus. Bitte in onOffice öffnen.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  const safeName = file.name.replace(/[^\w.\- äöüÄÖÜß()]/g, "_").slice(0, 150) || `datei-${fileId}`;
  return new NextResponse(new Uint8Array(file.content), {
    headers: {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Content-Disposition": `${INLINE.has(ext) ? "inline" : "attachment"}; filename="${safeName.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
    },
  });
}
