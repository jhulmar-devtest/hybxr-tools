import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { usePageMeta } from "../../usePageMeta";
import {
  AsrRunner,
  LANGUAGES,
  cap,
  clock,
  decodeAudio,
  transcriptText,
} from "./transcript";

const field =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 shadow-sm outline-none transition focus:border-teal-400 focus:ring-4 focus:ring-teal-100 disabled:opacity-60";
const selectStyle = {
  appearance: "none" as const,
  paddingRight: "2.5rem",
  cursor: "pointer",
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%230f7c83' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
  backgroundRepeat: "no-repeat",
  backgroundPosition: "right 0.75rem center",
  backgroundSize: "16px",
};
const btnPrimary =
  "min-h-11 w-full rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-200 disabled:cursor-not-allowed disabled:opacity-50";
const btnDark =
  "min-h-11 w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-300";
const btnSmall =
  "inline-flex min-h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-100 disabled:cursor-not-allowed disabled:opacity-40";

function CardHead({
  title,
  sub,
  n,
}: {
  title: string;
  sub: string;
  n: string;
}) {
  return (
    <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
      <div>
        <p className="text-sm font-semibold text-slate-900">{title}</p>
        <p className="mt-0.5 text-xs text-slate-500">{sub}</p>
      </div>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-50 text-sm font-bold text-teal-600">
        {n}
      </span>
    </div>
  );
}

const MEDIA_EXT =
  /\.(mp4|m4v|mov|webm|mkv|avi|mp3|m4a|wav|ogg|aac|flac|opus)$/i;

