import type { ReactNode } from "react";
import { setThemePreference, useThemePreference } from "./theme";
import type { ThemePreference } from "./theme";

const icon = (children: ReactNode) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
);

const options: { value: ThemePreference; label: string; icon: ReactNode }[] = [
  {
    value: "system",
    label: "System",
    icon: icon(
      <>
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <path d="M8 20h8M12 16v4" />
      </>,
    ),
  },
  {
    value: "light",
    label: "Light",
    icon: icon(
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
      </>,
    ),
  },
  {
    value: "dark",
    label: "Dark",
    icon: icon(
      <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5Z" />,
    ),
  },
];

export default function ThemeToggle() {
  const current = useThemePreference();
  return (
    <div className="theme-toggle" role="group" aria-label="Color theme">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={current === o.value}
          aria-label={`${o.label} theme`}
          title={
            o.value === "system"
              ? "System (follows your device)"
              : `${o.label} theme`
          }
          onClick={() => setThemePreference(o.value)}
        >
          {o.icon}
        </button>
      ))}
    </div>
  );
}
