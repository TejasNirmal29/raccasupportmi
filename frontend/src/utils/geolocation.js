/**
 * Request the browser GPS fix for clock-in / clock-out.
 * Rejects with a user-friendly message if permission is denied or unavailable.
 */
export function getClockLocation(timeoutMs = 20_000) {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(
        new Error(
          "Location is not supported on this device. Use a phone or browser with GPS.",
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
        let message = "Unable to get your location.";
        if (err?.code === 1) {
          message =
            "Location permission denied. Allow location access to clock in / out.";
        } else if (err?.code === 2) {
          message =
            "Location unavailable. Turn on GPS / location services and try again.";
        } else if (err?.code === 3) {
          message = "Location request timed out. Try again outdoors or near a window.";
        }
        reject(new Error(message));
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
