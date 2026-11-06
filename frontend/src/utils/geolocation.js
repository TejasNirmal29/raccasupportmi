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
 * Get a fresh device location for clock-in / clock-out.
 * Prefer cached/network-assisted mobile location before waiting on GPS, which
 * is often slow or unavailable indoors. Try higher accuracy before failing.
 *
 * @param {{ timeoutMs?: number }} [options] timeout for the final GPS attempt
 * @returns {Promise<{ latitude: number, longitude: number, accuracy: number | null }>}
 */
export async function getClockLocation({ timeoutMs = 25_000 } = {}) {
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

  let bestLocation = null;
  let lastError = null;
  const attempts = [
    // A recent fix usually returns immediately on mobile, even indoors.
    { enableHighAccuracy: false, timeout: 4_000, maximumAge: 45_000 },
    // Ask Wi-Fi/cell-assisted location for a new fix before waiting on GPS.
    { enableHighAccuracy: false, timeout: 12_000, maximumAge: 0 },
    // Last attempt: wait longer for a fresh GPS fix.
    { enableHighAccuracy: true, timeout: Math.max(timeoutMs, 25_000), maximumAge: 0 },
  ];

  for (const options of attempts) {
    try {
      const location = coordsFrom(await readPosition(options));
      if (
        !bestLocation ||
        (location.accuracy ?? Number.POSITIVE_INFINITY) <
          (bestLocation.accuracy ?? Number.POSITIVE_INFINITY)
      ) {
        bestLocation = location;
      }
      if (
        location.accuracy == null ||
        location.accuracy <= MAX_CLOCK_LOCATION_ACCURACY_METERS
      ) {
        return location;
      }
      lastError = new LocationError(
        LocationKind.UNAVAILABLE,
        `GPS accuracy is too low (±${Math.round(location.accuracy)} m). Move outdoors or near a window and try again.`,
      );
    } catch (err) {
      // A denied site permission is definitive; never hide it with a retry.
      if (err?.code === 1) throw toLocationError(err);
      lastError = err;
    }
  }

  if (bestLocation) return validateClockAccuracy(bestLocation);
  throw toLocationError(lastError);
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
