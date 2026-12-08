import type { Category, Conversion, OptionDef } from "./types";
import { MB } from "./util";

const MEDIA_IN =
  "video/*,audio/*,.mp4,.m4v,.mov,.mkv,.webm,.avi,.mp3,.m4a,.wav,.ogg,.aac,.flac";
const AUDIO_IN = "audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac";
const mediaLimits = { warnBytes: 500 * MB, maxBytes: 2000 * MB };
const imageLimits = { warnBytes: 50 * MB, maxBytes: 200 * MB };

const bitrate: OptionDef = {
  key: "bitrate",
  label: "Audio quality",
  type: "select",
  default: "192",
  choices: [
    { value: "128", label: "128 kbps · smaller file" },
    { value: "192", label: "192 kbps · good" },
    { value: "256", label: "256 kbps · high" },
    { value: "320", label: "320 kbps · maximum" },
  ],
};

const quality = (def = 90): OptionDef => ({
  key: "quality",
  label: "Quality",
  type: "range",
  min: 50,
  max: 100,
  step: 5,
  default: def,
  suffix: "%",
});

function audioFromVideo(to: "mp3" | "m4a" | "wav"): Conversion {
  const label = to.toUpperCase();
  return {
    id: `mp4-to-${to}`,
    from: "MP4",
    to: label,
    category: "media",
    title: `MP4 to ${label}`,
    description: `Pull the audio out of a video and save it as ${label}. Works with MOV, MKV and WebM too.`,
    accept: MEDIA_IN,
    dropTitle: "Drop a video here or click to choose one",
    dropHint: "MP4, MOV, MKV, WebM and most audio files",
    multiple: true,
    options: to === "wav" ? [] : [bitrate],
    ...mediaLimits,
    note: "Large files use a lot of memory because everything happens in this tab.",
    load: async () => (await import("./engines/media")).audioExtractEngine(to),
  };
}

function image(
  from: "jpg" | "png" | "webp",
  to: "jpg" | "png" | "webp",
): Conversion {
  const accept = {
    jpg: "image/jpeg,.jpg,.jpeg",
    png: "image/png,.png",
    webp: "image/webp,.webp",
  }[from];
  return {
    id: `${from}-to-${to}`,
    from: from.toUpperCase(),
    to: to.toUpperCase(),
    category: "image",
    title: `${from.toUpperCase()} to ${to.toUpperCase()}`,
    description:
      to === "jpg"
        ? `Convert ${from.toUpperCase()} images to JPG. Transparent areas turn white.`
        : `Convert ${from.toUpperCase()} images to ${to.toUpperCase()}${to === "png" ? " without losing quality" : ""}.`,
    accept,
    dropTitle: `Drop ${from.toUpperCase()} images here or click to choose`,
    dropHint: "You can pick several at once",
    multiple: true,
    options: to === "png" ? [] : [quality(90)],
    ...imageLimits,
    load: async () => (await import("./engines/image")).imageEngine(to),
  };
}

function pdfToImage(to: "jpg" | "png"): Conversion {
  return {
    id: `pdf-to-${to}`,
    from: "PDF",
    to: to.toUpperCase(),
    category: "document",
    title: `PDF to ${to.toUpperCase()}`,
    description: `Turn every page of a PDF into a ${to.toUpperCase()} image. Several pages download as one ZIP.`,
    accept: "application/pdf,.pdf",
    dropTitle: "Drop a PDF here or click to choose one",
    dropHint: "One PDF at a time. Password-protected files aren't supported.",
    multiple: false,
    options: [
      {
        key: "dpi",
        label: "Resolution",
        type: "select",
        default: "150",
        choices: [
          { value: "100", label: "100 dpi · small, for screens" },
          { value: "150", label: "150 dpi · good for most uses" },
          { value: "220", label: "220 dpi · sharp" },
          { value: "300", label: "300 dpi · print quality" },
        ],
      },
      ...(to === "jpg" ? [quality(90)] : []),
      {
        key: "pages",
        label: "Pages",
        type: "text",
        default: "",
        placeholder: "All pages. Or try 1-3, 5",
        hint: "Leave empty to convert every page.",
      },
    ],
    warnBytes: 100 * MB,
    maxBytes: 500 * MB,
    load: async () => (await import("./engines/pdf")).pdfToImageEngine(to),
  };
}

const imagesToPdf: Conversion = {
  id: "jpg-to-pdf",
  from: "JPG",
  to: "PDF",
  category: "document",
  title: "JPG / PNG to PDF",
  description:
    "Combine one or more images into a single PDF, in the order you choose.",
  accept: "image/*,.jpg,.jpeg,.png,.webp",
  dropTitle: "Drop images here or click to choose",
  dropHint: "JPG, PNG or WebP. Each image becomes one page.",
  multiple: true,
  ordered: true,
  options: [
    {
      key: "pageSize",
      label: "Page size",
      type: "select",
      default: "fit",
      choices: [
        { value: "fit", label: "Match each image" },
        { value: "a4", label: "A4" },
        { value: "letter", label: "US Letter" },
      ],
    },
    {
      key: "quality",
      label: "File size",
      type: "select",
      default: "original",
      choices: [
        { value: "original", label: "Keep full quality" },
        { value: "small", label: "Smaller file (max 2000 px)" },
      ],
    },
  ],
  ...imageLimits,
  load: async () => (await import("./engines/pdf")).imagesToPdfEngine(),
};

const audioToVideo: Conversion = {
  id: "mp3-to-mp4",
  from: "MP3",
  to: "MP4",
  category: "media",
  title: "MP3 to MP4",
  description:
    "Turn audio into a video with a still image or plain colour, handy for sharing podcasts and music.",
  accept: AUDIO_IN,
  dropTitle: "Drop audio here or click to choose",
  dropHint: "MP3, M4A, WAV, OGG or FLAC",
  multiple: true,
  extraFile: {
    label: "Cover image (optional)",
    accept: "image/*,.jpg,.jpeg,.png,.webp",
    hint: "Shown for the whole video. Leave empty for a plain background.",
  },
  options: [
    {
      key: "background",
      label: "Background",
      type: "select",
      default: "#000000",
      choices: [
        { value: "#000000", label: "Black" },
        { value: "#16233b", label: "Navy" },
        { value: "#0f7c83", label: "Teal" },
        { value: "#ffffff", label: "White" },
      ],
    },
    {
      key: "size",
      label: "Video size",
      type: "select",
      default: "720",
      choices: [
        { value: "720", label: "720p · faster" },
        { value: "1080", label: "1080p · sharper" },
      ],
    },
  ],
  ...mediaLimits,
  load: async () => (await import("./engines/media")).audioToVideoEngine(),
};

export const conversions: Conversion[] = [
  audioFromVideo("mp3"),
  audioToVideo,
  audioFromVideo("m4a"),
  audioFromVideo("wav"),
  pdfToImage("jpg"),
  pdfToImage("png"),
  imagesToPdf,
  image("jpg", "png"),
  image("png", "jpg"),
  image("webp", "jpg"),
  image("webp", "png"),
  image("jpg", "webp"),
  image("png", "webp"),
];

export const categories: { id: Category; label: string; blurb: string }[] = [
  {
    id: "media",
    label: "Audio & video",
    blurb: "Extract audio or build a video from sound.",
  },
  { id: "document", label: "Documents", blurb: "Move between PDF and images." },
  { id: "image", label: "Images", blurb: "Switch between JPG, PNG and WebP." },
];

export const findConversion = (id?: string) =>
  conversions.find((c) => c.id === id);