export default function TranscriptTool() {
  usePageMeta(
    "Video to text: free transcript generator that runs in your browser · hybxr tools",
    "Turn a video or audio file into a text transcript. Free, private, runs in your browser with Whisper. Copy it or download a .txt file.",
  );
  const runner = useRef(new AsrRunner());
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<number>(0);
  const [file, setFile] = useState<File | null>(null);
  const [mediaUrl, setMediaUrl] = useState("");
  const [model, setModel] = useState("Xenova/whisper-base");
  const [lang, setLang] = useState("");
  const [stamps, setStamps] = useState(false);
  const [norm, setNorm] = useState(true);
  const [gpu, setGpu] = useState(false);
  const [hasGpu, setHasGpu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [text, setText] = useState("");
  const [summary, setSummary] = useState("");
  const [copied, setCopied] = useState(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    setHasGpu(typeof navigator !== "undefined" && "gpu" in navigator);
    const r = runner.current;
    return () => {
      r.cancel();
      window.clearInterval(timer.current);
    };
  }, []);
  useEffect(
    () => () => {
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    },
    [mediaUrl],
  );

  function pick(list: FileList | null) {
    const f = list?.[0];
    if (!f) return;
    if (
      !(
        f.type.startsWith("video/") ||
        f.type.startsWith("audio/") ||
        MEDIA_EXT.test(f.name)
      )
    ) {
      setError(true);
      setMessage(`${f.name} isn't a video or audio file.`);
      return;
    }
    setFile(f);
    setMediaUrl(URL.createObjectURL(f));
    setText("");
    setSummary("");
    setError(false);
    setMessage("");
  }

  async function start() {
    if (!file) return;
    setBusy(true);
    setError(false);
    setText("");
    setSummary("");
    setProgress(null);
    setMessage("Reading audio…");
    const t0 = performance.now();
    window.clearInterval(timer.current);
    let phase = "Reading audio…";
    const tick = () => {
      const s = Math.round((performance.now() - t0) / 1000);
      setMessage(`${phase} ${s}s`);
    };
    timer.current = window.setInterval(tick, 1000);
    try {
      const audio = await decodeAudio(file, norm);
      const seconds = audio.length / 16000;
      const result = await runner.current.run(
        { audio, model, gpu, language: lang || undefined, timestamps: stamps },
        {
          onLoad: () => {
            phase = "Loading the transcription model…";
            setProgress(null);
          },
          onDownload: (p) => {
            phase = `Downloading the model… ${Math.round(p)}%`;
            setProgress(p / 100);
          },
          onRun: (dev) => {
            phase = `Transcribing on ${dev === "gpu" ? "GPU" : "CPU"}…`;
            setProgress(null);
          },
        },
      );
      const out = transcriptText(result.text, result.chunks, stamps);
      const took = Math.round((performance.now() - t0) / 1000);
      setText(out);
      setMessage(
        out
          ? "Transcript ready. You can edit it before copying."
          : "No speech found.",
      );
      setSummary(
        `${out ? out.split(/\s+/).filter(Boolean).length : 0} words · ${clock(seconds)} of audio · took ${took}s`,
      );
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      if (m === "Cancelled.") setMessage("Cancelled.");
      else {
        setError(true);
        setMessage(
          /decode|EncodingError|unable/i.test(m)
            ? "Couldn't read the audio. Try an MP4 (H.264), WebM, MP3 or WAV file."
            : `Transcription failed: ${m}`,
        );
      }
    } finally {
      window.clearInterval(timer.current);
      setBusy(false);
      setProgress(null);
    }
  }

  function download() {
    const url = URL.createObjectURL(
      new Blob([text], { type: "text/plain;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(file?.name ?? "transcript").replace(/\.[^.]+$/, "")}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setMessage("Couldn't copy automatically. Select the text and copy it.");
    }
  }

  return (
    <div className="min-h-[calc(100vh-125px)] bg-[#f1f2f5] px-2 py-4 text-slate-900 sm:px-4 sm:py-6 lg:px-8">
      <div className="mx-auto mb-5 w-full max-w-[1440px] px-2 sm:px-0">
        <Link
          to="/"
          className="mb-3 inline-flex items-center gap-2 text-xs font-semibold text-slate-500 transition hover:text-teal-600"
        >
          <span aria-hidden="true">←</span> All tools
        </Link>
        <p className="eyebrow mb-1">Video · Tool 04</p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Video to Text
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          Turn a video or audio file into a plain text transcript. Need
          subtitles on the video instead?{" "}
          <Link
            to="/tools/auto-caption"
            className="font-semibold text-teal-700 hover:underline"
          >
            Use Auto Caption
          </Link>
          .
        </p>
      </div>

      <div className="mx-auto grid w-full max-w-[1440px] gap-4 lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start">
        {/* ---------- 1 · File & settings ---------- */}
        <section
          className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
          aria-label="Choose a file"
        >
          <CardHead title="Your file" sub="Video or audio" n="01" />
          <div className="space-y-4 p-4 sm:p-5">
            <p className="flex items-start gap-2 text-xs leading-5 text-slate-500">
              <span className="mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
              Your file stays in this browser. The Whisper model downloads from
              Hugging Face the first time you transcribe.
            </p>

            <div
              role="button"
              tabIndex={0}
              aria-label="Choose a video or audio file"
              onClick={() => !busy && input.current?.click()}
              onKeyDown={(e) =>
                (e.key === "Enter" || e.key === " ") &&
                (e.preventDefault(), !busy && input.current?.click())
              }
              onDragOver={(e) => (e.preventDefault(), setDragging(true))}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                if (!busy) pick(e.dataTransfer.files);
              }}
              className={`group flex cursor-pointer flex-col items-center gap-3 rounded-xl border border-dashed px-5 py-7 text-center shadow-sm transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-200 ${
                dragging
                  ? "border-teal-500 bg-[#e8f1f1]"
                  : "border-slate-300 bg-white hover:border-teal-400 hover:bg-teal-50/60"
              }`}
            >
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-teal-50 text-teal-600 transition group-hover:bg-teal-100">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-6 w-6"
                  stroke="currentColor"
                  strokeWidth="1.7"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 15.5v3A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-3"
                  />
                </svg>
              </span>
              <span className="text-sm font-semibold text-slate-900 break-all">
                {file
                  ? `${file.name} (click to change)`
                  : "Drop a video or audio file, or click to choose"}
              </span>
              {!file && (
                <span className="text-xs text-slate-500">
                  MP4, WebM, MOV, MP3, WAV, M4A and more
                </span>
              )}
              <input
                ref={input}
                type="file"
                accept="video/*,audio/*"
                className="hidden"
                onChange={(e) => {
                  pick(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>

            {mediaUrl &&
              file &&
              (file.type.startsWith("video/") ? (
                <video
                  src={mediaUrl}
                  controls
                  className="max-h-52 w-full rounded-xl bg-black"
                />
              ) : (
                <audio src={mediaUrl} controls className="w-full" />
              ))}

            <div>
              <label
                htmlFor="tt-model"
                className="mb-1.5 block text-xs font-semibold text-slate-600"
              >
                Transcription model
              </label>
              <select
                id="tt-model"
                disabled={busy}
                className={field}
                style={selectStyle}
                value={model}
                onChange={(e) => setModel(e.target.value)}
              >
                <option value="Xenova/whisper-tiny">
                  Tiny · fastest · ~40 MB
                </option>
                <option value="Xenova/whisper-base">
                  Base · balanced · ~80 MB
                </option>
                <option value="Xenova/whisper-small">
                  Small · more accurate · ~250 MB
                </option>
              </select>
            </div>
            <div>
              <label
                htmlFor="tt-lang"
                className="mb-1.5 block text-xs font-semibold text-slate-600"
              >
                Spoken language
              </label>
              <select
                id="tt-lang"
                disabled={busy}
                className={field}
                style={selectStyle}
                value={lang}
                onChange={(e) => setLang(e.target.value)}
              >
                <option value="">Auto-detect</option>
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {cap(l)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5">
              <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={stamps}
                  onChange={(e) => setStamps(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-teal-600"
                />
                <span>
                  Add timestamps
                  <span className="block text-xs text-slate-500">
                    One line per sentence, like [01:24] text. Slightly slower.
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={norm}
                  onChange={(e) => setNorm(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-teal-600"
                />
                <span>
                  Boost quiet audio
                  <span className="block text-xs text-slate-500">
                    Helps with soft or distant speech.
                  </span>
                </span>
              </label>
              {hasGpu && (
                <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={gpu}
                    onChange={(e) => setGpu(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-teal-600"
                  />
                  <span>
                    Use GPU
                    <span className="block text-xs text-slate-500">
                      Faster on supported devices. Falls back to CPU if it
                      fails.
                    </span>
                  </span>
                </label>
              )}
            </div>

            {busy ? (
              <button
                type="button"
                className={btnDark}
                onClick={() => runner.current.cancel()}
              >
                Cancel
              </button>
            ) : (
              <button
                type="button"
                className={btnPrimary}
                disabled={!file}
                onClick={start}
              >
                Generate transcript
              </button>
            )}
            <div>
              <p
                role="status"
                aria-live="polite"
                className={`min-h-5 text-xs ${error ? "text-red-600" : "text-slate-500"}`}
              >
                {message ||
                  (file
                    ? "Ready when you are."
                    : "Choose a file to get started.")}
              </p>
              {busy &&
                (progress == null ? (
                  <progress className="mt-2 w-full accent-teal-600" max={1} />
                ) : (
                  <progress
                    className="mt-2 w-full accent-teal-600"
                    max={1}
                    value={progress}
                  />
                ))}
            </div>
          </div>
        </section>

        {/* ---------- 2 · Transcript ---------- */}
        <section
          className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
          aria-label="Transcript"
        >
          <CardHead
            title="Transcript"
            sub={summary || "Your text appears here. You can edit it."}
            n="02"
          />
          <div className="p-4 sm:p-5">
            <label htmlFor="tt-text" className="sr-only">
              Transcript text
            </label>
            <textarea
              id="tt-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                busy
                  ? "Working on it…"
                  : "Generate a transcript and it will show up here."
              }
              className={`${field} min-h-[22rem] resize-y leading-6 lg:min-h-[28rem]`}
            />
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className={btnSmall}
                disabled={!text}
                onClick={copy}
              >
                {copied ? "Copied ✓" : "Copy text"}
              </button>
              <button
                type="button"
                className={btnSmall}
                disabled={!text}
                onClick={download}
              >
                Download .txt
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
