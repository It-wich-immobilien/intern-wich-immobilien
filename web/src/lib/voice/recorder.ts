// Microphone recording in the browser → WAV (16 kHz, mono, 16 bit) – a format every speech service reads.
// Also measures the loudness, so the conversation mode can notice when you stop talking.
// Nothing is stored: the recording only lives in memory until it is sent for transcription.
import { detectLang } from "./lang";

export type Recorder = {
  stop: () => Promise<Blob>; // ends the recording and returns the WAV
  cancel: () => void;
};

type Options = {
  onLevel?: (level: number) => void; // 0…1, about 20× per second
  onSilence?: () => void; // called once after speech was heard and then ~1.3 s of silence
  maxSeconds?: number; // safety limit (default 120 s)
  onLimit?: () => void; // called when the safety limit is reached
};

const RATE = 16000;

export async function startRecording(opts: Options = {}): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx({ sampleRate: RATE });
  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];
  let heardSpeech = false;
  let silentSince = 0;
  let silenceFired = false;
  const maxTimer = setTimeout(() => opts.onLimit?.(), (opts.maxSeconds ?? 120) * 1000);

  processor.onaudioprocess = (e) => {
    const data = e.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(data));
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
    const rms = Math.sqrt(sum / data.length);
    const level = Math.min(1, rms * 8);
    opts.onLevel?.(level);
    const now = performance.now();
    if (rms > 0.02) {
      heardSpeech = true;
      silentSince = 0;
    } else if (heardSpeech) {
      if (!silentSince) silentSince = now;
      if (!silenceFired && now - silentSince > 1300) {
        silenceFired = true;
        opts.onSilence?.();
      }
    }
  };
  source.connect(processor);
  processor.connect(ctx.destination);

  let done = false;
  const cleanup = () => {
    if (done) return;
    done = true;
    clearTimeout(maxTimer);
    processor.disconnect();
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    ctx.close().catch(() => {});
  };

  return {
    stop: async () => {
      cleanup();
      return encodeWav(chunks, ctx.sampleRate);
    },
    cancel: cleanup,
  };
}

