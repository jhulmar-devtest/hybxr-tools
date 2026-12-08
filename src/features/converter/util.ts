import { zipSync } from "fflate";
import type { OutputFile } from "./types";

export const MB = 1024 * 1024;

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < MB) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * MB) return `${(n / MB).toFixed(n < 10 * MB ? 1 : 0)} MB`;
  return `${(n / (1024 * MB)).toFixed(1)} GB`;
}

export function baseName(name: string) {
  const i = name.lastIndexOf(".");
  return (i > 0 ? name.slice(0, i) : name).replace(/[\\/:*?"<>|]+/g, "_");
}

export function extOf(name: string) {
  const i = name.lastIndexOf(".");
  return i > 0 ? name.slice(i + 1).toLowerCase() : "";
}

export class CancelledError extends Error {
  constructor() {
    super("Cancelled.");
    this.name = "CancelledError";
  }
}

export function throwIfAborted(signal: AbortSignal) {
  if (signal.aborted) throw new CancelledError();
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("The browser couldn't create the image.")),
      type,
      quality,
    ),
  );
}

/** Make output names unique so a zip never overwrites entries. */
export function uniqueName(name: string, taken: Set<string>) {
  if (!taken.has(name)) {
    taken.add(name);
    return name;
  }
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let n = 2;
  while (taken.has(`${stem} (${n})${ext}`)) n++;
  const next = `${stem} (${n})${ext}`;
  taken.add(next);
  return next;
}

export async function zipOutputs(files: OutputFile[]): Promise<Blob> {
  const entries: Record<string, Uint8Array> = {};
  const taken = new Set<string>();
  for (const f of files) {
    entries[uniqueName(f.name, taken)] = new Uint8Array(
      await f.blob.arrayBuffer(),
    );
  }
  // Images, MP3 and MP4 are already compressed, so just store them.
  const zipped = zipSync(entries, { level: 0 });
  return new Blob([zipped as unknown as BlobPart], { type: "application/zip" });
}

export function matchesAccept(file: File, accept: string) {
  const name = file.name.toLowerCase();
  return accept
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .some((t) =>
      t.startsWith(".")
        ? name.endsWith(t)
        : t.endsWith("/*")
          ? file.type.toLowerCase().startsWith(t.slice(0, -1))
          : file.type.toLowerCase() === t,
    );
}

/** Draw an image to a canvas, optionally shrinking it so its longest side fits `maxSide`. */
export async function fileToCanvas(
  file: Blob,
  opts: { maxSide?: number; background?: string } = {},
) {
  const bitmap = await createImageBitmap(file); // respects EXIF rotation
  try {
    const k =
      opts.maxSide && Math.max(bitmap.width, bitmap.height) > opts.maxSide
        ? opts.maxSide / Math.max(bitmap.width, bitmap.height)
        : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * k));
    canvas.height = Math.max(1, Math.round(bitmap.height * k));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas isn't available in this browser.");
    if (opts.background) {
      ctx.fillStyle = opts.background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    bitmap.close();
  }
}
