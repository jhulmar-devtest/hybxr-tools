export type Chunk = { text: string; timestamp: [number | null, number | null] };
export type Cue = { s: number; e: number; t: string };

export const LANGUAGES = [
  "english",
  "tagalog",
  "spanish",
  "french",
  "german",
  "japanese",
  "korean",
  "chinese",
  "portuguese",
  "indonesian",
  "hindi",
  "arabic",
  "russian",
  "italian",
];

export const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function clock(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${p(m)}:${p(r)}` : `${p(m)}:${p(r)}`;
}

/** Edited caption cues → readable paragraphs (a pause of 1.5 s+ starts a new one). */
export function cuesToText(cues: Cue[]) {
  const paragraphs: string[] = [];
  let current: string[] = [];
  let prevEnd = 0;
  for (const c of cues) {
    const text = c.t.replace(/\s+/g, " ").trim();
    if (!text) continue;
    if (current.length && c.s - prevEnd > 1.5) {
      paragraphs.push(current.join(" "));
      current = [];
    }
    current.push(text);
    prevEnd = c.e;
  }
  if (current.length) paragraphs.push(current.join(" "));
  return paragraphs.join("\n\n");
}

/** Whisper output → plain text, optionally one `[mm:ss]` line per segment. */
export function transcriptText(
  text: string | undefined,
  chunks: Chunk[] | undefined,
  withTimestamps: boolean,
) {
  if (withTimestamps && chunks?.length) {
    return chunks
      .map((c) => ({ t: c.text.trim(), s: c.timestamp?.[0] ?? 0 }))
      .filter((c) => c.t)
      .map((c) => `[${clock(c.s)}] ${c.t}`)
      .join("\n");
  }
  return (text ?? chunks?.map((c) => c.text).join(" ") ?? "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** Decode any audio/video file to 16 kHz mono, which is what Whisper expects. */
export async function decodeAudio(file: File, normalize: boolean) {
  const decoded = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(
    await file.arrayBuffer(),
  );
  const n = decoded.length;
  const out = new Float32Array(n);
  const channels = decoded.numberOfChannels;
  for (let c = 0; c < channels; c++) {
    const x = decoded.getChannelData(c);
    for (let i = 0; i < n; i++) out[i] += x[i] / channels;
  }
  if (normalize) {
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
    if (peak > 0.001) {
      const gain = Math.min(0.9 / peak, 8);
      for (let i = 0; i < n; i++) out[i] *= gain;
    }
  }
  return out;
}

type Job = {
  audio: Float32Array;
  model: string;
  gpu: boolean;
  language?: string;
  timestamps: boolean;
};
type Events = {
  onLoad?: () => void;
  onDownload?: (percent: number) => void;
  onRun?: (device: "gpu" | "cpu") => void;
};

/** Thin wrapper around asr.worker.js so the page never freezes while transcribing. */
export class AsrRunner {
  private worker: Worker | null = null;
  private reject: ((e: Error) => void) | null = null;

  run(job: Job, events: Events = {}) {
    return new Promise<{ text: string; chunks?: Chunk[] }>(
      (resolve, reject) => {
        this.reject = reject;
        try {
          if (!this.worker) {
            this.worker = new Worker(
              new URL("./asr.worker.js", import.meta.url),
              {
                type: "module",
              },
            );
          }
        } catch (error) {
          this.worker = null;
          reject(
            new Error(
              `Could not start the transcription worker: ${error instanceof Error ? error.message : error}`,
            ),
          );
          return;
        }
        const worker = this.worker;
        worker.onmessage = ({ data }) => {
          if (!data) return;
          if (data.t === "load") events.onLoad?.();
          else if (data.t === "dl") {
            const p = Number(data.p);
            if (Number.isFinite(p))
              events.onDownload?.(Math.max(0, Math.min(100, p)));
          } else if (data.t === "run")
            events.onRun?.(data.dev === "gpu" ? "gpu" : "cpu");
          else if (data.t === "done")
            resolve({ text: data.text ?? "", chunks: data.chunks });
          else if (data.t === "err")
            reject(new Error(data.m || "unknown worker error"));
        };
        worker.onerror = (e) => {
          e.preventDefault();
          this.cancel();
          reject(
            new Error(
              "The transcription worker stopped unexpectedly. Try again.",
            ),
          );
        };
        const opts: Record<string, unknown> = {
          // Word timestamps need an extra alignment pass, so plain text skips them.
          return_timestamps: job.timestamps ? true : false,
          chunk_length_s: 30,
          stride_length_s: 5,
          task: "transcribe",
        };
        if (job.language) opts.language = job.language;
        worker.postMessage(
          { model: job.model, gpu: job.gpu, audio: job.audio, opts },
          [job.audio.buffer],
        );
      },
    );
  }

  cancel() {
    this.worker?.terminate();
    this.worker = null;
    this.reject?.(new Error("Cancelled."));
    this.reject = null;
  }
}
