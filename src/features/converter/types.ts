export type Category = "media" | "document" | "image";

export type OptionDef =
  | {
      key: string;
      label: string;
      type: "select";
      choices: { value: string; label: string }[];
      default: string;
      hint?: string;
    }
  | {
      key: string;
      label: string;
      type: "range";
      min: number;
      max: number;
      step: number;
      default: number;
      suffix?: string;
    }
  | {
      key: string;
      label: string;
      type: "text";
      placeholder?: string;
      default: string;
      hint?: string;
    };

export type Options = Record<string, string | number>;

export type OutputFile = { name: string; blob: Blob };

export type RunContext = {
  files: File[];
  extra: File | null;
  options: Options;
  signal: AbortSignal;
  /** fraction 0–1, or null when the amount of work is unknown */
  progress: (fraction: number | null, message?: string) => void;
};

export type Engine = { run: (ctx: RunContext) => Promise<OutputFile[]> };

export type Conversion = {
  id: string;
  from: string;
  to: string;
  category: Category;
  title: string;
  description: string;
  /** same syntax as <input accept>: mime types, wildcards and extensions */
  accept: string;
  dropTitle: string;
  dropHint: string;
  multiple: boolean;
  /** show move up/down buttons (for conversions that combine files in order) */
  ordered?: boolean;
  extraFile?: { label: string; accept: string; hint: string };
  options: OptionDef[];
  warnBytes: number;
  maxBytes: number;
  note?: string;
  /** Engines are lazy-loaded so a PDF page never downloads ffmpeg. */
  load: () => Promise<Engine>;
};
