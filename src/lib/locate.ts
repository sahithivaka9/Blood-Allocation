import type { Point } from "./geo";

const OTHER_WAY = "Tap your place on the map, or type a city or PIN code.";

/** Explains each failure, so people know what to do next. */
export function locationProblem(code: number): string {
  if (code === 1) return `Location is blocked for this site. Allow it in your browser's site settings (the icon beside the web address) and check that location is on for your device. Or: ${OTHER_WAY}`;
  if (code === 3) return `Finding your location took too long. ${OTHER_WAY}`;
  return `Your device couldn't find its location. ${OTHER_WAY}`;
}

const ask = (options: PositionOptions) =>
  new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, options));

export async function currentPosition(): Promise<{ point: Point; accuracyKm: number }> {
  if (!window.isSecureContext) throw new Error(`Browsers share location only with secure (https) websites. ${OTHER_WAY}`);
  if (!navigator.geolocation) throw new Error(`This browser can't share your location. ${OTHER_WAY}`);
  try {
    const { coords } = await ask({ timeout: 10_000, maximumAge: 60_000 }).catch((e: GeolocationPositionError) => {
      if (e.code === 1) throw e;
      return ask({ enableHighAccuracy: true, timeout: 20_000, maximumAge: 60_000 }); // Second try, with GPS
    });
    return { point: { latitude: coords.latitude, longitude: coords.longitude }, accuracyKm: coords.accuracy / 1000 };
  } catch (e) {
    throw new Error(locationProblem((e as GeolocationPositionError).code));
  }
}
