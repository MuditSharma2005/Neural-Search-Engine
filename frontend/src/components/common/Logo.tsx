import { useId } from "react";

interface LogoProps {
  size?: "sm" | "md" | "lg";
}

const SIZE_CLASSES: Record<NonNullable<LogoProps["size"]>, string> = {
  sm: "h-7 w-7 rounded-lg",
  md: "h-9 w-9 rounded-xl",
  lg: "h-12 w-12 rounded-2xl",
};

const ICON_CLASSES: Record<NonNullable<LogoProps["size"]>, string> = {
  sm: "h-4 w-4",
  md: "h-5 w-5",
  lg: "h-6 w-6",
};

export function Logo({ size = "md" }: LogoProps) {
  const gradientId = useId();

  return (
    <span
      className={`inline-flex items-center justify-center border border-cerulean-500/35 bg-gradient-to-br from-cerulean-500/15 via-white/70 to-neonrose-500/15 shadow-[0_0_20px_-6px_rgba(0,163,224,0.4)] dark:border-cerulean-400/35 dark:from-cerulean-500/20 dark:via-jet-900 dark:to-neonrose-500/20 dark:shadow-[0_0_24px_-6px_rgba(255,46,126,0.35)] ${SIZE_CLASSES[size]}`}
      aria-hidden="true"
    >
      <svg
        className={ICON_CLASSES[size]}
        viewBox="0 0 24 24"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth="1.9"
      >
        <defs>
          <linearGradient id={gradientId} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#00A3E0" />
            <stop offset="100%" stopColor="#FF2E7E" />
          </linearGradient>
        </defs>
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 3l6.5 3.6v4.8c0 4.6-3.1 8-6.5 9.1-3.4-1.1-6.5-4.5-6.5-9.1V6.6L12 3z"
        />
        <circle cx="11.5" cy="11.5" r="2.75" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M13.6 13.6l1.9 1.9" />
      </svg>
    </span>
  );
}