function encodeWav(chunks: Float32Array[], inputRate: number): Blob {
  // join + resample to 16 kHz if the browser ignored the requested rate
  const length = chunks.reduce((n, c) => n + c.length, 0);
  const joined = new Float32Array(length);
  let offset = 0;
  for (const c of chunks) {
    joined.set(c, offset);
    offset += c.length;
  }
  const ratio = inputRate / RATE;
  const outLength = Math.floor(joined.length / ratio);
  const buffer = new ArrayBuffer(44 + outLength * 2);
  const view = new DataView(buffer);
  const write = (pos: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(pos + i, s.charCodeAt(i));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + outLength * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, outLength * 2, true);
  for (let i = 0; i < outLength; i++) {
    const s = Math.max(-1, Math.min(1, joined[Math.floor(i * ratio)]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

// Send a recording for transcription → text ("" if nothing was said).
// Bad internet: waits up to 60 s and tries once more. If it still fails: error "network" –
// the caller keeps the recording so it can be sent again (no need to speak again).
export async function transcribeBlob(wav: Blob, lang: string): Promise<{ text?: string; error?: string }> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`/api/voice/transcribe?lang=${encodeURIComponent(lang)}`, {
        method: "POST",
        headers: { "Content-Type": "audio/wav" },
        body: wav,
        signal: AbortSignal.timeout(60000),
      });
      const data = await res.json().catch(() => ({ error: "failed" }));
      if (res.ok) return { text: String(data.text ?? "") };
      // server/AI briefly unavailable → one more try; everything else (too long, not allowed …) → stop
      if (res.status < 500 || attempt === 1) return { error: String(data.error ?? "failed") };
    } catch {
      if (attempt === 1) return { error: "network" };
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return { error: "network" };
}

// Read text aloud: natural voice (server) – or the device voice if that is not available.
// Returns a stop function; `done` resolves when speaking has finished or was stopped.
export function speakText(text: string, lang: "de" | "en"): { stop: () => void; done: Promise<void> } {
  let audio: HTMLAudioElement | null = null;
  let stopped = false;
  let finish: () => void = () => {};
  const done = new Promise<void>((r) => (finish = r));

  const deviceVoice = (plain: string) => {
    if (stopped || !("speechSynthesis" in window)) return finish();
    const spoken = detectLang(plain, lang); // German answer → German voice, English answer → English voice
    const u = new SpeechSynthesisUtterance(plain);
    u.lang = spoken === "de" ? "de-DE" : "en-GB";
    // prefer a voice that runs on the device (nothing leaves the computer)
    const voice = speechSynthesis.getVoices().find((v) => v.lang.startsWith(spoken) && v.localService);
    if (voice) u.voice = voice;
    u.onend = () => finish();
    u.onerror = () => finish();
    speechSynthesis.speak(u);
  };

  (async () => {
    try {
      const res = await fetch("/api/voice/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(20000), // bad internet: don't wait forever, use the device voice
      });
      if (stopped) return finish();
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return deviceVoice(String(data.text || text.replace(/\[\d+\]|[#*`_>]/g, "")));
      }
      const url = URL.createObjectURL(await res.blob());
      if (stopped) return finish();
      audio = new Audio(url);
      audio.onended = () => {
        URL.revokeObjectURL(url);
        finish();
      };
      audio.onerror = () => finish();
      await audio.play();
    } catch {
      if (!stopped) deviceVoice(text.replace(/\[\d+\]|[#*`_>]/g, "")); // no connection → device voice
      else finish();
    }
  })();

  return {
    stop: () => {
      stopped = true;
      audio?.pause();
      if ("speechSynthesis" in window) speechSynthesis.cancel();
      finish();
    },
    done,
  };
}

// ---------------------------------------------------------------------------------------------
// Reading aloud WHILE the answer is still being written: the answer is cut into sentences;
// each finished sentence goes to the voice right away (the next one is prepared while the
// current one plays). Speaking starts after the first sentence, not after the whole answer.
// ---------------------------------------------------------------------------------------------
type Clip = { url?: string; text: string; lang: "de" | "en" };

export class SpeechQueue {
  private buffer = "";
  private clips: Promise<Clip>[] = [];
  private ended = false;
  private stopped = false;
  private audio: HTMLAudioElement | null = null;
  private wake: (() => void) | null = null;
  readonly done: Promise<void>;

  constructor(private lang: "de" | "en") {
    this.done = this.run();
  }

  // add streamed text; complete sentences are queued immediately
  push(text: string) {
    if (this.stopped) return;
    this.buffer += text;
    for (;;) {
      const cut = nextSentenceEnd(this.buffer);
      if (cut < 0) break;
      this.queue(this.buffer.slice(0, cut));
      this.buffer = this.buffer.slice(cut);
    }
  }

  // the answer is complete: speak the rest
  end() {
    if (this.buffer.trim()) this.queue(this.buffer);
    this.buffer = "";
    this.ended = true;
    this.wake?.();
  }

  stop() {
    this.stopped = true;
    this.ended = true;
    this.audio?.pause();
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    this.wake?.();
  }

  private queue(sentence: string) {
    const text = sentence.trim();
    if (!text || this.stopped) return;
    this.clips.push(fetchClip(text, detectLang(text, this.lang)));
    this.wake?.();
  }

  private async run() {
    let i = 0;
    for (;;) {
      if (this.stopped) return;
      if (i >= this.clips.length) {
        if (this.ended) return;
        await new Promise<void>((r) => (this.wake = r));
        this.wake = null;
        continue;
      }
      const clip = await this.clips[i++];
      if (this.stopped) return;
      await this.play(clip);
    }
  }

  private play(clip: Clip): Promise<void> {
    return new Promise((resolve) => {
      if (!clip.text) return resolve();
      if (clip.url) {
        const url = clip.url;
        const audio = new Audio(url);
        this.audio = audio;
        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          URL.revokeObjectURL(url);
          resolve();
        };
        audio.onended = finish;
        audio.onerror = finish;
        audio.onpause = () => {
          if (this.stopped) finish();
        };
        audio.play().catch(finish);
        return;
      }
      // device voice (natural voice not set up / not available)
      if (!("speechSynthesis" in window)) return resolve();
      const u = new SpeechSynthesisUtterance(clip.text);
      u.lang = clip.lang === "de" ? "de-DE" : "en-GB";
      const voice = speechSynthesis.getVoices().find((v) => v.lang.startsWith(clip.lang) && v.localService);
      if (voice) u.voice = voice;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      speechSynthesis.speak(u);
    });
  }
}

// Position after the next complete sentence (or -1). Not after "1." in lists; at least ~30 characters.
function nextSentenceEnd(s: string): number {
  const re = /([.!?…:])(\s+)|\n+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const end = m.index + m[0].length;
    if (end < 30) continue;
    if (m[1] && /\d/.test(s[m.index - 1] ?? "")) continue; // "1. ", "2. "
    return end;
  }
  return -1;
}

let naturalVoiceAvailable: boolean | null = null; // remembered after the first try

async function fetchClip(text: string, lang: "de" | "en"): Promise<Clip> {
  const plain = text
    .replace(/\[\d+\]/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#*`_>|]/g, "")
    .trim();
  if (!plain) return { text: "", lang };
  if (naturalVoiceAvailable === false) return { text: plain, lang };
  try {
    const res = await fetch("/api/voice/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(20000), // bad internet: read this sentence with the device voice instead
    });
    if (!res.ok) {
      if (res.status === 503) naturalVoiceAvailable = false;
      return { text: plain, lang };
    }
    naturalVoiceAvailable = true;
    return { url: URL.createObjectURL(await res.blob()), text: plain, lang };
  } catch {
    return { text: plain, lang };
  }
}
