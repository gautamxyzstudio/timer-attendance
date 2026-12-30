import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";

const REMIND_AFTER = 60 * 60 * 1000; // "Later" hides the notice for 1 hour

// Shown on every screen when a new version is ready to install.
export default function UpdateBanner() {
  const [update, setUpdate] = useState(null); // { status, data }
  const [hidden, setHidden] = useState(false);
  const [installing, setInstalling] = useState(false);
  const remindTimer = useRef(null);

  useEffect(() => {
    const electron = window.electronAPI;
    if (!electron?.onUpdaterStatus) return;

    const handle = (payload) => {
      if (payload?.status === "downloaded" || payload?.status === "manual") {
        setUpdate(payload);
      }
      if (payload?.status === "error") setInstalling(false);
    };

    const ref = electron.onUpdaterStatus(handle);
    // the update may have been ready before this screen loaded
    electron.getUpdateReady?.().then(handle).catch(() => {});

    return () => {
      electron.removeUpdaterStatus(ref);
      clearTimeout(remindTimer.current);
    };
  }, []);

  if (!update || hidden) return null;

  const manual = update.status === "manual"; // macOS: opens the download page

  const install = () => {
    if (!manual) setInstalling(true);
    window.electronAPI.installUpdate();
  };

  const later = () => {
    setHidden(true);
    clearTimeout(remindTimer.current);
    remindTimer.current = setTimeout(() => setHidden(false), REMIND_AFTER);
  };

  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-[9999] w-[290px] rounded-2xl border border-gray-200 bg-white p-4 shadow-2xl"
      style={{ animation: "tt-fade-up 0.3s ease-out" }}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange-100 text-[#FF7300]">
          <Download size={18} />
        </div>
        <div>
          <div className="text-sm font-semibold text-gray-800">
            Update available{update.data ? ` (v${update.data})` : ""}
          </div>
          <div className="mt-0.5 text-xs leading-snug text-gray-500">
            {manual
              ? "Download the new version and replace the old app."
              : "Restart to update. A running timer will be stopped, so start it again afterwards."}
          </div>
        </div>
      </div>

      <div className="mt-3 flex justify-end gap-2">
        <button
          onClick={later}
          disabled={installing}
          className="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 disabled:opacity-50"
        >
          Later
        </button>
        <button
          onClick={install}
          disabled={installing}
          className="cursor-pointer rounded-lg bg-[#FF7300] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {manual ? "Download" : installing ? "Restarting..." : "Restart now"}
        </button>
      </div>
    </div>
  );
}
