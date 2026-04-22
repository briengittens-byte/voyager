import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { useColorScheme } from "react-native";
import * as Location from "expo-location";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api, getDeviceId, IncidentT, PlaceT, UserT } from "./api";
import { darkTheme, lightTheme, ThemeColors } from "./theme";

type LocT = { lat: number; lng: number; speed?: number; heading?: number } | null;

type Destination = { lat: number; lng: number; name: string } | null;

type Settings = {
  speedLimitKmh: number;
  speedAlertsEnabled: boolean;
  voiceEnabled: boolean;
};

const DEFAULT_SETTINGS: Settings = {
  speedLimitKmh: 50,
  speedAlertsEnabled: true,
  voiceEnabled: true,
};

const SETTINGS_KEY = "@rc_settings";
const ACTIVE_TRIP_KEY = "@rc_active_trip";
const OFFLINE_COUNT_KEY = "@rc_offline_count";

type AppCtx = {
  deviceId: string | null;
  user: UserT | null;
  refreshUser: () => Promise<void>;
  location: LocT;
  places: PlaceT[];
  refreshPlaces: () => Promise<void>;
  incidents: IncidentT[];
  refreshIncidents: () => Promise<void>;
  theme: ThemeColors;
  isDark: boolean;
  destination: Destination;
  setDestination: (d: Destination) => void;
  permissionDenied: boolean;
  // settings
  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  // trip resume
  pendingResume: Destination;
  clearPendingResume: () => Promise<void>;
  // offline tiles
  offlineTileCount: number;
  setOfflineTileCount: (n: number) => Promise<void>;
};

const Ctx = createContext<AppCtx | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const scheme = useColorScheme();
  const isDark = scheme === "dark";
  const theme = isDark ? darkTheme : lightTheme;

  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [user, setUser] = useState<UserT | null>(null);
  const [location, setLocation] = useState<LocT>(null);
  const [places, setPlaces] = useState<PlaceT[]>([]);
  const [incidents, setIncidents] = useState<IncidentT[]>([]);
  const [destination, setDestinationState] = useState<Destination>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [pendingResume, setPendingResume] = useState<Destination>(null);
  const [offlineTileCount, setOfflineTileCountState] = useState(0);

  // Init device, user, settings, resume
  useEffect(() => {
    (async () => {
      const id = await getDeviceId();
      setDeviceId(id);
      try {
        const u = await api.initUser(id);
        setUser(u);
      } catch (e) {
        console.warn("initUser failed", e);
      }
      // settings
      try {
        const raw = await AsyncStorage.getItem(SETTINGS_KEY);
        if (raw) setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(raw) });
      } catch { }
      // trip resume
      try {
        const raw = await AsyncStorage.getItem(ACTIVE_TRIP_KEY);
        if (raw) setPendingResume(JSON.parse(raw));
      } catch { }
      // offline tile count
      try {
        const raw = await AsyncStorage.getItem(OFFLINE_COUNT_KEY);
        if (raw) setOfflineTileCountState(parseInt(raw, 10) || 0);
      } catch { }
    })();
  }, []);

  // Location tracking
  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setPermissionDenied(true);
        setLocation({ lat: 40.7128, lng: -74.006 });
        return;
      }
      try {
        const first = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        setLocation({
          lat: first.coords.latitude,
          lng: first.coords.longitude,
          speed: first.coords.speed ?? 0,
          heading: first.coords.heading ?? 0,
        });
        sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 2000,
            distanceInterval: 3,
          },
          (loc) => {
            setLocation({
              lat: loc.coords.latitude,
              lng: loc.coords.longitude,
              speed: loc.coords.speed ?? 0,
              heading: loc.coords.heading ?? 0,
            });
          }
        );
      } catch (e) {
        setLocation({ lat: 40.7128, lng: -74.006 });
      }
    })();
    return () => {
      sub?.remove();
    };
  }, []);

  // When destination is set, persist for trip resume; when cleared, remove
  const setDestination = useCallback((d: Destination) => {
    setDestinationState(d);
    if (d) {
      AsyncStorage.setItem(ACTIVE_TRIP_KEY, JSON.stringify(d)).catch(() => { });
    } else {
      AsyncStorage.removeItem(ACTIVE_TRIP_KEY).catch(() => { });
    }
  }, []);

  const clearPendingResume = useCallback(async () => {
    setPendingResume(null);
    await AsyncStorage.removeItem(ACTIVE_TRIP_KEY);
  }, []);

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next)).catch(() => { });
      return next;
    });
  }, []);

  const setOfflineTileCount = useCallback(async (n: number) => {
    setOfflineTileCountState(n);
    await AsyncStorage.setItem(OFFLINE_COUNT_KEY, String(n));
  }, []);

  const refreshUser = useCallback(async () => {
    if (!deviceId) return;
    try {
      const u = await api.getUser(deviceId);
      setUser(u);
    } catch { }
  }, [deviceId]);

  const refreshPlaces = useCallback(async () => {
    if (!deviceId) return;
    try {
      const p = await api.listPlaces(deviceId);
      setPlaces(p);
    } catch { }
  }, [deviceId]);

  const refreshIncidents = useCallback(async () => {
    try {
      const i = await api.listIncidents(location?.lat, location?.lng);
      setIncidents(i);
    } catch { }
  }, [location?.lat, location?.lng]);

  useEffect(() => {
    if (deviceId) refreshPlaces();
  }, [deviceId, refreshPlaces]);

  useEffect(() => {
    refreshIncidents();
    const t = setInterval(refreshIncidents, 30000);
    return () => clearInterval(t);
  }, [refreshIncidents]);

  return (
    <Ctx.Provider
      value={{
        deviceId,
        user,
        refreshUser,
        location,
        places,
        refreshPlaces,
        incidents,
        refreshIncidents,
        theme,
        isDark,
        destination,
        setDestination,
        permissionDenied,
        settings,
        updateSettings,
        pendingResume,
        clearPendingResume,
        offlineTileCount,
        setOfflineTileCount,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp must be used within AppProvider");
  return c;
}
