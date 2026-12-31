"use client";
// 2-15 „Fertig melden“ (WICH-26.2 Teil B, Baustein 5, rule F1): one sentence what is new, then how it is shown –
// „Mit Bildern“, „Mit Video“, „Im Testsystem“ or „Ohne Bild“. Pictures and the video go from the browser straight into the
// storage (signed upload address, bucket "aufgaben-nachweis", up to 200 MB per file – Caleb 31.12.), never through our server.
import { useRef, useState } from "react";
import Link from "next/link";
import { doneTask, proofUploadUrl } from "@/lib/questions/actions";
import { createClient } from "@/lib/supabase/client";
import { PendingButton } from "@/components/questions/PendingButton";

export type FertigT = {
  wasNeu: string; woranLag: string; wieZeigen: string; bilder: string; video: string; testsystem: string; ohne: string;
  wo: string; woPh: string; senden: string; abbrechen: string; leer: string; leerKaputt: string; woFehlt: string;
  dateiFehlt: string; zuGross: string; laedt: string; fehler: string; ph: string;
};
type Way = "bilder" | "video" | "testsystem" | "ohne";
const MAX_VIDEO = 200 * 1024 * 1024;
const MAX_IMAGE = 20 * 1024 * 1024;

export function FertigMelden({ id, back, cancel, broken, urgent, head, t }: {
  id: string; back: string; cancel: string; broken: boolean; urgent: boolean; head: React.ReactNode; t: FertigT;
}) {
  const [way, setWay] = useState<Way | null>(null);
  const [files, setFiles] = useState<string[]>([]);
  const [names, setNames] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [fehl, setFehl] = useState("");
  const textRef = useRef<HTMLTextAreaElement>(null);
  const pickRef = useRef<HTMLInputElement>(null);

  const needText = () => {
    if (textRef.current?.value.trim()) return true;
    setFehl(broken ? t.leerKaputt : t.leer);
    textRef.current?.focus();
    return false;
  };

  const choose = (w: Way) => {
    setFehl("");
    if (!needText()) return;
    setWay(w);
    setFiles([]);
    setNames([]);
    if (w === "bilder" || w === "video") setTimeout(() => pickRef.current?.click(), 0);
  };

  const upload = async (list: FileList | null) => {
    if (!list?.length || !way) return;
    const picked = Array.from(list).slice(0, way === "video" ? 1 : 8);
    for (const f of picked) {
      if (f.size > (way === "video" ? MAX_VIDEO : MAX_IMAGE)) {
        setFehl(t.zuGross.replace("{mb}", String(Math.round((way === "video" ? MAX_VIDEO : MAX_IMAGE) / 1024 / 1024))));
        return;
      }
    }
    setBusy(true);
    setFehl("");
    const db = createClient();
    const done: string[] = [];
    for (const f of picked) {
      const ext = (f.name.split(".").pop() ?? "").toLowerCase() || (f.type.split("/")[1] ?? "");
      const r = await proofUploadUrl(id, ext === "quicktime" ? "mov" : ext);
      if ("error" in r) { setFehl(t.fehler); setBusy(false); return; }
      const { error } = await db.storage.from("aufgaben-nachweis").uploadToSignedUrl(r.path, r.token, f, { contentType: f.type || undefined });
      if (error) { setFehl(t.fehler); setBusy(false); return; }
      done.push(r.path);
    }
    setFiles(done);
    setNames(picked.map((f) => f.name));
    setBusy(false);
  };

  return (
    <form
      action={doneTask}
      style={{ display: "contents" }}
      onSubmit={(e) => {
        if (!needText() || !way) { e.preventDefault(); return; }
        if ((way === "bilder" || way === "video") && !files.length) { e.preventDefault(); setFehl(t.dateiFehlt); return; }
        if (way === "testsystem" && !String(new FormData(e.currentTarget).get("wo") ?? "").trim()) { e.preventDefault(); setFehl(t.woFehlt); }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="kind" value={way ?? ""} />
      <input type="hidden" name="files" value={JSON.stringify(files)} />
      <div className={`t-inhalt z-${urgent ? "eilig" : "aufgabe"}`}>
        {head}
        <p className="t-kurz"><b>{broken ? t.woranLag : t.wasNeu}</b></p>
        <textarea ref={textRef} name="text" rows={2} className="feld" placeholder={t.ph} onInput={() => setFehl("")} />
      </div>
      <div className="t-unten">
        <div className="s-kopf"><b>{t.wieZeigen}</b><Link href={cancel}>{t.abbrechen}</Link></div>
        <input ref={pickRef} type="file" hidden multiple={way === "bilder"} accept={way === "video" ? "video/*" : "image/*"}
          onChange={(e) => void upload(e.currentTarget.files)} />
        {way === "testsystem" && (
          <>
            <b>{t.wo}</b>
            <input name="wo" className="feld" placeholder={t.woPh} onInput={() => setFehl("")} />
          </>
        )}
        {busy && <div role="status">{t.laedt}</div>}
        {names.length > 0 && <div className="t-kurz">{names.join(", ")}</div>}
        {fehl && <div className="fehl" role="alert">{fehl}</div>}
        {way && !busy && (way === "ohne" || way === "testsystem" || files.length > 0) ? (
          <PendingButton className="kn h">{t.senden}</PendingButton>
        ) : (
          <div className="reihe zwei">
            {(["bilder", "video", "testsystem", "ohne"] as Way[]).map((w) => (
              <button key={w} type="button" className={`kn${way === w ? " h" : ""}`} disabled={busy} onClick={() => choose(w)}>
                {t[w]}
              </button>
            ))}
          </div>
        )}
      </div>
    </form>
  );
}
