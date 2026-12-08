import { lazy, Suspense } from "react";
import { Link, NavLink, Route, Routes } from "react-router";

const ResumeBuilder = lazy(() => import("./features/resume/ResumeBuilder"));
const CaptionTool = lazy(() => import("./features/captions/CaptionTool"));

const tools = [
  {
    name: "Resume Builder",
    description: "Create a polished resume and save it as a PDF.",
    path: "/tools/resume-builder",
    label: "Career",
  },
  {
    name: "Auto Caption",
    description:
      "Transcribe a video, edit captions, and export them or burn them in.",
    path: "/tools/auto-caption",
    label: "Video",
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
            <Link className="tool-card" to={tool.path} key={tool.path}>
              <span className="tool-card-number">0{index + 1}</span>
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
            <span className="tool-card-number">+</span>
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
