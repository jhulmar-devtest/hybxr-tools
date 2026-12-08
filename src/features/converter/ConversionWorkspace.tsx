import { useEffect, useMemo, useRef, useState } from "react";
import type { Conversion, OptionDef, Options, OutputFile } from "./types";
import { CancelledError, formatBytes, matchesAccept, zipOutputs } from "./util";

type Result = OutputFile & { url: string };
type Status = "idle" | "running" | "done" | "error";

const defaults = (defs: OptionDef[]): Options =>
  Object.fromEntries(defs.map((d) => [d.key, d.default]));

const btnPrimary =
  "min-h-11 w-full rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-200 disabled:cursor-not-allowed disabled:opacity-50";
const btnDark =
  "min-h-11 w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-300";
const btnSmall =
  "inline-flex min-h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-100 disabled:cursor-not-allowed disabled:opacity-40";
const field =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 shadow-sm outline-none transition focus:border-teal-400 focus:ring-4 focus:ring-teal-100";
const selectStyle = {
  appearance: "none" as const,
  paddingRight: "2.5rem",
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%230f7c83' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
  backgroundRepeat: "no-repeat",
  backgroundPosition: "right 0.75rem center",
  backgroundSize: "16px",
};

function Badge({ children }: { children: string }) {
  return (
    <span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-50 text-sm font-bold text-teal-600">
      {children}
    </span>
  );
}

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
      <Badge>{n}</Badge>
    </div>
  );
}

