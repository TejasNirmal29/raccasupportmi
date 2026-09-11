/**
 * Request the browser GPS fix for clock-in / clock-out.
 * Rejects with a user-friendly message if permission is denied or unavailable.
 *
 * Note: Phone "Location ON" is not enough — this website must also be Allowed
 * in the browser site settings.
 */

export const LOCATION_DENIED_HINT =
  "Your phone Location can be ON, but this website is still blocked. Allow Location for this site, then try again.";

function detectMobilePlatform() {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  if (/iPad|iPhone|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

/** Numbered steps — site permission (not only phone GPS). */
export function locationDeniedFixSteps() {
  const platform = detectMobilePlatform();

  if (platform === "ios") {
    return [
      "Phone Location can stay ON — that alone is not enough",
      "In Safari: tap Aa in the address bar → Website Settings → Location → Allow",
      "Or: iPhone Settings → Safari → Location → Allow / Ask",
      "If using Chrome: Settings → Sites → this site → Location → Allow",
      "Reload this page, then tap clock-in again and choose Allow",
    ];
  }
  if (platform === "android") {
    return [
      "Phone Location / GPS can stay ON — that alone is not enough",
      "Tap the lock or tune icon next to the website address",
      "Permissions → Location → Allow (for this site)",
      "Reload this page, then tap clock-in again and choose Allow",
    ];
  }
  return [
    "PC/phone Location can stay ON — this website still needs Allow",
    "Click the lock icon left of the URL",
    "Site settings → Location → Allow",
    "Reload this page and clock in again",
  ];
}

export function locationHelpCopy() {
  const platform = detectMobilePlatform();
  const title =
    platform === "ios"
      ? "Allow this website on iPhone"
      : platform === "android"
        ? "Allow this website on Android"
        : "Allow this website in your browser";

  return {
    platform,
    title,
    intro:
      "Phone Location ON ≠ website permission. Attendance needs this site allowed to use GPS.",
    steps: locationDeniedFixSteps(),
  };
}

export function formatLocationError(err) {
  const code = err?.code;
  if (code === 1) {
    const help = locationHelpCopy();
    return {
      title: "Website location is blocked",
      message: LOCATION_DENIED_HINT,
      steps: help.steps,
      denied: true,
      help,
    };
  }
  if (code === 2) {
    return {
      title: "Could not read GPS",
      message:
        "Permission may be OK, but the phone could not get a GPS fix yet. Move near a window or outdoors and try again.",
      steps: [
        "Keep phone Location / GPS ON",
        "Move outdoors or near a window",
        "Wait 5–10 seconds, then tap clock-in again",
      ],
      denied: false,
    };
  }
  if (code === 3) {
    return {
      title: "GPS timed out",
      message:
        "Location permission may already be allowed — GPS just took too long. Try again near a window.",
      steps: [
        "Move outdoors or near a window",
        "Wait a few seconds",
        "Tap clock-in again",
      ],
      denied: false,
    };
  }
  return {
    title: "Unable to get your location",
    message: err?.message || "Location is required for attendance.",
    steps: [],
    denied: false,
  };
}

/**
 * Query Permissions API when available.
 * Returns "granted" | "denied" | "prompt" | "unsupported" | "insecure"
 */
export async function getLocationPermissionState() {
  if (typeof window === "undefined") return "unsupported";
  if (!window.isSecureContext) return "insecure";
  if (!navigator.geolocation) return "unsupported";
  try {
    if (!navigator.permissions?.query) return "prompt";
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status.state;
  } catch {
    return "prompt";
  }
}

/**
 * Actually request a position once to verify access (better than Permissions API alone).
 * Resolves with "granted" | "denied" | "unavailable" | "timeout" | "insecure" | "unsupported"
 */
export function probeClockLocation(timeoutMs = 12_000) {
  return new Promise((resolve) => {
    if (typeof window !== "undefined" && !window.isSecureContext) {
      resolve("insecure");
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve("unsupported");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      () => resolve("granted"),
      (err) => {
        if (err?.code === 1) resolve("denied");
        else if (err?.code === 3) resolve("timeout");
        else resolve("unavailable");
      },
      {
        enableHighAccuracy: false,
        timeout: timeoutMs,
        maximumAge: 60_000,
      },
    );
  });
}

function readPosition(options) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

export async function getClockLocation(timeoutMs = 20_000) {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    const info = {
      title: "Location needs HTTPS",
      message:
        "Open this app with https:// (not http://), then allow location and try again.",
      steps: [
        "Open the app using https:// in your mobile browser",
        "Allow Location when the phone asks",
        "Try clock-in again",
      ],
      denied: true,
      help: locationHelpCopy(),
    };
    throw Object.assign(new Error(info.message), { code: 1, info });
  }

  if (typeof navigator === "undefined" || !navigator.geolocation) {
    const info = formatLocationError({ code: 2 });
    throw Object.assign(
      new Error(
        "Location is not supported on this device. Use a phone or browser with GPS.",
      ),
      { code: 2, info },
    );
  }

  try {
    // Prefer high accuracy first (maps / audit).
    const pos = await readPosition({
      enableHighAccuracy: true,
      timeout: timeoutMs,
      maximumAge: 0,
    });
    return {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      accuracy:
        typeof pos.coords.accuracy === "number" ? pos.coords.accuracy : null,
    };
  } catch (firstErr) {
    // Real site-block — do not retry as if GPS failed.
    if (firstErr?.code === 1) {
      const info = formatLocationError(firstErr);
      throw Object.assign(new Error(info.message), {
        code: 1,
        info,
      });
    }

    // Permission OK but high-accuracy failed (indoors) — retry network/Wi‑Fi fix.
    try {
      const pos = await readPosition({
        enableHighAccuracy: false,
        timeout: Math.min(timeoutMs, 15_000),
        maximumAge: 30_000,
      });
      return {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy:
          typeof pos.coords.accuracy === "number" ? pos.coords.accuracy : null,
      };
    } catch (secondErr) {
      const err = secondErr?.code ? secondErr : firstErr;
      const info = formatLocationError(err);
      throw Object.assign(new Error(info.message), {
        code: err?.code,
        info,
      });
    }
  }
}

export function mapsUrl(lat, lng) {
  if (lat == null || lng == null) return null;
  return `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`;
}
