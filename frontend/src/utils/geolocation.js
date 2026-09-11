/**
 * Request the browser GPS fix for clock-in / clock-out.
 * Rejects with a user-friendly message if permission is denied or unavailable.
 */

export const LOCATION_DENIED_HINT =
  "Location is blocked for this site. Enable it, then try clock-in again.";

/** Short steps shown when permission is denied (browser “Block”). */
export function locationDeniedFixSteps() {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  const isIOS = /iPad|iPhone|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);

  if (isIOS) {
    return [
      "Open iPhone Settings → Safari (or Chrome) → Location",
      "Set Location to Allow / Ask",
      "Or tap Aa in the address bar → Website Settings → Location → Allow",
      "Reload this page and clock in again",
    ];
  }
  if (isAndroid) {
    return [
      "Tap the lock / tune icon in the address bar",
      "Permissions → Location → Allow",
      "Also turn on device Location / GPS",
      "Reload this page and clock in again",
    ];
  }
  return [
    "Click the lock icon left of the URL",
    "Site settings → Location → Allow",
    "Reload this page and clock in again",
  ];
}

export function formatLocationError(err) {
  const code = err?.code;
  if (code === 1) {
    return {
      title: "Location permission denied",
      message: LOCATION_DENIED_HINT,
      steps: locationDeniedFixSteps(),
      denied: true,
    };
  }
  if (code === 2) {
    return {
      title: "Location unavailable",
      message:
        "Turn on GPS / location services, move outdoors or near a window, then try again.",
      steps: [],
      denied: false,
    };
  }
  if (code === 3) {
    return {
      title: "Location timed out",
      message: "Try again outdoors or near a window with a clearer GPS signal.",
      steps: [],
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
 * Query Permissions API when available (Chrome/Edge/Android).
 * Returns "granted" | "denied" | "prompt" | "unsupported"
 */
export async function getLocationPermissionState() {
  if (typeof window === "undefined") return "unsupported";
  if (!window.isSecureContext) return "insecure";
  if (!navigator.geolocation) return "unsupported";
  try {
    if (!navigator.permissions?.query) return "prompt";
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status.state; // granted | denied | prompt
  } catch {
    return "prompt";
  }
}

export function getClockLocation(timeoutMs = 20_000) {
  return new Promise((resolve, reject) => {
    if (typeof window !== "undefined" && !window.isSecureContext) {
      const info = {
        title: "Location needs HTTPS",
        message:
          "Open this app with https:// (not http://), then allow location and try again.",
        steps: [],
        denied: true,
      };
      reject(
        Object.assign(new Error(info.message), { code: 1, info }),
      );
      return;
    }

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      const info = formatLocationError({ code: 2 });
      reject(
        Object.assign(
          new Error(
            "Location is not supported on this device. Use a phone or browser with GPS.",
          ),
          { code: 2, info },
        ),
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy:
            typeof pos.coords.accuracy === "number"
              ? pos.coords.accuracy
              : null,
        });
      },
      (err) => {
        const info = formatLocationError(err);
        reject(Object.assign(new Error(info.message), { code: err?.code, info }));
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 0,
      },
    );
  });
}

export function mapsUrl(lat, lng) {
  if (lat == null || lng == null) return null;
  return `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`;
}
