interface WeatherIconProps {
  icon: string;
  isDay?: boolean;
  size?: "sm" | "md" | "lg";
}

const SIZE_MAP: Record<NonNullable<WeatherIconProps["size"]>, string> = {
  sm: "h-5 w-5",
  md: "h-7 w-7",
  lg: "h-12 w-12",
};

export function WeatherIcon({ icon, isDay = true, size = "md" }: WeatherIconProps) {
  const sizeClass = SIZE_MAP[size];

  if (icon === "clear") {
    if (!isDay) {
      return (
        <svg
          className={`${sizeClass} text-cerulean-400`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
          />
        </svg>
      );
    }
    return (
      <svg
        className={`${sizeClass} text-amber-400`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4.5" />
        <path
          strokeLinecap="round"
          d="M12 2.5v2M12 19.5v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2.5 12h2M19.5 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
        />
      </svg>
    );
  }

  if (icon === "partly-cloudy") {
    return (
      <svg
        className={sizeClass}
        viewBox="0 0 24 24"
        fill="none"
        strokeWidth="1.8"
        aria-hidden="true"
      >
        <circle
          cx="9"
          cy="9"
          r="3.25"
          className={isDay ? "stroke-amber-400" : "stroke-cerulean-400"}
        />
        <path
          strokeLinecap="round"
          className={isDay ? "stroke-amber-400" : "stroke-cerulean-400"}
          d="M9 3.5v1M3.5 9h1M5.1 5.1l.7.7M12.9 5.1l-.7.7"
        />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-zinc-500 dark:stroke-zinc-200"
          d="M8.5 19h8.25a3.25 3.25 0 00.4-6.47 4.75 4.75 0 00-9.15 1.12A2.75 2.75 0 008.5 19z"
        />
      </svg>
    );
  }

  if (icon === "rain" || icon === "drizzle") {
    return (
      <svg
        className={sizeClass}
        viewBox="0 0 24 24"
        fill="none"
        strokeWidth="1.8"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-zinc-500 dark:stroke-zinc-200"
          d="M7 15.5h9.5a3.5 3.5 0 00.45-6.97 5 5 0 00-9.65 1.22A3 3 0 007 15.5z"
        />
        <path
          strokeLinecap="round"
          className="stroke-cerulean-500 dark:stroke-cerulean-400"
          d="M9 18.5l-1 2.5M13 18.5l-1 2.5M17 18.5l-1 2.5"
        />
      </svg>
    );
  }

  if (icon === "thunderstorm") {
    return (
      <svg
        className={sizeClass}
        viewBox="0 0 24 24"
        fill="none"
        strokeWidth="1.8"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-zinc-500 dark:stroke-zinc-200"
          d="M7 15h9.5a3.5 3.5 0 00.45-6.97 5 5 0 00-9.65 1.22A3 3 0 007 15z"
        />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-neonrose-500 dark:stroke-neonrose-400"
          d="M13 15l-2.5 4h3l-1.5 3.5"
        />
      </svg>
    );
  }

  if (icon === "snow") {
    return (
      <svg
        className={sizeClass}
        viewBox="0 0 24 24"
        fill="none"
        strokeWidth="1.8"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-zinc-500 dark:stroke-zinc-200"
          d="M7 15h9.5a3.5 3.5 0 00.45-6.97 5 5 0 00-9.65 1.22A3 3 0 007 15z"
        />
        <path
          strokeLinecap="round"
          className="stroke-cerulean-400"
          d="M9 18.5v2M8 19.5h2M13 18.5v2M12 19.5h2M17 18.5v2M16 19.5h2"
        />
      </svg>
    );
  }

  if (icon === "fog") {
    return (
      <svg
        className={`${sizeClass} text-zinc-500 dark:text-zinc-300`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M7 13h9.5a3.5 3.5 0 00.45-6.97 5 5 0 00-9.65 1.22A3 3 0 007 13z"
        />
        <path strokeLinecap="round" d="M5 16.5h14M7 19.5h10" />
      </svg>
    );
  }

  return (
    <svg
      className={`${sizeClass} text-zinc-500 dark:text-zinc-200`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6.75 18h10a3.5 3.5 0 00.45-6.97 5 5 0 00-9.65 1.22A3 3 0 006.75 18z"
      />
    </svg>
  );
}
