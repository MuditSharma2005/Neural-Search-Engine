import { useRef, useState, type FormEvent } from "react";
import {
  isTauriDesktop,
  pickNativeFiles,
  pickNativeFolder,
} from "../../utils/tauriBridge";

interface FileUploadZoneProps {
  isMutating: boolean;
  onFilesSelected: (files: File[]) => Promise<void>;
  onNativeFilePathsSelected?: (paths: string[]) => Promise<void>;
  onFolderSubmitted: (folderPath: string) => Promise<void>;
}

export function FileUploadZone({
  isMutating,
  onFilesSelected,
  onNativeFilePathsSelected,
  onFolderSubmitted,
}: FileUploadZoneProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const [folderPath, setFolderPath] = useState("");
  const isDesktop = isTauriDesktop();

  const handleFileChange = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    void onFilesSelected(Array.from(files));
  };

  const handleNativeFilesClick = async () => {
    const selected = await pickNativeFiles();
    if (selected && selected.length > 0 && onNativeFilePathsSelected) {
      await onNativeFilePathsSelected(selected);
    }
  };

  const handleNativeFolderClick = async () => {
    const selected = await pickNativeFolder();
    if (selected) {
      await onFolderSubmitted(selected);
    }
  };

  const handleFolderSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!folderPath.trim()) return;
    void onFolderSubmitted(folderPath.trim());
    setFolderPath("");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-jet-800 dark:bg-jet-900/80">
        <h3 className="text-sm font-semibold text-jet-950 dark:text-zinc-100">
          {isDesktop ? "Add Native Files & Folders" : "Add Local Files (Explicit Selection)"}
        </h3>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          {isDesktop
            ? "Select PDF, TXT, DOCX, or Markdown files or folders directly from disk using native system dialogs."
            : "Select PDF, TXT, DOCX, or Markdown files (up to 25 MB each). Browser security prevents automatic filesystem scanning; only files you explicitly select are sent to your local backend."}
        </p>

        {isDesktop ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isMutating}
              onClick={() => void handleNativeFilesClick()}
              className="rounded-lg bg-gradient-to-r from-cerulean-600 to-neonrose-500 px-3.5 py-2 text-xs sm:text-sm font-medium text-white shadow-[0_4px_14px_-4px_rgba(0,163,224,0.45)] transition hover:from-cerulean-500 hover:to-neonrose-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/70 disabled:opacity-50 cursor-pointer"
            >
              Select Native Files
            </button>
            <button
              type="button"
              disabled={isMutating}
              onClick={() => void handleNativeFolderClick()}
              className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-zinc-700 transition hover:border-cerulean-500/50 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/60 disabled:opacity-50 dark:border-jet-700 dark:bg-jet-950 dark:text-zinc-200 dark:hover:border-cerulean-400/50 dark:hover:bg-jet-850 cursor-pointer"
            >
              Select Native Folder
            </button>
          </div>
        ) : (
          <>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.txt,.docx,.md,text/plain,text/markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(event) => {
                handleFileChange(event.target.files);
                event.target.value = "";
              }}
              className="sr-only"
              aria-label="Choose local files to index"
            />

            <input
              ref={folderInputRef}
              type="file"
              multiple
              webkitdirectory=""
              onChange={(event) => {
                handleFileChange(event.target.files);
                event.target.value = "";
              }}
              className="sr-only"
              aria-label="Choose local folder via browser picker"
            />

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isMutating}
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg bg-gradient-to-r from-cerulean-600 to-neonrose-500 px-3.5 py-2 text-xs sm:text-sm font-medium text-white shadow-[0_4px_14px_-4px_rgba(0,163,224,0.45)] transition hover:from-cerulean-500 hover:to-neonrose-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/70 disabled:opacity-50 cursor-pointer"
              >
                Select Files
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => folderInputRef.current?.click()}
                className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-zinc-700 transition hover:border-cerulean-500/50 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/60 disabled:opacity-50 dark:border-jet-700 dark:bg-jet-950 dark:text-zinc-200 dark:hover:border-cerulean-400/50 dark:hover:bg-jet-850 cursor-pointer"
              >
                Select Browser Folder
              </button>
            </div>
          </>
        )}
      </div>

      <form
        onSubmit={handleFolderSubmit}
        className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-jet-800 dark:bg-jet-900/80"
      >
        <h3 className="text-sm font-semibold text-jet-950 dark:text-zinc-100">
          Desktop Authorized Folder Path
        </h3>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          {isDesktop
            ? "Or enter an explicit absolute folder path to index locally."
            : "Requires Desktop (Tauri) mode or local folder authorization on the backend; rejected automatically in browser-only mode."}
        </p>

        <div className="mt-4 flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={folderPath}
            onChange={(event) => setFolderPath(event.target.value)}
            placeholder="e.g. C:\Users\You\Documents\Notes"
            aria-label="Local folder path"
            className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-jet-950 placeholder:text-zinc-400 focus:border-cerulean-500 focus:outline-none focus:ring-2 focus:ring-cerulean-500/25 dark:border-jet-700 dark:bg-jet-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
          <button
            type="submit"
            disabled={isMutating || !folderPath.trim()}
            className="shrink-0 rounded-lg border border-cerulean-500/30 bg-jet-950 px-3.5 py-2 text-xs sm:text-sm font-medium text-white transition hover:border-cerulean-400 hover:bg-jet-850 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cerulean-500/60 disabled:opacity-50 dark:border-cerulean-500/40 dark:bg-cerulean-600/20 dark:text-cerulean-200 dark:hover:bg-cerulean-600/35 cursor-pointer"
          >
            Add Folder
          </button>
        </div>
      </form>
    </div>
  );
}
