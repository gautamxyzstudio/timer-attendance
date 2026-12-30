import { useEffect, useRef, useState } from "react";
import { Settings } from "lucide-react";

export default function Sidebar({
  activeFilter,
  setActiveFilter,
  isManagement = false,
  onOpenScreenshots,
}) {
  const [showSettings, setShowSettings] = useState(false);
  const [updateStatus, setUpdateStatus] = useState("Click 'Check for Updates'");
  const [updateReady, setUpdateReady] = useState(false);

  const wrapperRef = useRef(null);

  /* ================= AUTO UPDATER LISTENER (NEW SYSTEM) ================= */

  useEffect(() => {
    if (!window.electronAPI) return;

    const handler = (payload) => {
      const { status, data } = payload;

      switch (status) {
        case "checking":
          setUpdateStatus("Checking for updates...");
          break;

        case "available":
          setUpdateStatus(`Update v${data} found ↓ Downloading`);
          break;

        case "downloading":
          setUpdateStatus(`Downloading ${data}%`);
          break;

        case "downloaded":
          setUpdateStatus(`Update v${data} is ready. Restart to install`);
          setUpdateReady(true);
          break;

        case "manual":
          setUpdateStatus(`Update v${data} is available to download`);
          setUpdateReady(true);
          break;

        case "uptodate":
          setUpdateStatus(`You are on latest version${data ? ` (v${data})` : ""}`);
          break;

        case "error":
          setUpdateStatus("Cannot reach update server");
          break;

        default:
          break;
      }
    };

    // listen
    const ref = window.electronAPI.onUpdaterStatus(handler);

    // cleanup (VERY important or React duplicates events)
    return () => {
      window.electronAPI.removeUpdaterStatus(ref);
    };
  }, []);

  /* ================= CLICK OUTSIDE CLOSE ================= */

  useEffect(() => {
    const handler = (e) => {
      if (!wrapperRef.current) return;
      if (!wrapperRef.current.contains(e.target)) {
        setShowSettings(false);
      }
    };

    if (showSettings) {
      document.addEventListener("mousedown", handler);
    }

    return () => document.removeEventListener("mousedown", handler);
  }, [showSettings]);

  /* ================= BUTTON ACTION ================= */

  const handleCheckUpdates = () => {
    if (!window.electronAPI) return;

    setUpdateStatus("Checking for updates...");
    window.electronAPI.checkForUpdates();
  };

  /* ================= UI ================= */

  return (
    <div
      className="flex justify-center relative"
      style={{ width: 121, minHeight: 34 }}
    >
      <div className="bg-white rounded-2xl p-4 w-full shadow-sm flex flex-col relative overflow-visible">
        {/* TITLE */}
        <div className="text-xs text-center text-gray-400 mb-3">
          To Do List
          <div className="w-24 h-px bg-[#FF7300] my-2" />
        </div>

        {/* IN-PROGRESS */}
        <button
          onClick={() => setActiveFilter("in-progress")}
          className={`w-full text-center px-2 py-2 rounded-lg text-xs font-semibold mb-2 transition cursor-pointer ${
            activeFilter === "in-progress"
              ? "bg-purple-100 text-purple-700"
              : "text-gray-700 hover:bg-gray-100"
          }`}
        >
          In-Progress
        </button>

        {/* PLANNED */}
        <button
          onClick={() => setActiveFilter("planned")}
          className={`w-full text-center px-2 py-2 rounded-lg text-xs font-semibold mb-2 transition cursor-pointer ${
            activeFilter === "planned"
              ? "bg-orange-100 text-[#FF7300]"
              : "text-gray-700 hover:bg-gray-100"
          }`}
        >
          Planned
        </button>

        {/* COMPLETED */}
        <button
          onClick={() => setActiveFilter("completed")}
          className={`w-full text-center px-2 py-2 rounded-lg text-xs font-semibold mb-2 transition cursor-pointer ${
            activeFilter === "completed"
              ? "bg-green-100 text-green-700"
              : "text-gray-700 hover:bg-gray-100"
          }`}
        >
          completed
        </button>

        {/* BLOCKED */}
        <button
          onClick={() => setActiveFilter("blocked")}
          className={`w-full text-center px-2 py-2 rounded-lg text-xs font-semibold mb-2 transition cursor-pointer ${
            activeFilter === "blocked"
              ? "bg-red-100 text-red-700"
              : "text-gray-700 hover:bg-gray-100"
          }`}
        >
          Blocked
        </button>

        {/* SCREENSHOTS (Management only) */}
        {isManagement && (
          <>
            <div className="w-full h-px bg-gray-200 my-1" />
            <button
              onClick={onOpenScreenshots}
              className={`w-full text-center px-2 py-2 rounded-lg text-xs font-semibold mt-1 transition cursor-pointer ${
                activeFilter === "screenshots"
                  ? "bg-slate-800 text-white"
                  : "text-gray-700 hover:bg-gray-100"
              }`}
            >
              Screenshots
            </button>
          </>
        )}

        {/* ================= SETTINGS FOOTER ================= */}
        <div className="mt-auto pt-4 flex justify-center" ref={wrapperRef}>
          {/* ⚙️ SETTINGS BUTTON */}
          <button
            onClick={() => setShowSettings((v) => !v)}
            className="relative w-10 h-10 rounded-full mb-5 border border-gray-300 flex items-center justify-center hover:bg-gray-100 transition"
          >
            <Settings size={20} />

            {/* BLUE DOT when update found */}
            {(updateReady || updateStatus.includes("found")) && (
              <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-blue-500 rounded-full animate-pulse" />
            )}
          </button>

          {/* ================= POPUP ================= */}
          {showSettings && (
            <div
              className="
                absolute
                bottom-14
                left-1/2
                -translate-x-1/2
                w-[100px]
                bg-white
                border border-gray-200
                rounded-xl
                shadow-2xl
                p-3
                z-50
              "
            >
              <button
                onClick={handleCheckUpdates}
                className="w-full bg-blue-500 text-white text-sm py-2 rounded-lg hover:bg-blue-600 transition"
              >
                Check for Updates
              </button>

              <div className="text-[11px] text-gray-500 mt-2 text-center break-words leading-tight">
                {updateStatus}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
