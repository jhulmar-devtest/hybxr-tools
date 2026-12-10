import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Link } from "react-router";
import "./resume.css";

type LinkItem = { label: string; url: string };
type Education = { degree: string; school: string; date: string };
type Project = { title: string; sub: string; role: string; bullets: string };
type SkillGroup = { group: string; items: string };
type Resume = {
  theme: number;
  photo: string;
  name: string;
  headline: string;
  profile: string;
  phone: string;
  email: string;
  location: string;
  links: LinkItem[];
  edu: Education[];
  proj: Project[];
  skills: SkillGroup[];
  soft: string;
};

const themes = [
  ["#16233b", "#f0a53a", "#0f7c83"],
  ["#2d2a4a", "#f08a84", "#b8433d"],
  ["#12372a", "#e0b84c", "#2e7d5b"],
  ["#3b1f2b", "#6cc3b8", "#8b3a57"],
  ["#1f2933", "#7fb3ff", "#2f6fd0"],
];
const sample: Resume = {
  theme: 0,
  photo: "",
  name: "Alex Rivera",
  headline: "Junior web developer",
  profile:
    "Recent graduate who enjoys turning everyday problems into simple, reliable web tools. Comfortable working in a team, testing my own work and learning new tools quickly.",
  phone: "0900 000 0000",
  email: "alex.rivera@example.com",
  location: "Your City, Country",
  links: [
    { label: "GitHub", url: "github.com/yourname" },
    { label: "Portfolio", url: "" },
  ],
  edu: [
    {
      degree: "Bachelor of Science in Information Technology",
      school: "Your University",
      date: "Expected 2027",
    },
  ],
  proj: [
    {
      title: "Inventory Tracker",
      sub: "Web app for a small shop",
      role: "Team project · Lead developer",
      bullets:
        "Built the stock list, low-stock alerts and daily sales report.\nDesigned the database and tested each feature before release.",
    },
  ],
  skills: [
    { group: "Web development", items: "HTML, CSS, JavaScript" },
    { group: "Tools", items: "Git, GitHub" },
  ],
  soft: "Problem-solving, Collaboration, Time management",
};
const blank: Resume = {
  theme: 0,
  photo: "",
  name: "",
  headline: "",
  profile: "",
  phone: "",
  email: "",
  location: "",
  links: [],
  edu: [],
  proj: [],
  skills: [],
  soft: "",
};
const fresh = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const readSaved = (): Resume => {
  try {
    const saved = localStorage.getItem("resume-builder-v1");
    return saved ? { ...fresh(sample), ...JSON.parse(saved) } : fresh(sample);
  } catch {
    return fresh(sample);
  }
};
const split = (value: string) =>
  value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
const href = (value: string) => {
  const url = value.trim();
  if (!url) return "";
  return /^https?:\/\//i.test(url)
    ? url
    : `https://${url.replace(/^[a-z]+:\/\//i, "")}`;
};

