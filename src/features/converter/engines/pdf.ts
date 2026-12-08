import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { PDFDocument } from "pdf-lib";
import type { Engine, OutputFile } from "../types";
import { baseName, canvasToBlob, fileToCanvas, throwIfAborted } from "../util";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

/** "1-3, 5, 8-" → [1,2,3,5,8,…]. Empty means every page. */
export function parsePageRange(input: string, total: number): number[] {
  const text = input.trim();
  if (!text) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set<number>();
  for (const part of text.split(",")) {
    const token = part.trim();
    const m = /^(\d+)?\s*(-)?\s*(\d+)?$/.exec(token);
    if (!token || !m || (!m[1] && !m[3])) {
      throw new Error(`"${token}" isn't a valid page range. Try 1-3, 5.`);
    }
    const a = m[1] ? Number(m[1]) : 1;
    const b = m[2] ? (m[3] ? Number(m[3]) : total) : a;
    if (a < 1 || b < a || b > total) {
      throw new Error(
        `This PDF has ${total} page${total === 1 ? "" : "s"}. Check "${token}".`,
      );
    }
    for (let p = a; p <= b; p++) pages.add(p);
  }
  return [...pages].sort((x, y) => x - y);
}

const MAX_SIDE = 10000;
const MAX_PIXELS = 60_000_000;

export function pdfToImageEngine(target: "jpg" | "png"): Engine {
  return {
    async run({ files, options, signal, progress }) {
      const file = files[0];
      progress(null, "Opening PDF…");
      const task = pdfjs.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
      });
      let doc: pdfjs.PDFDocumentProxy;
      try {
        doc = await task.promise;
      } catch (error) {
        const name = (error as { name?: string })?.name;
        if (name === "PasswordException") {
          throw new Error(
            "This PDF is password-protected. Remove the password first, then try again.",
          );
        }
        throw new Error("This file doesn't look like a valid PDF.");
      }
      try {
        const pages = parsePageRange(String(options.pages ?? ""), doc.numPages);
        const dpi = Number(options.dpi ?? 150);
        const quality = Number(options.quality ?? 90) / 100;
        const mime = target === "jpg" ? "image/jpeg" : "image/png";
        const digits = String(doc.numPages).length;
        const out: OutputFile[] = [];
        for (let i = 0; i < pages.length; i++) {
          throwIfAborted(signal);
          progress(
            i / pages.length,
            `Rendering page ${pages[i]} of ${doc.numPages}…`,
          );
          const page = await doc.getPage(pages[i]);
          const base = page.getViewport({ scale: 1 });
          let scale = dpi / 72;
          scale = Math.min(
            scale,
            MAX_SIDE / Math.max(base.width, base.height),
            Math.sqrt(MAX_PIXELS / (base.width * base.height)),
          );
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.floor(viewport.width));
          canvas.height = Math.max(1, Math.floor(viewport.height));
          await page.render({ canvas, viewport, background: "#ffffff" })
            .promise;
          const blob = await canvasToBlob(
            canvas,
            mime,
            target === "jpg" ? quality : undefined,
          );
          canvas.width = 0;
          page.cleanup();
          const suffix =
            pages.length === 1 && doc.numPages === 1
              ? ""
              : `-page-${String(pages[i]).padStart(digits, "0")}`;
          out.push({ name: `${baseName(file.name)}${suffix}.${target}`, blob });
        }
        progress(1);
        return out;
      } finally {
        void task.destroy();
      }
    },
  };
}

const PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792] } as const;

export function imagesToPdfEngine(): Engine {
  return {
    async run({ files, options, signal, progress }) {
      const pdf = await PDFDocument.create();
      const compress = options.quality === "small";
      const pageSize = String(options.pageSize ?? "fit");
      for (let i = 0; i < files.length; i++) {
        throwIfAborted(signal);
        const file = files[i];
        progress(i / files.length, `Adding ${file.name}…`);
        // Everything goes through a canvas so phone-photo rotation (EXIF) is applied.
        const asJpeg = file.type === "image/jpeg" || compress;
        let canvas: HTMLCanvasElement;
        try {
          canvas = await fileToCanvas(file, {
            maxSide: compress ? 2000 : undefined,
            background: asJpeg ? "#ffffff" : undefined,
          });
        } catch {
          throw new Error(`${file.name} couldn't be opened as an image.`);
        }
        const blob = await canvasToBlob(
          canvas,
          asJpeg ? "image/jpeg" : "image/png",
          asJpeg ? (compress ? 0.8 : 0.92) : undefined,
        );
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const image = asJpeg
          ? await pdf.embedJpg(bytes)
          : await pdf.embedPng(bytes);
        const { width: iw, height: ih } = image;
        canvas.width = 0;

        if (pageSize === "fit") {
          // 96 px per inch → 72 pt per inch
          const page = pdf.addPage([iw * 0.75, ih * 0.75]);
          page.drawImage(image, {
            x: 0,
            y: 0,
            width: iw * 0.75,
            height: ih * 0.75,
          });
        } else {
          const [w, h] = PAGE_SIZES[pageSize === "letter" ? "letter" : "a4"];
          const landscape = iw > ih;
          const pw = landscape ? h : w;
          const ph = landscape ? w : h;
          const margin = 24;
          const k = Math.min((pw - margin * 2) / iw, (ph - margin * 2) / ih);
          const dw = iw * k;
          const dh = ih * k;
          const page = pdf.addPage([pw, ph]);
          page.drawImage(image, {
            x: (pw - dw) / 2,
            y: (ph - dh) / 2,
            width: dw,
            height: dh,
          });
        }
      }
      progress(null, "Building PDF…");
      const saved = await pdf.save();
      progress(1);
      const name =
        files.length === 1
          ? `${baseName(files[0].name)}.pdf`
          : "combined-images.pdf";
      return [
        {
          name,
          blob: new Blob([saved as unknown as BlobPart], {
            type: "application/pdf",
          }),
        },
      ];
    },
  };
}
