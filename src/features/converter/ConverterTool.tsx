import { Suspense, lazy, useEffect } from "react";
import { Link, NavLink, useParams } from "react-router";
import { categories, conversions, findConversion } from "./conversions";
import type { Conversion } from "./types";

const ConversionWorkspace = lazy(() => import("./ConversionWorkspace"));

function usePageMeta(title: string, description: string) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = title;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const created = !meta;
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "description";
      document.head.appendChild(meta);
    }
    const previousDescription = meta.content;
    meta.content = description;
    return () => {
      document.title = previousTitle;
      if (created) meta?.remove();
      else if (meta) meta.content = previousDescription;
    };
  }, [title, description]);
}

function Shell({ children, title, sub }: { children: React.ReactNode; title: string; sub: string }) {
  return (
    <div className="min-h-[calc(100vh-125px)] bg-[#f1f2f5] px-2 py-4 text-slate-900 sm:px-4 sm:py-6 lg:px-8">
      <div className="mx-auto mb-5 w-full max-w-[1440px] px-2 sm:px-0">
        <Link
          to="/"
          className="mb-3 inline-flex items-center gap-2 text-xs font-semibold text-slate-500 transition hover:text-teal-600"
        >
          <span aria-hidden="true">←</span> All tools
        </Link>
        <p className="eyebrow mb-1">Files · Tool 03</p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">{sub}</p>
      </div>
      <div className="mx-auto w-full max-w-[1440px]">{children}</div>
    </div>
  );
}

function PairCard({ c }: { c: Conversion }) {
  return (
    <Link
      to={`/tools/converter/${c.id}`}
      className="group flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-400 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-200"
    >
      <span className="flex items-center gap-2 text-base font-bold tracking-tight text-slate-900">
        <span>{c.from}</span>
        <span aria-hidden="true" className="text-teal-600 transition group-hover:translate-x-0.5">→</span>
        <span>{c.to}</span>
      </span>
      <span className="mt-1.5 text-xs leading-5 text-slate-500">{c.description}</span>
    </Link>
  );
}

function Index() {
  usePageMeta(
    "Free file converter: MP4 to MP3, PDF to JPG and more · hybxr tools",
    "Free converters that run in your browser: MP4 to MP3, PDF to JPG, JPG to PDF and image formats. Your files are never uploaded.",
  );
  return (
    <Shell
      title="Converter"
      sub="Convert audio, video, documents and images. Everything runs in your browser, so your files never leave your device."
    >
      <div className="space-y-8">
        {categories.map((cat) => (
          <section key={cat.id} aria-labelledby={`cat-${cat.id}`}>
            <div className="mb-3 px-1">
              <h2 id={`cat-${cat.id}`} className="text-base font-bold tracking-tight text-slate-900">
                {cat.label}
              </h2>
              <p className="text-xs text-slate-500">{cat.blurb}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {conversions.filter((c) => c.category === cat.id).map((c) => (
                <PairCard key={c.id} c={c} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </Shell>
  );
}

function Page({ conv }: { conv: Conversion }) {
  usePageMeta(
    `${conv.title} converter, free and private · hybxr tools`,
    `${conv.description} Free, runs in your browser, no upload.`,
  );
  return (
    <Shell title={conv.title} sub={conv.description}>
      <Suspense fallback={<div className="p-10 text-center text-sm text-slate-500" role="status">Opening converter…</div>}>
        <ConversionWorkspace key={conv.id} conv={conv} />
      </Suspense>
      <nav aria-label="More converters" className="mt-8 px-1">
        <p className="mb-2 text-xs font-semibold text-slate-500">More converters</p>
        <div className="flex flex-wrap gap-2">
          {conversions.map((c) => (
            <NavLink
              key={c.id}
              to={`/tools/converter/${c.id}`}
              className={({ isActive }) =>
                `rounded-full px-3 py-1.5 text-xs font-medium shadow-sm transition ${
                  isActive ? "bg-teal-600 text-white" : "bg-white text-slate-600 hover:text-teal-700"
                }`
              }
            >
              {c.from} → {c.to}
            </NavLink>
          ))}
          <NavLink to="/tools/converter" end className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm transition hover:text-teal-700">
            All converters
          </NavLink>
        </div>
      </nav>
    </Shell>
  );
}

export default function ConverterTool() {
  const { pair } = useParams();
  if (!pair) return <Index />;
  const conv = findConversion(pair);
  if (!conv) {
    return (
      <main className="not-found">
        <p className="eyebrow">404 · Not found</p>
        <h1>We don’t have that converter yet.</h1>
        <Link className="text-link" to="/tools/converter">
          See all converters <span aria-hidden="true">→</span>
        </Link>
      </main>
    );
  }
  return <Page conv={conv} />;
}