export default function ResumeBuilder() {
  const [data, setData] = useState<Resume>(readSaved);
  const [isMobile, setIsMobile] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const syncMobile = () => {
      setIsMobile(media.matches);
      if (!media.matches) setEditorOpen(false);
    };
    syncMobile();
    media.addEventListener("change", syncMobile);
    return () => media.removeEventListener("change", syncMobile);
  }, []);
  useEffect(() => {
    if (!isMobile || !editorOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setEditorOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
      editButtonRef.current?.focus();
    };
  }, [isMobile, editorOpen]);
  const update = (key: keyof Resume, value: Resume[keyof Resume]) =>
    setData((old) => {
      const next = { ...old, [key]: value };
      try {
        localStorage.setItem("resume-builder-v1", JSON.stringify(next));
      } catch {
        /* Storage may be full. */
      }
      return next;
    });
  const updateItem = <K extends "links" | "edu" | "proj" | "skills">(
    key: K,
    index: number,
    field: keyof Resume[K][number],
    value: string,
  ) => {
    const next = [...data[key]] as Resume[K];
    (next[index] as Record<string, string>)[field as string] = value;
    update(key, next);
  };
  const add = (key: "links" | "edu" | "proj" | "skills") =>
    update(key, [
      ...data[key],
      key === "links"
        ? { label: "", url: "" }
        : key === "edu"
          ? { degree: "", school: "", date: "" }
          : key === "proj"
            ? { title: "", sub: "", role: "", bullets: "" }
            : { group: "", items: "" },
    ] as never);
  const remove = (key: "links" | "edu" | "proj" | "skills", index: number) =>
    update(key, data[key].filter((_, i) => i !== index) as never);
  const savePhoto = (file?: File) => {
    if (!file) return;
    const source = URL.createObjectURL(file),
      image = new Image();
    image.onload = () => {
      const side = Math.min(image.width, image.height),
        canvas = document.createElement("canvas");
      canvas.width = canvas.height = 400;
      canvas
        .getContext("2d")
        ?.drawImage(
          image,
          (image.width - side) / 2,
          (image.height - side) / 2,
          side,
          side,
          0,
          0,
          400,
          400,
        );
      update("photo", canvas.toDataURL("image/jpeg", 0.85));
      URL.revokeObjectURL(source);
    };
    image.onerror = () => URL.revokeObjectURL(source);
    image.src = source;
  };
  // Builds a real PDF in the browser (selectable text, working links) and
  // downloads it directly, with no print dialog. If that ever fails, fall back
  // to the browser's print dialog so the user can still save.
  const downloadPdf = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const { buildResumePdf } = await import("./resumePdf");
      const blob = await buildResumePdf(data, themes[data.theme] ?? themes[0]);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const who = data.name
        .trim()
        .replace(/[\\/:*?"<>|]+/g, "")
        .replace(/\s+/g, "-");
      a.href = url;
      a.download = `${who || "My"}-Resume.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (error) {
      console.error("PDF generation failed, falling back to print", error);
      window.print();
    } finally {
      setSaving(false);
    }
  };
  const first = data.name.trim().split(/\s+/).slice(0, -1).join(" "),
    last = data.name.trim().split(/\s+/).slice(-1)[0] || "";
  const initials =
    data.name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "?";
  const essentials = [
    data.name.trim(),
    data.headline.trim(),
    data.profile.trim(),
    data.email.trim(),
  ];
  const completion = Math.round(
    (essentials.filter(Boolean).length / essentials.length) * 100,
  );
  const group = (title: string, children: ReactNode) => (
    <section className="resume-form-section" aria-label={title}>
      <h2 className="resume-form-legend">{title}</h2>
      {children}
    </section>
  );

  return (
    <div
      className="resume-tool"
      style={
        {
          "--ink": themes[data.theme]?.[0],
          "--accent": themes[data.theme]?.[1],
          "--tone": themes[data.theme]?.[2],
        } as CSSProperties
      }
    >
      <div className="resume-toolbar">
        <Link to="/" className="resume-back">
          ← All tools
        </Link>
        <div>
          <p className="eyebrow">Career · Tool 01</p>
          <h1>Resume Builder</h1>
          <p>
            Edit your details and see your resume update live. Your work saves
            in this browser.
          </p>
        </div>
      </div>
      <div className="resume-workspace">
        <div className={`resume-editor-modal${editorOpen ? " is-open" : ""}`}>
          <button
            className="resume-editor-backdrop"
            type="button"
            aria-label="Close resume editor"
            tabIndex={-1}
            onClick={() => setEditorOpen(false)}
          />
          <aside
            id="resume-editor"
            className="resume-editor"
            role={isMobile ? "dialog" : undefined}
            aria-modal={isMobile ? true : undefined}
            aria-labelledby={isMobile ? "resume-editor-title" : undefined}
            aria-hidden={isMobile ? !editorOpen : undefined}
            onKeyDown={(event) => {
              if (!isMobile || !editorOpen || event.key !== "Tab") return;
              const focusable =
                event.currentTarget.querySelectorAll<HTMLElement>(
                  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
                );
              if (!focusable.length) {
                event.preventDefault();
                return;
              }
              const first = focusable[0];
              const last = focusable[focusable.length - 1];
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
              }
            }}
          >
            <div className="resume-mobile-editor-heading">
              <div>
                <span>Resume editor</span>
                <strong id="resume-editor-title">Edit your details</strong>
              </div>
              <button
                ref={closeButtonRef}
                className="resume-icon-btn"
                type="button"
                aria-label="Close resume editor"
                title="Close editor"
                onClick={() => setEditorOpen(false)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            <div className="resume-progress">
              <div className="resume-progress-heading">
                <div>
                  <span>Resume essentials</span>
                  <small>Name, headline, profile, and email</small>
                </div>
                <strong>{completion}%</strong>
              </div>
              <div
                className="resume-progress-track"
                role="progressbar"
                aria-label="Resume essentials completed"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={completion}
              >
                <span style={{ width: `${completion}%` }} />
              </div>
              <p>
                Start with these basics, then add the details that fit your
                experience.
              </p>
            </div>
            {group(
              "Look",
              <div
                className="resume-swatches"
                role="group"
                aria-label="Color theme"
              >
                {themes.map((theme, i) => (
                  <button
                    key={i}
                    className="resume-swatch"
                    type="button"
                    aria-label={`Theme ${i + 1}`}
                    aria-pressed={i === data.theme}
                    style={{
                      background: `linear-gradient(135deg,${theme[0]} 55%,${theme[1]} 55%)`,
                    }}
                    onClick={() => update("theme", i)}
                  />
                ))}
              </div>,
            )}
            {group(
              "About you",
              <>
                <div className="resume-photo-row">
                  <input
                    ref={photoRef}
                    type="file"
                    accept="image/*"
                    aria-label="Upload photo"
                    onChange={(event) => savePhoto(event.target.files?.[0])}
                  />
                  <button
                    className="rbtn rsmall rghost"
                    type="button"
                    onClick={() => {
                      update("photo", "");
                      if (photoRef.current) photoRef.current.value = "";
                    }}
                  >
                    Remove photo
                  </button>
                </div>
                <div className="resume-identity">
                  <p className="resume-identity-note">
                    These details appear at the top of your resume.
                  </p>
                  <label
                    htmlFor="resume-name"
                    className="resume-identity-label"
                  >
                    <span>Your full name</span>
                    <input
                      id="resume-name"
                      className="resume-primary-input"
                      type="text"
                      autoComplete="name"
                      autoCapitalize="words"
                      placeholder="e.g. Alex Rivera"
                      value={data.name}
                      onChange={(e) => update("name", e.target.value)}
                    />
                  </label>
                  <div className="resume-headline-field">
                    <label
                      htmlFor="resume-headline"
                      className="resume-identity-label"
                    >
                      <span>Professional headline</span>
                      <input
                        id="resume-headline"
                        className="resume-primary-input"
                        type="text"
                        maxLength={100}
                        placeholder="e.g. Junior web developer"
                        value={data.headline}
                        onChange={(e) => update("headline", e.target.value)}
                      />
                    </label>
                    <div className="resume-headline-meta">
                      <span>Try a role plus your specialty</span>
                      <span>{data.headline.length}/100</span>
                    </div>
                  </div>
                </div>
                <label>
                  Profile summary
                  <textarea
                    rows={5}
                    placeholder="A few sentences about your experience, strengths, and the kind of work you do."
                    value={data.profile}
                    onChange={(e) => update("profile", e.target.value)}
                  />
                </label>
              </>,
            )}
            {group(
              "Contact",
              <>
                <label>
                  Phone
                  <input
                    type="tel"
                    autoComplete="tel"
                    placeholder="e.g. +63 917 123 4567"
                    value={data.phone}
                    onChange={(e) => update("phone", e.target.value)}
                  />
                </label>
                <label>
                  Email
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder="e.g. alex@example.com"
                    value={data.email}
                    onChange={(e) => update("email", e.target.value)}
                  />
                </label>
                <label>
                  Location
                  <input
                    placeholder="e.g. Manila, Philippines"
                    value={data.location}
                    onChange={(e) => update("location", e.target.value)}
                  />
                </label>
                {data.links.map((item, i) => (
                  <div className="resume-card" key={`link-${i}`}>
                    <CardTop
                      title={`Link ${i + 1}`}
                      remove={() => remove("links", i)}
                    />
                    <label>
                      Label
                      <input
                        placeholder="e.g. Portfolio"
                        value={item.label}
                        onChange={(e) =>
                          updateItem("links", i, "label", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      URL
                      <input
                        type="url"
                        placeholder="https://example.com"
                        value={item.url}
                        onChange={(e) =>
                          updateItem("links", i, "url", e.target.value)
                        }
                      />
                    </label>
                  </div>
                ))}
                <button className="resume-add-btn" onClick={() => add("links")}>
                  <span aria-hidden="true">＋</span> Add another link
                </button>
              </>,
            )}
            {group(
              "Education",
              <>
                {data.edu.map((item, i) => (
                  <div className="resume-card" key={`edu-${i}`}>
                    <CardTop
                      title={`Education ${i + 1}`}
                      remove={() => remove("edu", i)}
                    />
                    <label>
                      Degree or course
                      <input
                        placeholder="e.g. BS Information Technology"
                        value={item.degree}
                        onChange={(e) =>
                          updateItem("edu", i, "degree", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      School
                      <input
                        placeholder="e.g. Your university or college"
                        value={item.school}
                        onChange={(e) =>
                          updateItem("edu", i, "school", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      Dates
                      <input
                        placeholder="e.g. 2022–2026"
                        value={item.date}
                        onChange={(e) =>
                          updateItem("edu", i, "date", e.target.value)
                        }
                      />
                    </label>
                  </div>
                ))}
                <button className="resume-add-btn" onClick={() => add("edu")}>
                  <span aria-hidden="true">＋</span> Add another education entry
                </button>
              </>,
            )}
            {group(
              "Projects & experience",
              <>
                {data.proj.map((item, i) => (
                  <div className="resume-card" key={`proj-${i}`}>
                    <CardTop
                      title={`Project ${i + 1}`}
                      remove={() => remove("proj", i)}
                    />
                    <label>
                      Project name
                      <input
                        placeholder="e.g. Inventory Tracker"
                        value={item.title}
                        onChange={(e) =>
                          updateItem("proj", i, "title", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      What it is
                      <input
                        placeholder="e.g. Stock tracking app for a small shop"
                        value={item.sub}
                        onChange={(e) =>
                          updateItem("proj", i, "sub", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      Your role
                      <input
                        placeholder="e.g. Frontend developer"
                        value={item.role}
                        onChange={(e) =>
                          updateItem("proj", i, "role", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      What you did (one per line)
                      <textarea
                        rows={4}
                        placeholder={
                          "Built low-stock alerts and a daily sales report.\nDesigned and tested the inventory workflow."
                        }
                        value={item.bullets}
                        onChange={(e) =>
                          updateItem("proj", i, "bullets", e.target.value)
                        }
                      />
                    </label>
                  </div>
                ))}
                <button className="resume-add-btn" onClick={() => add("proj")}>
                  <span aria-hidden="true">＋</span> Add another project
                </button>
              </>,
            )}
            {group(
              "Technical skills",
              <>
                {data.skills.map((item, i) => (
                  <div className="resume-card" key={`skill-${i}`}>
                    <CardTop
                      title={`Group ${i + 1}`}
                      remove={() => remove("skills", i)}
                    />
                    <label>
                      Group name
                      <input
                        placeholder="e.g. Web development"
                        value={item.group}
                        onChange={(e) =>
                          updateItem("skills", i, "group", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      Skills, separated by commas
                      <input
                        placeholder="e.g. HTML, CSS, JavaScript"
                        value={item.items}
                        onChange={(e) =>
                          updateItem("skills", i, "items", e.target.value)
                        }
                      />
                    </label>
                  </div>
                ))}
                <button
                  className="resume-add-btn"
                  onClick={() => add("skills")}
                >
                  <span aria-hidden="true">＋</span> Add another skill group
                </button>
              </>,
            )}
            {group(
              "Professional skills",
              <label>
                Separate with commas
                <textarea
                  rows={2}
                  placeholder="e.g. Communication, problem-solving, collaboration"
                  value={data.soft}
                  onChange={(e) => update("soft", e.target.value)}
                />
              </label>,
            )}
          </aside>
        </div>
        <div className="resume-preview-column">
          <div className="resume-actions">
            <button
              ref={editButtonRef}
              className="rbtn resume-action-edit resume-edit-action"
              type="button"
              aria-controls="resume-editor"
              aria-expanded={editorOpen}
              title="Edit details"
              onClick={() => setEditorOpen(true)}
            >
              Edit details
            </button>
            <button
              className="rbtn rprimary resume-action-save"
              onClick={downloadPdf}
              disabled={saving}
              aria-busy={saving}
            >
              {saving ? "Preparing PDF…" : "Download PDF"}
            </button>
            <button
              className="rbtn resume-action-load"
              onClick={() => {
                if (confirm("Replace your current resume with the sample?")) {
                  setData(fresh(sample));
                  localStorage.setItem(
                    "resume-builder-v1",
                    JSON.stringify(sample),
                  );
                }
              }}
            >
              Load sample
            </button>
            <button
              className="rbtn rghost resume-action-clear"
              onClick={() => {
                if (
                  confirm("Clear everything and start from a blank resume?")
                ) {
                  setData(fresh(blank));
                  localStorage.setItem(
                    "resume-builder-v1",
                    JSON.stringify(blank),
                  );
                }
              }}
            >
              Clear all
            </button>
          </div>
          <div id="resume-preview" className="resume-stage">
            <article className="resume-sheet">
              <aside>
                {data.photo ? (
                  <img className="resume-photo" alt="" src={data.photo} />
                ) : (
                  <div className="resume-initials">{initials}</div>
                )}
                {(data.phone || data.email || data.location) && (
                  <div>
                    <h2>Contact</h2>
                    <ul className="resume-contact">
                      {data.phone && (
                        <li>
                          <span>Phone</span>
                          <a href={`tel:${data.phone.replace(/\s/g, "")}`}>
                            {data.phone}
                          </a>
                        </li>
                      )}
                      {data.email && (
                        <li>
                          <span>Email</span>
                          <a href={`mailto:${data.email}`}>{data.email}</a>
                        </li>
                      )}
                      {data.location && (
                        <li>
                          <span>Location</span>
                          {data.location}
                        </li>
                      )}
                    </ul>
                  </div>
                )}
                {data.links.some((item) => item.label.trim()) && (
                  <div>
                    <h2>Find me online</h2>
                    <div className="resume-links">
                      {data.links
                        .filter((item) => item.label.trim())
                        .map((item, i) =>
                          href(item.url) ? (
                            <a
                              key={i}
                              href={href(item.url)}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {item.label}
                            </a>
                          ) : (
                            <span key={i}>{item.label}</span>
                          ),
                        )}
                    </div>
                  </div>
                )}
                {data.skills.some(
                  (item) => item.group.trim() || item.items.trim(),
                ) && (
                  <div>
                    <h2>Technical skills</h2>
                    {data.skills
                      .filter((item) => item.group.trim() || item.items.trim())
                      .map((item, i) => (
                        <div className="resume-skill-group" key={i}>
                          <h3>{item.group}</h3>
                          <ul className="resume-chips">
                            {split(item.items).map((skill) => (
                              <li key={skill}>{skill}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                  </div>
                )}
              </aside>
              <main>
                <header>
                  <h1>
                    {data.name.trim() ? (
                      <>
                        {first}
                        {first && last ? " " : ""}
                        <span>{last}</span>
                      </>
                    ) : (
                      <span className="resume-empty">Your name</span>
                    )}
                  </h1>
                  {data.headline && (
                    <p className="resume-role">{data.headline}</p>
                  )}
                </header>
                {data.profile.trim() && (
                  <section>
                    <h2 className="resume-section-title">Profile</h2>
                    <p className="resume-profile">{data.profile}</p>
                  </section>
                )}
                {data.edu.some((item) => item.degree || item.school) && (
                  <section>
                    <h2 className="resume-section-title">Education</h2>
                    {data.edu
                      .filter((item) => item.degree || item.school)
                      .map((item, i) => (
                        <div className="resume-edu" key={i}>
                          <div>
                            <h3>{item.degree}</h3>
                            <p>{item.school}</p>
                          </div>
                          {item.date && (
                            <span className="resume-badge">{item.date}</span>
                          )}
                        </div>
                      ))}
                  </section>
                )}
                {data.proj.some((item) => item.title || item.bullets) && (
                  <section>
                    <h2 className="resume-section-title">
                      Projects &amp; experience
                    </h2>
                    {data.proj
                      .filter((item) => item.title || item.bullets)
                      .map((item, i) => (
                        <article className="resume-receipt" key={i}>
                          <h3>{item.title}</h3>
                          {item.sub && <p className="resume-sub">{item.sub}</p>}
                          {item.role && (
                            <p className="resume-project-role">{item.role}</p>
                          )}
                          <ul>
                            {item.bullets
                              .split("\n")
                              .filter((line) => line.trim())
                              .map((line, j) => (
                                <li key={j}>{line.trim()}</li>
                              ))}
                          </ul>
                        </article>
                      ))}
                  </section>
                )}
                {split(data.soft).length > 0 && (
                  <section>
                    <h2 className="resume-section-title">
                      Professional skills
                    </h2>
                    <ul className="resume-pro-skills">
                      {split(data.soft).map((skill) => (
                        <li key={skill}>{skill}</li>
                      ))}
                    </ul>
                  </section>
                )}
              </main>
            </article>
          </div>
        </div>
      </div>
    </div>
  );
}

function CardTop({ title, remove }: { title: string; remove: () => void }) {
  return (
    <div className="resume-card-top">
      <b>{title}</b>
      <button
        className="rbtn rsmall rghost"
        onClick={remove}
        type="button"
        aria-label={`Remove ${title}`}
        title={`Remove ${title}`}
      >
        Remove
      </button>
    </div>
  );
}
