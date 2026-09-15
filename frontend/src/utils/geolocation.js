/**
 * Attendance GPS capture.
 *
 * Important: phone Location/GPS ON is not the same as this website being Allowed
 * in the browser. We never treat "GPS unavailable" as "permission denied".
 */

export const LocationKind = {
  INSECURE: "insecure",
  UNSUPPORTED: "unsupported",
  DENIED: "denied",
  UNAVAILABLE: "unavailable",
  TIMEOUT: "timeout",
};

export const MAX_CLOCK_LOCATION_ACCURACY_METERS = 1000;

export class LocationError extends Error {
  /** @param {string} kind @param {string} message */
  constructor(kind, message) {
    super(message);
    this.name = "LocationError";
    this.kind = kind;
  }
}

function readPosition(options) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

function toLocationError(err) {
  const code = err?.code;
  if (code === 1) {
    return new LocationError(
      LocationKind.DENIED,
      "This website is blocked from using location. Allow Location for this site in the browser (lock icon by the URL), reload, then try again.",
    );
  }
  if (code === 3) {
    return new LocationError(
      LocationKind.TIMEOUT,
      "GPS took too long. Move near a window or outdoors and try again.",
    );
  }
  return new LocationError(
    LocationKind.UNAVAILABLE,
    "Could not read GPS yet. Keep phone Location ON, move near a window, and try again.",
  );
}

function coordsFrom(pos) {
  return {
    latitude: pos.coords.latitude,
    longitude: pos.coords.longitude,
    accuracy:
      typeof pos.coords.accuracy === "number" ? pos.coords.accuracy : null,
  };
}

function validateClockAccuracy(location) {
  if (
    location.accuracy != null &&
    location.accuracy > MAX_CLOCK_LOCATION_ACCURACY_METERS
  ) {
    throw new LocationError(
      LocationKind.UNAVAILABLE,
      `GPS accuracy is too low (±${Math.round(location.accuracy)} m). Move outdoors or near a window and try again.`,
    );
  }
  return location;
}

/**
 * Get a GPS fix for clock-in / clock-out.
 * Tries high accuracy first, then a faster network/Wi‑Fi fix.
 *
 * @param {{ timeoutMs?: number }} [options]
 * @returns {Promise<{ latitude: number, longitude: number, accuracy: number | null }>}
 */
export async function getClockLocation({ timeoutMs = 12_000 } = {}) {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    throw new LocationError(
      LocationKind.INSECURE,
      "Open this app with https:// (not http://), then allow location and try again.",
    );
  }

  if (typeof navigator === "undefined" || !navigator.geolocation) {
    throw new LocationError(
      LocationKind.UNSUPPORTED,
      "Location is not supported on this device. Use a phone browser with GPS.",
    );
  }

  // Pass 1: fresh high-accuracy (best for audit / maps).
  try {
    const pos = await readPosition({
      enableHighAccuracy: true,
      timeout: timeoutMs,
      maximumAge: 0,
    });
    return validateClockAccuracy(coordsFrom(pos));
  } catch (firstErr) {
    // Site blocked — do not pretend it is a weak GPS signal.
    if (firstErr?.code === 1) throw toLocationError(firstErr);

    // Pass 2: allow cached / network location (works better indoors).
    try {
      const pos = await readPosition({
        enableHighAccuracy: false,
        timeout: Math.min(timeoutMs, 10_000),
        maximumAge: 60_000,
      });
      return validateClockAccuracy(coordsFrom(pos));
    } catch (secondErr) {
      if (secondErr instanceof LocationError) throw secondErr;
      throw toLocationError(secondErr?.code ? secondErr : firstErr);
    }
  }
}

/** Short label for UI status rows. */
export function locationErrorTitle(err) {
  switch (err?.kind) {
    case LocationKind.INSECURE:
      return "Needs HTTPS";
    case LocationKind.UNSUPPORTED:
      return "GPS not supported";
    case LocationKind.DENIED:
      return "Website location blocked";
    case LocationKind.TIMEOUT:
      return "GPS timed out";
    case LocationKind.UNAVAILABLE:
      return "GPS not ready";
    default:
      return "Location failed";
  }
}

export function mapsUrl(lat, lng) {
  if (lat == null || lng == null) return null;
  return `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`;
}
