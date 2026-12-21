// Live weather + air quality proxy using Open-Meteo (free, no API key).
// Real readings are returned when the upstream is reachable; otherwise we
// return the last live reading (clearly marked stale) or an explicit
// "unavailable" state — never fabricated numbers.
import { get, run } from './db.js';
import { CITIES } from '../shared/cities.js';

const TTL_MS = 10 * 60 * 1000;
const WEATHER_CODES = {
  0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
  45: 'Fog', 48: 'Depositing rime fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Dense drizzle',
  56: 'Freezing drizzle', 57: 'Dense freezing drizzle', 61: 'Slight rain', 63: 'Moderate rain',
  65: 'Heavy rain', 66: 'Freezing rain', 67: 'Heavy freezing rain', 71: 'Slight snowfall',
  73: 'Snowfall', 75: 'Heavy snowfall', 77: 'Snow grains', 80: 'Slight rain showers',
  81: 'Moderate rain showers', 82: 'Violent rain showers', 85: 'Slight snow showers',
  86: 'Heavy snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with heavy hail',
};

export function aqiCategory(aqi) {
  if (aqi == null) return null;
  if (aqi <= 50) return { key: 'good', label: 'Good' };
  if (aqi <= 100) return { key: 'moderate', label: 'Moderate' };
  if (aqi <= 150) return { key: 'sensitive', label: 'Unhealthy for sensitive groups' };
  if (aqi <= 200) return { key: 'unhealthy', label: 'Unhealthy' };
  if (aqi <= 300) return { key: 'very_unhealthy', label: 'Very unhealthy' };
  return { key: 'hazardous', label: 'Hazardous' };
}

export function resolveLocation({ region, lat, lng }) {
  if (lat != null && lng != null && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
    return { region: region || 'Current location', lat: Number(lat), lng: Number(lng) };
  }
  if (region) {
    const city = CITIES.find((c) => c.region === region) || CITIES.find((c) => c.name === region);
    if (city) return { region: city.region, lat: city.lat, lng: city.lng };
  }
  return null;
}

async function fetchJson(url, timeoutMs = 7000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`Upstream responded ${res.status}`);
  return res.json();
}

async function fetchLive(lat, lng) {
  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,wind_speed_10m,weather_code` +
    `&daily=temperature_2m_max,precipitation_sum,wind_gusts_10m_max&timezone=Asia%2FKolkata&forecast_days=2`;
  const airUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}` +
    `&current=pm2_5,pm10,us_aqi&timezone=Asia%2FKolkata`;

  const [forecastRes, airRes] = await Promise.allSettled([fetchJson(forecastUrl), fetchJson(airUrl)]);
  if (forecastRes.status !== 'fulfilled' && airRes.status !== 'fulfilled') {
    throw new Error('Weather and air-quality services are unreachable from the server.');
  }
  const out = { weather: null, aqi: null, partial: false };
  if (forecastRes.status === 'fulfilled') {
    const f = forecastRes.value;
    const cur = f.current || {};
    out.weather = {
      temperature_c: cur.temperature_2m ?? null,
      feels_like_c: cur.apparent_temperature ?? null,
      humidity_pct: cur.relative_humidity_2m ?? null,
      wind_kmh: cur.wind_speed_10m ?? null,
      precipitation_mm: cur.precipitation ?? null,
      condition: WEATHER_CODES[cur.weather_code] || 'Unknown',
      weather_code: cur.weather_code ?? null,
      daily_max_temp_c: f.daily?.temperature_2m_max?.[0] ?? null,
      daily_precip_mm: f.daily?.precipitation_sum?.[0] ?? null,
      daily_gust_kmh: f.daily?.wind_gusts_10m_max?.[0] ?? null,
      observed_at: cur.time || null,
    };
  } else {
    out.partial = true;
  }
  if (airRes.status === 'fulfilled') {
    const a = airRes.value;
    const cur = a.current || {};
    out.aqi = {
      us_aqi: cur.us_aqi ?? null,
      pm2_5: cur.pm2_5 ?? null,
      pm10: cur.pm10 ?? null,
      category: aqiCategory(cur.us_aqi),
      observed_at: cur.time || null,
    };
  } else {
    out.partial = true;
  }
  return out;
}

export async function getEnvironment(query) {
  const loc = resolveLocation(query || {});
  if (!loc) {
    return { live: false, available: false, error: 'unknown_location', message: 'Choose a region or share coordinates.' };
  }
  const key = `${loc.region}@${loc.lat.toFixed(2)},${loc.lng.toFixed(2)}`;
  const cached = get('SELECT payload, fetched_at FROM live_cache WHERE cache_key = ?', [key]);
  const cachedAge = cached ? Date.now() - new Date(cached.fetched_at).getTime() : Infinity;
  if (cached && cachedAge < TTL_MS) {
    const payload = JSON.parse(cached.payload);
    return { ...payload, live: true, cached: false, source: 'Open-Meteo' };
  }
  try {
    const fresh = await fetchLive(loc.lat, loc.lng);
    const payload = { region: loc.region, latitude: loc.lat, longitude: loc.lng, ...fresh };
    const stamp = new Date().toISOString();
    run('INSERT INTO live_cache(cache_key, payload, fetched_at) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload, fetched_at=excluded.fetched_at', [key, JSON.stringify(payload), stamp]);
    return { ...payload, live: true, cached: false, source: 'Open-Meteo', fetched_at: stamp };
  } catch (err) {
    if (cached) {
      return {
        ...JSON.parse(cached.payload),
        live: false,
        available: true,
        stale: true,
        source: 'Open-Meteo',
        fetched_at: cached.fetched_at,
        error: 'upstream_unreachable',
        message: 'Live feed unreachable — showing the last real reading.',
      };
    }
    return {
      region: loc.region,
      latitude: loc.lat,
      longitude: loc.lng,
      live: false,
      available: false,
      error: 'upstream_unreachable',
      message: 'Live weather/AQI is unavailable right now (Open-Meteo unreachable). No values are shown rather than simulated ones.',
    };
  }
}
