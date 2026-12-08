import { FFmpeg } from "@ffmpeg/ffmpeg";
// Self-hosted: Vite copies these into the build, so there is no CDN dependency.
import coreURL from "@ffmpeg/core?url";
import wasmURL from "@ffmpeg/core/wasm?url";
import type { Engine, OutputFile, RunContext } from "../types";
import {
  baseName,
  canvasToBlob,
  CancelledError,
  extOf,
  throwIfAborted,
} from "../util";

let instance: FFmpeg | null = null;

async function getFFmpeg(progress: RunContext["progress"]) {
  if (instance?.loaded) return instance;
  progress(null, "Loading the converter engine (first time only, ~30 MB)…");
  const ff = new FFmpeg();
  await ff.load({ coreURL, wasmURL });
  instance = ff;
  return ff;
}

async function withFFmpeg(
  ctx: RunContext,
  job: (
    ff: FFmpeg,
    setIndex: (i: number, n: number) => void,
  ) => Promise<OutputFile[]>,
) {
  const { signal, progress } = ctx;
  throwIfAborted(signal);
  const ff = await getFFmpeg(progress);
  throwIfAborted(signal); // cancelled while the engine was loading
  const onAbort = () => {
    ff.terminate(); // stops ffmpeg immediately; a fresh engine loads next time
    if (instance === ff) instance = null;
  };
  signal.addEventListener("abort", onAbort, { once: true });
  let current = 0;
  let total = 1;
  const handler = ({ progress: p }: { progress: number }) => {
    const f = Number.isFinite(p) && p > 0 && p <= 1 ? p : null;
    progress(f == null ? null : (current + f) / total);
  };
  ff.on("progress", handler);
  try {
    return await job(ff, (i, n) => {
      current = i;
      total = n;
    });
  } catch (error) {
    if (signal.aborted) throw new CancelledError();
    throw error;
  } finally {
    signal.removeEventListener("abort", onAbort);
    if (!signal.aborted) ff.off("progress", handler);
  }
}

async function runFile(
  ff: FFmpeg,
  input: File,
  inName: string,
  outName: string,
  args: string[],
  mime: string,
  extraFiles: string[] = [],
) {
  await ff.writeFile(inName, new Uint8Array(await input.arrayBuffer()));
  try {
    const code = await ff.exec(args);
    if (code !== 0) {
      throw new Error(
        `${input.name} couldn't be converted. It may have no audio track or use a format this converter can't read.`,
      );
    }
    const data = (await ff.readFile(outName)) as Uint8Array;
    return new Blob([data as unknown as BlobPart], { type: mime });
  } finally {
    for (const name of [inName, outName, ...extraFiles]) {
      try {
        await ff.deleteFile(name);
      } catch {
        /* already gone */
      }
    }
  }
}

const AUDIO = {
  mp3: { mime: "audio/mpeg", codec: ["-c:a", "libmp3lame"] },
  m4a: { mime: "audio/mp4", codec: ["-c:a", "aac"] },
  wav: { mime: "audio/wav", codec: ["-c:a", "pcm_s16le"] },
} as const;

/** Video (or any audio file) → audio. */
export function audioExtractEngine(format: keyof typeof AUDIO): Engine {
  return {
    run: (ctx) =>
      withFFmpeg(ctx, async (ff, setIndex) => {
        const out: OutputFile[] = [];
        const { files, options, progress } = ctx;
        for (let i = 0; i < files.length; i++) {
          throwIfAborted(ctx.signal);
          setIndex(i, files.length);
          const file = files[i];
          progress(i / files.length, `Converting ${file.name}…`);
          const inName = `in-${i}.${extOf(file.name) || "bin"}`;
          const outName = `out-${i}.${format}`;
          const args = ["-i", inName, "-vn", ...AUDIO[format].codec];
          if (format !== "wav") args.push("-b:a", `${options.bitrate ?? 192}k`);
          const blob = await runFile(
            ff,
            file,
            inName,
            outName,
            [...args, outName],
            AUDIO[format].mime,
          );
          out.push({ name: `${baseName(file.name)}.${format}`, blob });
        }
        progress(1);
        return out;
      }),
  };
}

const SIZES = { "720": [1280, 720], "1080": [1920, 1080] } as const;

/** Audio → MP4: a still picture (or plain colour) shown for the length of the audio. */
export function audioToVideoEngine(): Engine {
  return {
    run: (ctx) =>
      withFFmpeg(ctx, async (ff, setIndex) => {
        const { files, extra, options, progress, signal } = ctx;
        const [w, h] = SIZES[String(options.size) === "1080" ? "1080" : "720"];
        // Draw the cover with canvas, then ffmpeg only needs to loop one PNG.
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const g = canvas.getContext("2d");
        if (!g) throw new Error("Canvas isn't available in this browser.");
        g.fillStyle = String(options.background ?? "#000000");
        g.fillRect(0, 0, w, h);
        if (extra) {
          let bmp: ImageBitmap;
          try {
            bmp = await createImageBitmap(extra);
          } catch {
            throw new Error("The cover image couldn't be opened.");
          }
          const k = Math.min(w / bmp.width, h / bmp.height);
          const dw = bmp.width * k;
          const dh = bmp.height * k;
          g.drawImage(bmp, (w - dw) / 2, (h - dh) / 2, dw, dh);
          bmp.close();
        }
        const cover = new Uint8Array(
          await (await canvasToBlob(canvas, "image/png")).arrayBuffer(),
        );
        await ff.writeFile("cover.png", cover);

        const out: OutputFile[] = [];
        try {
          for (let i = 0; i < files.length; i++) {
            throwIfAborted(signal);
            setIndex(i, files.length);
            const file = files[i];
            progress(i / files.length, `Creating video from ${file.name}…`);
            const inName = `in-${i}.${extOf(file.name) || "bin"}`;
            const outName = `out-${i}.mp4`;
            const blob = await runFile(
              ff,
              file,
              inName,
              outName,
              [
                "-loop",
                "1",
                "-framerate",
                "5",
                "-i",
                "cover.png",
                "-i",
                inName,
                "-c:v",
                "libx264",
                "-tune",
                "stillimage",
                "-preset",
                "ultrafast",
                "-pix_fmt",
                "yuv420p",
                "-r",
                "5",
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                "-shortest",
                "-movflags",
                "+faststart",
                outName,
              ],
              "video/mp4",
            );
            out.push({ name: `${baseName(file.name)}.mp4`, blob });
          }
        } finally {
          try {
            await ff.deleteFile("cover.png");
          } catch {
            /* ignore */
          }
        }
        progress(1);
        return out;
      }),
  };
}
