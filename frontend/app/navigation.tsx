import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { FontAwesome6 } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Speech from "expo-speech";
import MapViewLeaflet, { MapHandle } from "../src/MapView";
import { useApp } from "../src/store";
import { api, fmtDistance, fmtDuration, RouteT } from "../src/api";

function maneuverIcon(type: string, mod: string): string {
  if (type === "arrive") return "flag-checkered";
  if (type === "depart") return "location-arrow";
  if (type === "roundabout" || type === "rotary") return "arrows-spin";
  if (type === "merge") return "code-merge";
  if (mod === "left" || mod === "sharp left" || mod === "slight left") return "arrow-left";
  if (mod === "right" || mod === "sharp right" || mod === "slight right") return "arrow-right";
  if (mod === "straight" || type === "continue" || type === "new name") return "arrow-up";
  if (type === "on ramp" || type === "off ramp") return "arrow-up-right-from-square";
  return "arrow-up";
}

function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Find index of closest route coordinate to given point
function findClosestIndex(route: [number, number][], lat: number, lng: number): number {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < route.length; i++) {
    const [rLng, rLat] = route[i];
    const d = distanceMeters(lat, lng, rLat, rLng);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

export default function Navigation() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    theme,
    isDark,
    location,
    destination,
    deviceId,
    refreshUser,
    settings,
    setDestination,
  } = useApp();
  const s = styles(theme, isDark);
  const mapRef = useRef<MapHandle>(null);

  const [route, setRoute] = useState<RouteT | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [traveledIndex, setTraveledIndex] = useState(0);
  const [voiceOn, setVoiceOn] = useState(settings.voiceEnabled);
  const [follow, setFollow] = useState(true);
  const [tripStartKm, setTripStartKm] = useState<{ lat: number; lng: number } | null>(null);
  const lastSpokenStepRef = useRef<number>(-1);
  const arrivedRef = useRef(false);
  const lastSpeedWarnRef = useRef<number>(0);

  // Fetch route
  useEffect(() => {
    if (!location || !destination) return;
    (async () => {
      try {
        const res = await api.route(
          { lat: location.lat, lng: location.lng },
          { lat: destination.lat, lng: destination.lng }
        );
        if (res.routes?.length) {
          setRoute(res.routes[0]);
          setTripStartKm({ lat: location.lat, lng: location.lng });
          const pts = res.routes[0].geometry.map((c) => ({ lat: c[1], lng: c[0] }));
          setTimeout(() => mapRef.current?.fitBounds(pts), 600);
          // After initial fit, zoom in to user for follow-mode
          setTimeout(() => {
            if (location) mapRef.current?.flyTo(location.lat, location.lng, 17);
          }, 2000);
        } else {
          Alert.alert("No route", "We couldn't find a driving route.");
        }
      } catch (e) {
        Alert.alert("Routing error", "Please try again.");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destination?.lat, destination?.lng]);

  // Track step progress + traveled portion based on GPS
  useEffect(() => {
    if (!route || !location) return;

    // find closest step
    let bestStep = stepIndex;
    let bestStepDist = Infinity;
    for (let i = stepIndex; i < route.steps.length; i++) {
      const [lng, lat] = route.steps[i].location;
      const d = distanceMeters(location.lat, location.lng, lat, lng);
      if (d < bestStepDist) {
        bestStepDist = d;
        bestStep = i;
      }
    }
    if (bestStepDist < 30 && bestStep < route.steps.length - 1) {
      if (bestStep + 1 !== stepIndex) setStepIndex(bestStep + 1);
    }

    // update traveled geometry index (monotonic)
    const closestGeomIdx = findClosestIndex(route.geometry, location.lat, location.lng);
    setTraveledIndex((prev) => Math.max(prev, closestGeomIdx));

    // speed alert
    const speedKmh = Math.max(0, ((location.speed ?? 0) as number) * 3.6);
    if (
      settings.speedAlertsEnabled &&
      speedKmh > settings.speedLimitKmh &&
      Date.now() - lastSpeedWarnRef.current > 15000
    ) {
      lastSpeedWarnRef.current = Date.now();
      if (voiceOn) Speech.speak(`Slow down. Speed limit ${settings.speedLimitKmh}.`);
    }

    // arrival check
    if (destination) {
      const dEnd = distanceMeters(
        location.lat,
        location.lng,
        destination.lat,
        destination.lng
      );
      if (dEnd < 40 && !arrivedRef.current) {
        arrivedRef.current = true;
        if (voiceOn) Speech.speak("You have arrived at your destination.");
        if (tripStartKm && deviceId) {
          const km =
            distanceMeters(tripStartKm.lat, tripStartKm.lng, location.lat, location.lng) /
            1000;
          api.logTrip(deviceId, km).then(() => refreshUser()).catch(() => { });
        }
        setDestination(null); // clear trip resume marker
        setTimeout(() => {
          Alert.alert("Arrived!", `You've reached ${destination.name}`, [
            { text: "OK", onPress: () => router.replace("/") },
          ]);
        }, 600);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location?.lat, location?.lng, route]);

  // Speak instructions when step changes
  useEffect(() => {
    if (!route || !voiceOn) return;
    const step = route.steps[stepIndex];
    if (!step) return;
    if (lastSpokenStepRef.current !== stepIndex) {
      lastSpokenStepRef.current = stepIndex;
      Speech.speak(step.instruction);
    }
  }, [stepIndex, route, voiceOn]);

  const toggleVoice = () => {
    if (voiceOn) Speech.stop();
    setVoiceOn(!voiceOn);
  };

  const recenterOnUser = () => {
    if (location) {
      mapRef.current?.flyTo(location.lat, location.lng, 17);
      setFollow(true);
    }
  };

  const endTrip = () => {
    Speech.stop();
    setDestination(null);
    router.replace("/");
  };

  const currentStep = route?.steps[stepIndex];
  const nextStep = route?.steps[stepIndex + 1];

  const distanceToNext = useMemo(() => {
    if (!currentStep || !location) return 0;
    const [lng, lat] = currentStep.location;
    return distanceMeters(location.lat, location.lng, lat, lng);
  }, [currentStep, location]);

  const etaMin = route ? Math.round(route.duration_s / 60) : 0;
  const etaClock = useMemo(() => {
    if (!route) return "--:--";
    const arr = new Date(Date.now() + route.duration_s * 1000);
    return `${arr.getHours().toString().padStart(2, "0")}:${arr
      .getMinutes()
      .toString()
      .padStart(2, "0")}`;
  }, [route]);

  const speedKmh = Math.max(0, Math.round(((location?.speed ?? 0) as number) * 3.6));
  const speeding =
    settings.speedAlertsEnabled && speedKmh > settings.speedLimitKmh;

  return (
    <View style={s.root} testID="navigation-screen">
      <MapViewLeaflet
        ref={mapRef}
        center={location || { lat: 40.7128, lng: -74.006 }}
        zoom={17}
        markers={
          destination
            ? [{
              id: "dest",
              lat: destination.lat,
              lng: destination.lng,
              color: "#06D6A0",
              emoji: "*",
              label: destination.name,
            }]
            : []
        }
        routeGeoJSON={route?.geometry}
        traveledIndex={traveledIndex}
        userLocation={location}
        navigating={true}
        follow={follow}
        dark={isDark}
      />

      {/* Top instruction card */}
      <SafeAreaView edges={["top"]} style={s.topArea} pointerEvents="box-none">
        {currentStep ? (
          <View style={s.instructionCard} testID="instruction-card">
            <View style={s.arrowBox}>
              <FontAwesome6
                name={maneuverIcon(currentStep.type, currentStep.modifier) as any}
                size={38}
                color="#FFFFFF"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.nextDistance}>
                {fmtDistance(distanceToNext || currentStep.distance_m)}
              </Text>
              <Text style={s.nextText} numberOfLines={2}>
                {currentStep.instruction}
              </Text>
              {nextStep && (
                <Text style={s.thenText} numberOfLines={1}>
                  Then {nextStep.instruction.toLowerCase()}
                </Text>
              )}
            </View>
          </View>
        ) : (
          <View style={s.instructionCard}>
            <ActivityIndicator color="#FFFFFF" size="large" />
            <Text style={s.loadingTxt}>Calculating route…</Text>
          </View>
        )}
      </SafeAreaView>

      {/* Speed + voice + recenter */}
      <View
        style={[
          s.speedPill,
          speeding && s.speedPillAlert,
          { bottom: insets.bottom + 180 },
        ]}
        pointerEvents="none"
        testID="speed-display"
      >
        <Text style={[s.speedPillVal, speeding && { color: "#FFFFFF" }]}>
          {speedKmh}
        </Text>
        <Text style={[s.speedPillUnit, speeding && { color: "rgba(255,255,255,0.9)" }]}>
          km/h
        </Text>
        {speeding && <View style={s.speedLimitBadge}><Text style={s.speedLimitTxt}>{settings.speedLimitKmh}</Text></View>}
      </View>

      <TouchableOpacity
        style={[s.recenterBtn, { bottom: insets.bottom + 244 }]}
        onPress={recenterOnUser}
        testID="nav-recenter-button"
      >
        <FontAwesome6
          name={follow ? "location-crosshairs" : "location-arrow"}
          size={20}
          color={follow ? theme.primary : theme.textMain}
        />
      </TouchableOpacity>
      <TouchableOpacity
        style={[s.voiceToggle, { bottom: insets.bottom + 180 }]}
        onPress={toggleVoice}
        testID="voice-toggle"
      >
        <FontAwesome6
          name={voiceOn ? "volume-high" : "volume-xmark"}
          size={22}
          color={theme.textMain}
        />
      </TouchableOpacity>

      {/* Bottom card */}
      <View style={[s.bottomCard, { paddingBottom: insets.bottom + 16 }]} testID="eta-card">
        <View style={{ flex: 1 }}>
          <Text style={s.etaBig}>{etaClock}</Text>
          <View style={s.etaRow}>
            <Text style={s.etaSub}>
              {etaMin} min{" "}
              <Text style={{ color: theme.textMuted, fontWeight: "600" }}>
                · {route ? fmtDistance(route.distance_m) : "--"}
              </Text>
            </Text>
          </View>
          {destination && (
            <Text style={s.destTxt} numberOfLines={1}>
              To {destination.name}
            </Text>
          )}
        </View>
        <TouchableOpacity style={s.endBtn} onPress={endTrip} testID="end-navigation">
          <FontAwesome6 name="xmark" size={16} color="#FFFFFF" />
          <Text style={s.endBtnTxt}>End</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = (c: any, dark: boolean) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.background },
    topArea: { position: "absolute", top: 0, left: 0, right: 0, padding: 12 },
    instructionCard: {
      backgroundColor: c.success,
      borderRadius: 24,
      padding: 16,
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.25,
      shadowRadius: 16,
      elevation: 10,
    },
    arrowBox: {
      width: 72, height: 72, borderRadius: 20,
      backgroundColor: "rgba(255,255,255,0.18)",
      alignItems: "center", justifyContent: "center",
    },
    nextDistance: { color: "#FFFFFF", fontSize: 26, fontWeight: "900" },
    nextText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800", marginTop: 2 },
    thenText: {
      color: "rgba(255,255,255,0.8)", fontSize: 12, fontWeight: "600", marginTop: 4,
    },
    loadingTxt: { color: "#FFFFFF", fontWeight: "800", fontSize: 16 },

    speedPill: {
      position: "absolute", left: 16,
      width: 72, height: 72, borderRadius: 36,
      backgroundColor: c.surface,
      alignItems: "center", justifyContent: "center",
      shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 }, elevation: 6,
      borderWidth: 2, borderColor: c.border,
    },
    speedPillAlert: {
      backgroundColor: c.danger,
      borderColor: "#FFFFFF",
    },
    speedPillVal: { fontSize: 24, fontWeight: "900", color: c.textMain },
    speedPillUnit: { fontSize: 10, fontWeight: "700", color: c.textMuted, marginTop: -2 },
    speedLimitBadge: {
      position: "absolute", top: -8, right: -8,
      width: 28, height: 28, borderRadius: 14,
      backgroundColor: "#FFFFFF", borderWidth: 3, borderColor: c.danger,
      alignItems: "center", justifyContent: "center",
    },
    speedLimitTxt: { fontSize: 11, fontWeight: "900", color: c.danger },

    voiceToggle: {
      position: "absolute", right: 16,
      width: 48, height: 48, borderRadius: 24,
      backgroundColor: c.surface,
      alignItems: "center", justifyContent: "center",
      shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 }, elevation: 6,
      borderWidth: 1, borderColor: c.border,
    },
    recenterBtn: {
      position: "absolute", right: 16,
      width: 48, height: 48, borderRadius: 24,
      backgroundColor: c.surface,
      alignItems: "center", justifyContent: "center",
      shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 }, elevation: 6,
      borderWidth: 1, borderColor: c.border,
    },

    bottomCard: {
      position: "absolute", bottom: 0, left: 0, right: 0,
      backgroundColor: c.surface,
      borderTopLeftRadius: 28, borderTopRightRadius: 28,
      paddingHorizontal: 20, paddingTop: 16,
      flexDirection: "row", alignItems: "center", gap: 12,
      shadowColor: "#000", shadowOffset: { width: 0, height: -8 },
      shadowOpacity: dark ? 0.5 : 0.15, shadowRadius: 16, elevation: 16,
    },
    etaBig: { fontSize: 32, fontWeight: "900", color: c.textMain, letterSpacing: -1 },
    etaRow: { marginTop: -2 },
    etaSub: { fontSize: 14, fontWeight: "800", color: c.textMain },
    destTxt: { fontSize: 12, color: c.textMuted, fontWeight: "700", marginTop: 4 },

    endBtn: {
      flexDirection: "row", alignItems: "center", gap: 6,
      paddingHorizontal: 20, height: 48, borderRadius: 999,
      backgroundColor: c.danger,
    },
    endBtnTxt: { color: "#FFFFFF", fontWeight: "900", fontSize: 15 },
  });
