import AsyncStorage from "@react-native-async-storage/async-storage";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;

const DEVICE_KEY = "@wayze_device_id";

export async function getDeviceId(): Promise<string> {
  let id = await AsyncStorage.getItem(DEVICE_KEY);
  if (!id) {
    id =
      "dev-" +
      Math.random().toString(36).slice(2, 10) +
      "-" +
      Date.now().toString(36);
    await AsyncStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

async function req<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}/api${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`${res.status}: ${t}`);
  }
  return res.json();
}

export type UserT = {
  device_id: string;
  nickname: string;
  points: number;
  km_driven: number;
  reports_count: number;
  level: string;
  created_at: string;
};

export type PlaceT = {
  id: string;
  device_id: string;
  label: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  icon: string;
  color: string;
  created_at: string;
};

export type IncidentT = {
  id: string;
  device_id: string;
  type: string;
  lat: number;
  lng: number;
  note: string;
  verifications: number;
  created_at: string;
};

export type SearchResult = {
  name: string;
  address: string;
  lat: number;
  lng: number;
  type: string;
};

export type RouteStep = {
  instruction: string;
  distance_m: number;
  duration_s: number;
  type: string;
  modifier: string;
  name: string;
  location: [number, number]; // [lng, lat]
};

export type RouteT = {
  distance_m: number;
  duration_s: number;
  geometry: [number, number][]; // [lng, lat] pairs
  steps: RouteStep[];
};

export const api = {
  initUser: (device_id: string, nickname?: string) =>
    req<UserT>("/users/init", {
      method: "POST",
      body: JSON.stringify({ device_id, nickname }),
    }),
  getUser: (device_id: string) => req<UserT>(`/users/${device_id}`),
  logTrip: (device_id: string, km: number) =>
    req<UserT>("/users/trip", {
      method: "POST",
      body: JSON.stringify({ device_id, km }),
    }),
  listPlaces: (device_id: string) => req<PlaceT[]>(`/places/${device_id}`),
  createPlace: (p: Omit<PlaceT, "id" | "created_at">) =>
    req<PlaceT>("/places", { method: "POST", body: JSON.stringify(p) }),
  deletePlace: (id: string) =>
    req<{ success: boolean }>(`/places/${id}`, { method: "DELETE" }),
  listIncidents: (lat?: number, lng?: number) => {
    const q =
      lat !== undefined && lng !== undefined
        ? `?lat=${lat}&lng=${lng}&radius_km=50`
        : "";
    return req<IncidentT[]>(`/incidents${q}`);
  },
  createIncident: (p: {
    device_id: string;
    type: string;
    lat: number;
    lng: number;
    note?: string;
  }) =>
    req<IncidentT>("/incidents", { method: "POST", body: JSON.stringify(p) }),
  verifyIncident: (id: string, device_id: string) =>
    req<{ success: boolean }>(
      `/incidents/${id}/verify?device_id=${device_id}`,
      { method: "POST" }
    ),
  search: (q: string) =>
    req<{ results: SearchResult[] }>(`/search?q=${encodeURIComponent(q)}`),
  route: (from: { lat: number; lng: number }, to: { lat: number; lng: number }) =>
    req<{ routes: RouteT[] }>(
      `/route?from_lat=${from.lat}&from_lng=${from.lng}&to_lat=${to.lat}&to_lng=${to.lng}`
    ),
};

export function fmtDistance(m: number): string {
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}

export function fmtDuration(s: number): string {
  if (s < 60) return `${Math.round(s)}s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}
