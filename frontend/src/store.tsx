import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { useColorScheme } from "react-native";
import * as Location from "expo-location";
import { api, getDeviceId, IncidentT, PlaceT, UserT } from "./api";
import { darkTheme, lightTheme, ThemeColors } from "./theme";

type LocT = { lat: number; lng: number; speed?: number; heading?: number } | null;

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
  destination: { lat: number; lng: number; name: string } | null;
  setDestination: (d: AppCtx["destination"]) => void;
  permissionDenied: boolean;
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
  const [destination, setDestination] = useState<AppCtx["destination"]>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);

  // Initialize device + user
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
    })();
  }, []);

  // Location tracking
  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setPermissionDenied(true);
        // default fallback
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
            timeInterval: 3000,
            distanceInterval: 5,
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
    if (deviceId) {
      refreshPlaces();
    }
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
