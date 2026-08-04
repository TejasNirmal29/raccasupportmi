/** Persist recent quotation export downloads for the dashboard widget. */

export function logRecentDownload(entry) {
  try {
    const key = "quotation_recent_downloads";
    const prev = JSON.parse(localStorage.getItem(key) || "[]");
    const next = [{ ...entry, at: new Date().toISOString() }, ...prev].slice(
      0,
      20,
    );
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

export function getRecentDownloads() {
  try {
    return JSON.parse(localStorage.getItem("quotation_recent_downloads") || "[]");
  } catch {
    return [];
  }
}
