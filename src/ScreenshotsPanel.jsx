import { useEffect, useState } from "react";
import api from "./api";

const API_ORIGIN = new URL(api.defaults.baseURL).origin;

const todayIST = () =>
  new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

const fullUrl = (url) =>
  !url ? "" : /^https?:\/\//.test(url) ? url : `${API_ORIGIN}${url}`;

const timeIST = (iso) =>
  new Date(iso).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
  });

const hourIST = (iso) =>
  Number(
    new Date(iso).toLocaleString("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      hour12: false,
    }),
  ) % 24;

const hourLabel = (h) => {
  const f = (x) => `${((x + 11) % 12) + 1}${x % 24 < 12 ? " AM" : " PM"}`;
  return `${f(h)} – ${f(h + 1)}`;
};

const SLOT_MIN = 2.5; // one snapshot ≈ 2.5 min of tracked work

const fmtMin = (min) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h}h ${m}m` : `${m}m`;
};

/* Management only: browse employees' random screen + webcam snapshots */
export default function ScreenshotsPanel() {
  const [date, setDate] = useState(todayIST());
  const [employees, setEmployees] = useState([]);
  const [userId, setUserId] = useState("");
  const [snapshots, setSnapshots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [openIndex, setOpenIndex] = useState(null);

  /* employees who have snapshots on the selected date */
  useEffect(() => {
    let cancelled = false;
    setError("");
    api
      .get("/work-snapshots/employees", { params: { date } })
      .then((res) => {
        if (cancelled) return;
        const list = res.data?.employees || [];
        setEmployees(list);
        setUserId((cur) =>
          list.some((e) => String(e.id) === String(cur))
            ? cur
            : list[0]
              ? String(list[0].id)
              : "",
        );
      })
      .catch(() => !cancelled && setError("Could not load employees"));
    return () => {
      cancelled = true;
    };
  }, [date]);

  const loadSnapshots = async () => {
    if (!userId) {
      setSnapshots([]);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/work-snapshots", {
        params: { date, userId },
      });
      setSnapshots(res.data?.snapshots || []);
    } catch {
      setError("Could not load screenshots");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshots();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, date]);

  /* keyboard navigation in the viewer */
  useEffect(() => {
    if (openIndex === null) return;
    const onKey = (e) => {
      if (e.key === "Escape") setOpenIndex(null);
      if (e.key === "ArrowRight")
        setOpenIndex((i) => Math.min(i + 1, snapshots.length - 1));
      if (e.key === "ArrowLeft") setOpenIndex((i) => Math.max(i - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openIndex, snapshots.length]);

  const open = openIndex !== null ? snapshots[openIndex] : null;

  /* ===== TIME LOG ANALYTICS ===== */
  const first = snapshots[0];
  const last = snapshots[snapshots.length - 1];
  const camMissed = snapshots.filter((s) => !s.webcam).length;
  const hours = [];
  snapshots.forEach((s, index) => {
    const h = hourIST(s.captured_at);
    let g = hours.find((x) => x.hour === h);
    if (!g) {
      g = { hour: h, items: [] };
      hours.push(g);
    }
    g.items.push({ ...s, index });
  });
  const maxPerHour = 24; // 60 / 2.5

  return (
    <div className="flex flex-col h-full">
      {/* FILTERS */}
      <div className="flex items-center gap-2 mb-3">
        <input
          type="date"
          value={date}
          max={todayIST()}
          onChange={(e) => setDate(e.target.value)}
          className="border border-gray-200 rounded-lg px-2 py-1 text-xs"
        />
        <select
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          className="flex-1 border border-gray-200 rounded-lg px-2 py-1 text-xs min-w-0"
        >
          {employees.length === 0 && <option value="">No snapshots</option>}
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.username} ({e.count})
            </option>
          ))}
        </select>
        <button
          onClick={loadSnapshots}
          className="text-xs px-3 py-1 rounded-lg bg-[#FF7300] text-white cursor-pointer"
        >
          Refresh
        </button>
      </div>

      {/* GRID */}
      <div className="overflow-auto no-scrollbar flex-1">
        {error ? (
          <div className="text-center text-sm text-red-500 py-10">{error}</div>
        ) : loading ? (
          <div className="text-center text-sm text-gray-400 py-10">
            Loading…
          </div>
        ) : snapshots.length === 0 ? (
          <div className="text-center text-sm text-gray-400 py-10">
            No screenshots for this day
          </div>
        ) : (
          <div className="space-y-3">
            {/* SUMMARY */}
            <div>
              <div className="text-xs font-semibold text-gray-700 mb-1.5">
                Time Log Analytics
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[
                  ["First activity", timeIST(first.captured_at)],
                  ["Last activity", timeIST(last.captured_at)],
                  ["Tracked (approx.)", fmtMin(snapshots.length * SLOT_MIN)],
                  [
                    "Snapshots",
                    `${snapshots.length}${camMissed ? ` · ${camMissed} no cam` : ""}`,
                  ],
                ].map(([label, value]) => (
                  <div key={label} className="bg-gray-50 rounded-lg px-2 py-1.5">
                    <div className="text-[9px] text-gray-400">{label}</div>
                    <div className="text-xs font-semibold">{value}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* HOUR BY HOUR */}
            {hours.map((g) => {
              const pct = Math.min(100, Math.round((g.items.length / maxPerHour) * 100));
              return (
                <div key={g.hour}>
                  <div className="flex items-center gap-2 mb-1.5">
                    <div className="text-[11px] font-semibold w-[92px] shrink-0">
                      {hourLabel(g.hour)}
                    </div>
                    <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#FF7300] rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="text-[10px] text-gray-500 w-[70px] text-right shrink-0">
                      {fmtMin(g.items.length * SLOT_MIN)} · {pct}%
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {g.items.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => setOpenIndex(s.index)}
                        className="bg-black rounded-lg p-1.5 text-left hover:ring-2 hover:ring-[#FF7300] cursor-pointer"
                      >
                        <div className="flex gap-1.5 h-[70px]">
                          <div className="flex-[2] bg-gray-900 rounded overflow-hidden">
                            {s.screenshot ? (
                              <img
                                src={fullUrl(s.screenshot.url)}
                                loading="lazy"
                                alt="screen"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[9px] text-gray-500">
                                no screen
                              </div>
                            )}
                          </div>
                          <div className="flex-1 bg-gray-900 rounded overflow-hidden">
                            {s.webcam ? (
                              <img
                                src={fullUrl(s.webcam.url)}
                                loading="lazy"
                                alt="webcam"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[9px] text-gray-500 text-center px-1">
                                no camera
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex justify-between items-center mt-1 px-0.5">
                          <span className="text-[10px] font-semibold text-white">
                            {timeIST(s.captured_at)}
                          </span>
                          <span className="text-[9px] text-gray-400 truncate ml-2">
                            {s.task_title || "—"}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* VIEWER */}
      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex flex-col"
          onClick={() => setOpenIndex(null)}
        >
          <div
            className="flex items-center justify-between px-4 py-2 text-white text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <span className="font-semibold">{timeIST(open.captured_at)}</span>
              {" · "}
              {open.task_title || "—"}
              {open.webcam_error && (
                <span className="text-red-300"> · camera: {open.webcam_error}</span>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button
                disabled={openIndex === 0}
                onClick={() => setOpenIndex(openIndex - 1)}
                className="disabled:opacity-30 cursor-pointer"
              >
                ◀ Prev
              </button>
              <span>
                {openIndex + 1}/{snapshots.length}
              </span>
              <button
                disabled={openIndex === snapshots.length - 1}
                onClick={() => setOpenIndex(openIndex + 1)}
                className="disabled:opacity-30 cursor-pointer"
              >
                Next ▶
              </button>
              <button
                onClick={() => setOpenIndex(null)}
                className="ml-2 text-base cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
          <div
            className="flex-1 flex items-center justify-center gap-3 p-3 min-h-0 bg-black"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-[3] h-full flex items-center justify-center min-w-0">
              {open.screenshot ? (
                <img
                  src={fullUrl(open.screenshot.url)}
                  alt="screen"
                  className="max-w-full max-h-full object-contain"
                />
              ) : (
                <span className="text-gray-500 text-sm">no screen</span>
              )}
            </div>
            <div className="flex-1 h-full flex items-center justify-center min-w-0">
              {open.webcam ? (
                <img
                  src={fullUrl(open.webcam.url)}
                  alt="webcam"
                  className="max-w-full max-h-full object-contain rounded-lg"
                />
              ) : (
                <span className="text-gray-500 text-sm">no camera</span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
