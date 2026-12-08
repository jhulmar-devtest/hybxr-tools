import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { mountCaptionTool } from "./captionController";
import markup from "./captionMarkup.html?raw";
import "./caption.css";

export default function CaptionTool() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host.current) return;
    return mountCaptionTool(host.current);
  }, []);

  return (
    <div className="min-h-[calc(100vh-125px)] bg-[#f1f2f5] px-2 py-4 text-slate-900   sm:px-4 sm:py-6 lg:px-8">
      <div className="mx-auto mb-5 grid w-full max-w-[1440px] grid-cols-1 items-end gap-2 px-2 sm:grid-cols-[1fr_auto] sm:px-0">
        <div>
          <Link
            to="/"
            className="mb-3 inline-flex items-center gap-2 text-xs font-semibold text-slate-500 transition hover:text-teal-600  "
          >
            <span aria-hidden="true">←</span> All tools
          </Link>
          <p className="eyebrow mb-1">Video · Tool 02</p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900  sm:text-4xl">
            Auto Caption
          </h1>
          <p className="mt-1 text-sm text-slate-500 ">
            Turn a video into editable captions, then export them your way.{" "}
            <Link
              to="/tools/video-to-text"
              className="font-semibold text-teal-700 hover:underline"
            >
              Just need text? Try Video to Text
            </Link>
            .
          </p>
        </div>
        <div className="hidden items-center gap-2 pb-1 text-xs font-medium text-slate-500 sm:flex ">
          <span className="rounded-full bg-white px-3 py-1.5 shadow-sm ">
            1 · Transcribe
          </span>
          <span aria-hidden="true">→</span>
          <span className="rounded-full bg-white px-3 py-1.5 shadow-sm ">
            2 · Edit
          </span>
          <span aria-hidden="true">→</span>
          <span className="rounded-full bg-white px-3 py-1.5 shadow-sm ">
            3 · Export
          </span>
        </div>
      </div>
      <div
        className="caption-tool mx-auto w-full max-w-[1440px] overflow-hidden rounded-xl bg-[#f1f2f5]"
        ref={host}
        dangerouslySetInnerHTML={{ __html: markup }}
      />
    </div>
  );
}