export default function ConversionWorkspace({ conv }: { conv: Conversion }) {
  const [files, setFiles] = useState<File[]>([]);
  const [extra, setExtra] = useState<File | null>(null);
  const [options, setOptions] = useState<Options>(() => defaults(conv.options));
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [zipping, setZipping] = useState(false);
  const [dragging, setDragging] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const extraInput = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<Result[]>([]);
  resultsRef.current = results;

  useEffect(
    () => () => {
      abort.current?.abort();
      resultsRef.current.forEach((r) => URL.revokeObjectURL(r.url));
    },
    [],
  );

  const totalBytes = useMemo(
    () => files.reduce((n, f) => n + f.size, 0),
    [files],
  );
  const running = status === "running";

  function clearResults() {
    results.forEach((r) => URL.revokeObjectURL(r.url));
    setResults([]);
  }

  function addFiles(list: FileList | File[] | null) {
    if (!list) return;
    const incoming = Array.from(list);
    const ok: File[] = [];
    const problems: string[] = [];
    for (const f of incoming) {
      if (!matchesAccept(f, conv.accept))
        problems.push(`${f.name} isn't a supported file type.`);
      else if (f.size > conv.maxBytes)
        problems.push(
          `${f.name} is ${formatBytes(f.size)}. The limit here is ${formatBytes(conv.maxBytes)}.`,
        );
      else ok.push(f);
    }
    if (ok.length) {
      setFiles((prev) => (conv.multiple ? [...prev, ...ok] : ok.slice(0, 1)));
      clearResults();
      setStatus("idle");
    }
    setMessage(problems.join(" "));
    if (problems.length && !ok.length) setStatus("error");
  }

  function move(i: number, d: -1 | 1) {
    setFiles((prev) => {
      const next = [...prev];
      const j = i + d;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }

  async function convert() {
    if (!files.length) return;
    clearResults();
    const ctl = new AbortController();
    abort.current = ctl;
    setStatus("running");
    setProgress(null);
    setMessage("Getting ready…");
    try {
      const engine = await conv.load();
      // Race against the abort signal so Cancel responds immediately, even
      // while the engine is still downloading.
      const cancelled = new Promise<never>((_, reject) =>
        ctl.signal.addEventListener(
          "abort",
          () => reject(new CancelledError()),
          { once: true },
        ),
      );
      const job = engine.run({
        files,
        extra,
        options,
        signal: ctl.signal,
        progress: (f, m) => {
          if (ctl.signal.aborted) return;
          setProgress(f);
          if (m) setMessage(m);
        },
      });
      job.catch(() => undefined);
      const out = await Promise.race([job, cancelled]);
      if (ctl.signal.aborted) throw new CancelledError();
      setResults(out.map((o) => ({ ...o, url: URL.createObjectURL(o.blob) })));
      setStatus("done");
      setProgress(null);
      setMessage(
        `Done. ${out.length} file${out.length === 1 ? "" : "s"} ready to download.`,
      );
    } catch (error) {
      setProgress(null);
      if (ctl.signal.aborted || error instanceof CancelledError) {
        setStatus("idle");
        setMessage("Cancelled.");
      } else {
        console.error(error);
        setStatus("error");
        setMessage(
          error instanceof Error && error.message
            ? error.message
            : "Something went wrong during conversion.",
        );
      }
    } finally {
      abort.current = null;
    }
  }

  async function downloadZip() {
    setZipping(true);
    try {
      const blob = await zipOutputs(results);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${conv.id}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } finally {
      setZipping(false);
    }
  }

  const warn = totalBytes > conv.warnBytes;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      {/* ---------- 1 · Files ---------- */}
      <section
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
        aria-label="Choose files"
      >
        <CardHead
          title="Your files"
          sub={conv.multiple ? "Add one or more files" : "Add one file"}
          n="01"
        />
        <div className="space-y-4 p-4 sm:p-5">
          <p className="flex items-center gap-2 text-xs text-slate-500">
            <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
            Files stay in this browser. Nothing is uploaded.
          </p>

          <div
            role="button"
            tabIndex={0}
            aria-label={conv.dropTitle}
            onClick={() => fileInput.current?.click()}
            onKeyDown={(e) =>
              (e.key === "Enter" || e.key === " ") &&
              (e.preventDefault(), fileInput.current?.click())
            }
            onDragOver={(e) => (e.preventDefault(), setDragging(true))}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              addFiles(e.dataTransfer.files);
            }}
            className={`group flex cursor-pointer flex-col items-center justify-center gap-4 rounded-xl border border-dashed px-6 py-9 text-center shadow-sm transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-200 sm:flex-row sm:gap-5 sm:px-8 sm:py-8 ${
              dragging
                ? "border-teal-500 bg-[#e8f1f1]"
                : "border-slate-300 bg-white hover:border-teal-400 hover:bg-teal-50/60"
            }`}
          >
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-teal-50 text-teal-600 transition group-hover:bg-teal-100">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                className="h-7 w-7"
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
            <span className="flex flex-col gap-1 text-left max-sm:text-center">
              <span className="text-base font-semibold text-slate-900">
                {conv.dropTitle}
              </span>
              <span className="text-sm text-slate-500">{conv.dropHint}</span>
            </span>
            <span className="rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition group-hover:bg-teal-700 sm:ml-auto">
              Choose {conv.multiple ? "files" : "file"}
            </span>
            <input
              ref={fileInput}
              type="file"
              className="hidden"
              accept={conv.accept}
              multiple={conv.multiple}
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

          {files.length > 0 && (
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
              {files.map((f, i) => (
                <li
                  key={`${f.name}-${i}`}
                  className="flex items-center gap-3 bg-white px-3 py-2.5"
                >
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-slate-100 text-[11px] font-bold text-slate-500">
                    {conv.ordered ? i + 1 : "•"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-800">
                      {f.name}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {formatBytes(f.size)}
                    </span>
                  </span>
                  {conv.ordered && files.length > 1 && (
                    <>
                      <button
                        type="button"
                        className={btnSmall}
                        disabled={running || i === 0}
                        onClick={() => move(i, -1)}
                        aria-label={`Move ${f.name} up`}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className={btnSmall}
                        disabled={running || i === files.length - 1}
                        onClick={() => move(i, 1)}
                        aria-label={`Move ${f.name} down`}
                      >
                        ↓
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className={btnSmall}
                    disabled={running}
                    onClick={() => (
                      setFiles((p) => p.filter((_, k) => k !== i)),
                      clearResults()
                    )}
                    aria-label={`Remove ${f.name}`}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}

          {warn && (
            <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900">
              That's {formatBytes(totalBytes)} in total. Large files can be slow
              and may run out of memory. Closing other tabs helps.
            </p>
          )}

          {conv.extraFile && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <p className="text-xs font-semibold text-slate-600">
                {conv.extraFile.label}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {conv.extraFile.hint}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={btnSmall}
                  disabled={running}
                  onClick={() => extraInput.current?.click()}
                >
                  {extra ? "Change image" : "Choose image"}
                </button>
                {extra && (
                  <>
                    <span className="min-w-0 truncate text-xs text-slate-600">
                      {extra.name}
                    </span>
                    <button
                      type="button"
                      className={btnSmall}
                      disabled={running}
                      onClick={() => setExtra(null)}
                    >
                      Remove
                    </button>
                  </>
                )}
              </div>
              <input
                ref={extraInput}
                type="file"
                className="hidden"
                accept={conv.extraFile.accept}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f && matchesAccept(f, conv.extraFile!.accept))
                    setExtra(f);
                  e.target.value = "";
                }}
              />
            </div>
          )}
        </div>
      </section>

      {/* ---------- 2 · Convert ---------- */}
      <section
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
        aria-label="Convert"
      >
        <CardHead title="Convert" sub={`${conv.from} → ${conv.to}`} n="02" />
        <div className="p-4 sm:p-5">
          {conv.options.length > 0 && (
            <div className="space-y-4">
              {conv.options.map((o) => {
                const id = `opt-${o.key}`;
                return (
                  <div key={o.key}>
                    <label
                      htmlFor={id}
                      className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-600"
                    >
                      {o.label}
                      {o.type === "range" && (
                        <span className="font-medium text-slate-500">
                          {options[o.key]}
                          {o.suffix}
                        </span>
                      )}
                    </label>
                    {o.type === "select" && (
                      <select
                        id={id}
                        disabled={running}
                        className={`${field} cursor-pointer`}
                        style={selectStyle}
                        value={String(options[o.key])}
                        onChange={(e) =>
                          setOptions((p) => ({ ...p, [o.key]: e.target.value }))
                        }
                      >
                        {o.choices.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    )}
                    {o.type === "range" && (
                      <input
                        id={id}
                        type="range"
                        disabled={running}
                        min={o.min}
                        max={o.max}
                        step={o.step}
                        value={Number(options[o.key])}
                        onChange={(e) =>
                          setOptions((p) => ({
                            ...p,
                            [o.key]: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-teal-600"
                      />
                    )}
                    {o.type === "text" && (
                      <input
                        id={id}
                        type="text"
                        disabled={running}
                        placeholder={o.placeholder}
                        value={String(options[o.key])}
                        onChange={(e) =>
                          setOptions((p) => ({ ...p, [o.key]: e.target.value }))
                        }
                        className={field}
                      />
                    )}
                    {"hint" in o && o.hint && (
                      <p className="mt-1.5 text-xs text-slate-500">{o.hint}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className={conv.options.length ? "mt-5" : ""}>
            {running ? (
              <button
                type="button"
                className={btnDark}
                onClick={() => abort.current?.abort()}
              >
                Cancel
              </button>
            ) : (
              <button
                type="button"
                className={btnPrimary}
                disabled={!files.length}
                onClick={convert}
              >
                {files.length > 1 && !conv.ordered
                  ? `Convert ${files.length} files`
                  : `Convert to ${conv.to}`}
              </button>
            )}
          </div>

          <div className="mt-3">
            <p
              role="status"
              aria-live="polite"
              className={`min-h-5 text-xs ${status === "error" ? "text-red-600" : "text-slate-500"}`}
            >
              {message ||
                (files.length
                  ? "Ready when you are."
                  : "Choose a file to get started.")}
            </p>
            {running &&
              (progress == null ? (
                <progress className="mt-2 w-full accent-teal-600" max={1} />
              ) : (
                <progress
                  className="mt-2 w-full accent-teal-600"
                  max={1}
                  value={Math.min(1, Math.max(0, progress))}
                />
              ))}
          </div>

          {conv.note && (
            <p className="mt-3 text-xs leading-5 text-slate-500">{conv.note}</p>
          )}
        </div>

        {results.length > 0 && (
          <div className="border-t border-slate-100 p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-900">Your files</p>
              {results.length > 1 && (
                <button
                  type="button"
                  className={btnSmall}
                  disabled={zipping}
                  onClick={downloadZip}
                >
                  {zipping ? "Zipping…" : "Download all (.zip)"}
                </button>
              )}
            </div>
            <ul className="max-h-[28rem] space-y-2 overflow-y-auto pr-0.5">
              {results.map((r) => (
                <li
                  key={r.url}
                  className="rounded-xl border border-slate-200 bg-white p-3"
                >
                  <div className="flex items-center gap-3">
                    {r.blob.type.startsWith("image/") && (
                      <img
                        src={r.url}
                        alt=""
                        loading="lazy"
                        className="h-12 w-12 shrink-0 rounded-lg border border-slate-100 bg-slate-50 object-cover"
                      />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-800">
                        {r.name}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {formatBytes(r.blob.size)}
                      </span>
                    </span>
                    <a
                      href={r.url}
                      download={r.name}
                      className="inline-flex min-h-9 items-center justify-center rounded-lg bg-teal-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-200"
                    >
                      Download
                    </a>
                  </div>
                  {r.blob.type.startsWith("audio/") && results.length <= 5 && (
                    <audio controls src={r.url} className="mt-2 w-full" />
                  )}
                  {r.blob.type.startsWith("video/") && results.length <= 3 && (
                    <video
                      controls
                      src={r.url}
                      className="mt-2 max-h-56 w-full rounded-lg bg-black"
                    />
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
