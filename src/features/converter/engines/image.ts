import type { Engine } from "../types";
import { baseName, canvasToBlob, fileToCanvas, throwIfAborted } from "../util";

const MIME = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
} as const;

export function imageEngine(target: keyof typeof MIME): Engine {
  return {
    async run({ files, options, signal, progress }) {
      const out = [];
      const mime = MIME[target];
      const quality = Math.min(
        1,
        Math.max(0.1, Number(options.quality ?? 90) / 100),
      );
      for (let i = 0; i < files.length; i++) {
        throwIfAborted(signal);
        const file = files[i];
        progress(i / files.length, `Converting ${file.name}…`);
        let canvas: HTMLCanvasElement;
        try {
          canvas = await fileToCanvas(file, {
            // JPG has no transparency, so flatten onto white.
            background: target === "jpg" ? "#ffffff" : undefined,
          });
        } catch {
          throw new Error(
            `${file.name} couldn't be opened. Your browser may not support this image type.`,
          );
        }
        const blob = await canvasToBlob(
          canvas,
          mime,
          target === "png" ? undefined : quality,
        );
        canvas.width = 0;
        if (blob.type !== mime) {
          throw new Error(
            `This browser can't export ${target.toUpperCase()} files. Try Chrome, Edge or Firefox.`,
          );
        }
        out.push({ name: `${baseName(file.name)}.${target}`, blob });
      }
      progress(1);
      return out;
    },
  };
}
