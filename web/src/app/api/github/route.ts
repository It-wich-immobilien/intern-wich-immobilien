// GitHub → Wich Intern: GitHub calls this address after every push (webhook).
// If the FIRST LINE of a commit message contains a ticket number (WICH-3, WICH-3.6, IT-12, AUF-4, IDEE-2, BUG-1), the commit is shown
// in that ticket's history (table it_ticket_commits, migration 0031). Numbers further down in the description are
// ignored (they often only mention other tickets). Display only – no status changes.
// Protected by GITHUB_WEBHOOK_SECRET (same value in GitHub → Settings → Webhooks): GitHub signs every
// message with it, we check the signature. Wrong or missing signature → 401, nothing is saved.
import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const KEY = /(?<![A-Za-z0-9])(?:WICH|IT|AUF|IDEE|BUG)-\d+(?:\.\d+)?(?!\d)/g;

type PushCommit = { id: string; message: string; url?: string; timestamp?: string; author?: { name?: string } };
type Push = { ref?: string; repository?: { full_name?: string }; commits?: PushCommit[] };

function signatureOk(body: string, header: string | null, secret: string) {
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from("sha256=" + createHmac("sha256", secret).update(body).digest("hex"));
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function POST(request: NextRequest) {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret || secret.length < 20) return new NextResponse("Not found", { status: 404 });

  const body = await request.text();
  if (!signatureOk(body, request.headers.get("x-hub-signature-256"), secret)) {
    return new NextResponse("Invalid signature", { status: 401 });
  }

  const event = request.headers.get("x-github-event");
  if (event === "ping") return NextResponse.json({ ok: true, pong: true });
  if (event !== "push") return NextResponse.json({ ok: true, ignored: event });

  let push: Push;
  try {
    push = JSON.parse(body) as Push;
  } catch {
    return new NextResponse("Bad JSON", { status: 400 });
  }
  const commits = (push.commits ?? []).slice(0, 200);
  const branch = push.ref?.startsWith("refs/heads/") ? push.ref.slice(11) : null;
  const repo = push.repository?.full_name ?? null;

  // which tickets are named?
  const byCommit = commits.map((c) => ({ c, keys: [...new Set(c.message.split("\n")[0].match(KEY) ?? [])] }));
  const allKeys = [...new Set(byCommit.flatMap((x) => x.keys))];
  if (!allKeys.length) return NextResponse.json({ ok: true, linked: 0 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return NextResponse.json({ ok: false, error: "supabase not configured" }, { status: 500 });
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: tickets, error: tErr } = await db.from("it_tickets").select("id, key").in("key", allKeys).is("deleted_at", null);
  if (tErr) {
    console.error("[github]", tErr.message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  const idByKey = new Map(((tickets ?? []) as { id: string; key: string }[]).map((t) => [t.key, t.id]));
  // moved to BUG (0045): the old number still finds the ticket
  const missing = allKeys.filter((k) => !idByKey.has(k));
  if (missing.length) {
    const { data: moved } = await db.from("it_tickets").select("id, old_key").in("old_key", missing).is("deleted_at", null);
    for (const t of (moved ?? []) as { id: string; old_key: string }[]) idByKey.set(t.old_key, t.id);
  }

  const rows = byCommit.flatMap(({ c, keys }) =>
    keys
      .filter((k) => idByKey.has(k))
      .map((k) => ({
        ticket_id: idByKey.get(k)!,
        sha: c.id.toLowerCase(),
        message: c.message.slice(0, 2000),
        author: c.author?.name?.slice(0, 120) ?? null,
        url: c.url?.startsWith("https://github.com/") ? c.url : null,
        repo,
        branch,
        committed_at: c.timestamp ?? null,
      })),
  );
  if (!rows.length) return NextResponse.json({ ok: true, linked: 0 });

  const { error } = await db.from("it_ticket_commits").upsert(rows, { onConflict: "ticket_id,sha", ignoreDuplicates: true });
  if (error) {
    console.error("[github]", error.message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  return NextResponse.json({ ok: true, linked: rows.length });
}
