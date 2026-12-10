import { lazy, Suspense } from "react";
import { Link, NavLink, Route, Routes } from "react-router";
import ThemeToggle from "./ThemeToggle";

const ResumeBuilder = lazy(() => import("./features/resume/ResumeBuilder"));
const CaptionTool = lazy(() => import("./features/captions/CaptionTool"));
const TranscriptTool = lazy(() => import("./features/captions/TranscriptTool"));
const ConverterTool = lazy(() => import("./features/converter/ConverterTool"));

const tools = [
  {
    name: "Resume Builder",
    description: "Create a polished resume and save it as a PDF.",
    path: "/tools/resume-builder",
    label: "Career",
    kind: "resume",
  },
  {
    name: "Auto Caption",
    description:
      "Transcribe a video, edit captions, and export them or burn them in.",
    path: "/tools/auto-caption",
    label: "Video",
    kind: "captions",
  },
  {
    name: "Video to Text",
    description:
      "Turn a video or audio file into a plain text transcript you can copy or download.",
    path: "/tools/video-to-text",
    label: "Video",
    kind: "transcript",
  },
  {
    name: "Converter",
    description:
      "Convert MP4 to MP3, PDF to JPG, images to PDF and more. Files never leave your browser.",
    path: "/tools/converter",
    label: "Files",
    kind: "converter",
  },
];

function Home() {
  return (
    <main className="home-page">
      <section className="hero">
        <p className="eyebrow">A little toolbox for everyday work</p>
        <h1>
          Useful tools.
          <br />
          <span>One simple place.</span>
        </h1>
        <p className="hero-copy">
          Small, practical tools that help you get things done. More are on the
          way.
        </p>
      </section>
      <section className="tool-section" aria-labelledby="tools-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">The collection</p>
            <h2 id="tools-heading">Pick a tool</h2>
          </div>
          <span className="tool-count">{tools.length} available</span>
        </div>
        <div className="tool-grid">
          {tools.map((tool, index) => (
            <Link
              className={`tool-card tool-card-${tool.kind}`}
              to={tool.path}
              key={tool.path}
            >
              <span className="tool-card-head">
                <span className="tool-icon" aria-hidden="true">
                  {tool.kind === "resume" ? (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M7 3.75h7l4 4v12.5H7a2 2 0 0 1-2-2v-12.5a2 2 0 0 1 2-2Z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M14 3.75v4h4M8.5 12h7M8.5 15.5h7M8.5 9h2"
                      />
                    </svg>
                  ) : tool.kind === "transcript" ? (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M5 6.5h14M5 11h14M5 15.5h9M5 20h5"
                      />
                    </svg>
                  ) : tool.kind === "converter" ? (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M4 8h13m0 0-3-3m3 3-3 3M20 16H7m0 0 3-3m-3 3 3 3"
                      />
                    </svg>
                  ) : (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M4 13v-2m4 6V7m4 12V5m4 12V7m4 6v-2"
                      />
                    </svg>
                  )}
                </span>
                <span className="tool-card-number">0{index + 1}</span>
              </span>
              <span className="tool-tag">{tool.label}</span>
              <h3>{tool.name}</h3>
              <p>{tool.description}</p>
              <span className="tool-open">
                Open tool <span aria-hidden="true">↗</span>
              </span>
            </Link>
          ))}
          <div
            className="tool-card coming-card"
            aria-label="More tools coming soon"
          >
            <span className="tool-card-head">
              <span className="tool-icon" aria-hidden="true">
                ＋
              </span>
              <span className="tool-card-number">+</span>
            </span>
            <span className="tool-tag">In the works</span>
            <h3>More useful things</h3>
            <p>This collection will grow as new ideas come along.</p>
            <span className="tool-open">Coming soon</span>
          </div>
        </div>
      </section>
    </main>
  );
}

function NotFound() {
  return (
    <main className="not-found">
      <p className="eyebrow">404 · Not found</p>
      <h1>That tool isn’t here yet.</h1>
      <Link className="text-link" to="/">
        Back to all tools <span aria-hidden="true">→</span>
      </Link>
    </main>
  );
}

export default function App() {
  return (
    <div className="site-shell min-h-screen flex flex-col">
      <header className="site-header flex items-center justify-between">
        <Link to="/" className="brand" aria-label="Hybxr Tools home">
          <span className="brand-mark">h.</span>
          <span>
            hybxr<span className="brand-light">tools</span>
          </span>
        </Link>
        <nav aria-label="Main navigation">
          <ThemeToggle />
          <NavLink to="/" end>
            All tools
          </NavLink>
        </nav>
      </header>
      <Suspense
        fallback={
          <div className="loading-page" role="status">
            Opening tool…
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/tools/resume-builder" element={<ResumeBuilder />} />
          <Route path="/tools/auto-caption" element={<CaptionTool />} />
          <Route path="/tools/video-to-text" element={<TranscriptTool />} />
          <Route path="/tools/converter" element={<ConverterTool />} />
          <Route path="/tools/converter/:pair" element={<ConverterTool />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <footer className="site-footer">
        <span>hybxr tools</span>
        <span>Useful things, made simple.</span>
      </footer>
    </div>
  );
}
