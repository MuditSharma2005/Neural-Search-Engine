import type { SearchMode } from "../../types/search";

interface SearchModeSelectorProps {
  value: SearchMode;
  onChange: (mode: SearchMode) => void;
  size?: "sm" | "md";
}

const MODES: { id: SearchMode; label: string }[] = [
  { id: "all", label: "All" },
  { id: "web", label: "Web" },
  { id: "personal", label: "Personal" },
];

export function SearchModeSelector({
  value,
  onChange,
  size = "md",
}: SearchModeSelectorProps) {
  const paddingClass = size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-xs sm:text-sm";

  return (
    <div
      role="radiogroup"
      aria-label="Search scope"
      className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-100/90 p-0.5 dark:border-jet-800 dark:bg-jet-900"
    >
      {MODES.map((mode) => {
        const selected = value === mode.id;
        return (
          <button
            key={mode.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(mode.id)}
            className={`rounded-md border font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/60 cursor-pointer ${paddingClass} ${
              selected
                ? "border-cerulean-500/30 bg-white text-jet-950 shadow-xs dark:border-cerulean-400/40 dark:bg-gradient-to-r dark:from-cerulean-600/30 dark:to-neonrose-500/25 dark:text-white"
                : "border-transparent text-zinc-600 hover:text-jet-950 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            {mode.label}
          </button>
        );
      })}
    </div>
  );
}
