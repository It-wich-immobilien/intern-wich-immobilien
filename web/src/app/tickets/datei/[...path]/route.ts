// /tickets/datei/<ticketId>/<fileId>.<ext> – delivers a ticket screenshot/PDF.
// Read with the visitor's own login: Supabase checks authenticator code AND that the person may see the ticket.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const NAME = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(png|jpg|jpeg|webp|gif|pdf)$/;
const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
};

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
  return new NextResponse(data, {
    headers: {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": "private, max-age=31536000, immutable",
      "Content-Disposition": `inline; filename="${name.split("/")[1]}"`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
