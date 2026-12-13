import type { ReactNode } from "react";

interface SettingsSectionProps {
  title: string;
  description: string;
  children: ReactNode;
}

export function SettingsSection({ title, description, children }: SettingsSectionProps) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white dark:border-jet-800 dark:bg-jet-900/80">
      <div className="border-b border-zinc-200 px-5 py-4 dark:border-jet-800">
        <h2 className="text-sm font-semibold text-jet-950 dark:text-zinc-100">{title}</h2>
        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{description}</p>
      </div>
      <div className="divide-y divide-zinc-200 dark:divide-jet-800">{children}</div>
    </section>
  );
}

interface SettingsRowProps {
  label: string;
  description?: string;
  children: ReactNode;
}

export function SettingsRow({ label, description, children }: SettingsRowProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4">
      <div className="max-w-lg">
        <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{label}</p>
        {description ? (
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            {description}
          </p>
        ) : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
