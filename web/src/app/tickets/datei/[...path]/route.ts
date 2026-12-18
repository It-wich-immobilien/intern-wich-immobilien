// /tickets/datei/<ticketId>/<fileId>.<ext> – delivers a ticket attachment.
// Read with the visitor's own login: Supabase checks authenticator code AND that the person may see the ticket.
// Images and PDFs open in the browser; Word, Excel, PowerPoint download with their original name (0047).
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const NAME = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(png|jpg|jpeg|webp|gif|pdf|docx|doc|xlsx|xls|pptx)$/;
const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
const OFFICE = new Set(["docx", "doc", "xlsx", "xls", "pptx"]);

// "Angebot Müller.docx" → safe header value (ASCII fallback + UTF-8 name)
function disposition(kind: "inline" | "attachment", name: string) {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const name = path.join("/");
  if (!NAME.test(name)) return new NextResponse("Not found", { status: 404 });

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims || auth.claims.aal !== "aal2") return new NextResponse("Unauthorized", { status: 401 });

  const { data, error } = await supabase.storage.from("ticket-files").download(name);
  if (error || !data) return new NextResponse("Not found", { status: 404 });

  const ext = name.slice(name.lastIndexOf(".") + 1);
  let shown = name.split("/")[1];
  if (OFFICE.has(ext)) {
    const { data: row } = await supabase.from("it_ticket_files").select("name").eq("path", name).maybeSingle();
    if (row?.name) shown = row.name.toLowerCase().endsWith(`.${ext}`) ? row.name : `${row.name}.${ext}`;
  }
  return new NextResponse(data, {
    headers: {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": "private, max-age=31536000, immutable",
      "Content-Disposition": disposition(OFFICE.has(ext) ? "attachment" : "inline", shown),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
