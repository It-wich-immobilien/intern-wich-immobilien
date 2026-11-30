// Screenshots für die KI vorbereiten (WICH-6.5) – läuft im Browser.
// Bilder werden verkleinert (längste Seite höchstens 1600 px) und als JPEG verschickt: Fehlermeldungen bleiben lesbar,
// die Anfrage bleibt klein. Die Originale bleiben unverändert und kommen später so an das Ticket.
// Nur Bilder (PNG, JPEG, WebP, GIF – bei GIF das erste Bild); PDFs sieht die KI nicht.
const MAX_SIDE = 1600;
const MAX_IMAGES = 3;
const MAX_CHARS = 1_900_000; // passt zur Grenze auf dem Server
const cache = new WeakMap<File, Promise<string | null>>();

function toDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.fillStyle = "#fff"; // durchsichtige Screenshots auf Weiß
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let q = 0.85;
        let out = canvas.toDataURL("image/jpeg", q);
        while (out.length > MAX_CHARS && q > 0.4) {
          q -= 0.15;
          out = canvas.toDataURL("image/jpeg", q);
        }
        resolve(out.length <= MAX_CHARS ? out : null);
      } catch {
        resolve(null);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

export const isImage = (f: File) => /^image\/(png|jpeg|webp|gif)$/.test(f.type);

// Die ersten (höchstens 3) Bilder als data-URL; jedes Bild wird nur einmal umgerechnet
export async function imagesForAI(files: File[]): Promise<string[]> {
  const list = files.filter(isImage).slice(0, MAX_IMAGES);
  const urls = await Promise.all(
    list.map((f) => {
      if (!cache.has(f)) cache.set(f, toDataUrl(f));
      return cache.get(f)!;
    }),
  );
  return urls.filter((u): u is string => !!u);
}
