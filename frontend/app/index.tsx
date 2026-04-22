import React, { useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Pressable,
  Alert,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { FontAwesome6 } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import MapViewLeaflet, { MapHandle } from "../src/MapView";
import { useApp } from "../src/store";
import { INCIDENT_TYPES } from "../src/theme";

const ICON_BY_TYPE: Record<string, string> = {
  traffic: "!",
  police: "P",
  crash: "X",
  hazard: "!",
  closure: "X",
  map_issue: "?",
};

export default function Home() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    theme,
    isDark,
    location,
    incidents,
    places,
    user,
    destination,
    setDestination,
    pendingResume,
    clearPendingResume,
    offlineTileCount,
    setOfflineTileCount,
  } = useApp();
  const mapRef = useRef<MapHandle>(null);
  const [downloadProgress, setDownloadProgress] = useState<{ done: number; total: number } | null>(null);

  const markers = useMemo(
    () => [
      ...incidents.map((i) => {
        const t = INCIDENT_TYPES.find((x) => x.key === i.type);
        return {
          id: i.id,
          lat: i.lat,
          lng: i.lng,
          color: t?.color || "#FF6B6B",
          emoji: ICON_BY_TYPE[i.type] || "!",
          label: t?.label,
        };
      }),
      ...places.map((p) => ({
        id: `place-${p.id}`,
        lat: p.lat,
        lng: p.lng,
        color: p.color,
        emoji: p.label === "home" ? "H" : p.label === "work" ? "W" : "*",
        label: p.name,
      })),
      ...(destination
        ? [{
          id: "dest",
          lat: destination.lat,
          lng: destination.lng,
          color: "#06D6A0",
          emoji: "*",
          label: destination.name,
        }]
        : []),
    ],
    [incidents, places, destination]
  );

  const speedKmh = Math.max(0, Math.round(((location?.speed ?? 0) as number) * 3.6));

  const s = styles(theme, isDark);

  const recenterMe = () => {
    if (location) mapRef.current?.flyTo(location.lat, location.lng, 15);
  };

  const homePlace = places.find((p) => p.label === "home");
  const workPlace = places.find((p) => p.label === "work");

  const startNavigation = (lat: number, lng: number, name: string) => {
    setDestination({ lat, lng, name });
    router.push("/navigation");
  };

  const resumeTrip = () => {
    if (!pendingResume) return;
    setDestination(pendingResume);
    router.push("/navigation");
  };

  const downloadOfflineArea = () => {
    Alert.alert(
      "Download offline map?",
      "Downloads the current map area for offline navigation. Usually ~5-20MB.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Download",
          onPress: () => {
            setDownloadProgress({ done: 0, total: 1 });
            mapRef.current?.downloadArea();
          },
        },
      ]
    );
  };

  return (
    <View style={s.root} testID="home-screen">
      <MapViewLeaflet
        ref={mapRef}
        center={location || { lat: 40.7128, lng: -74.006 }}
        zoom={14}
        markers={markers}
        userLocation={location}
        dark={isDark}
        onOfflineProgress={(done, total) => setDownloadProgress({ done, total })}
        onOfflineDone={(count) => {
          setDownloadProgress(null);
          setOfflineTileCount(count);
          Alert.alert("Offline map ready", count > 0 ? `${count} tiles cached for offline use.` : "Offline cache cleared.");
        }}
      />

      {/* Top search bar */}
      <SafeAreaView edges={["top"]} style={s.topWrap} pointerEvents="box-none">
        <TouchableOpacity
          style={s.searchBar}
          activeOpacity={0.8}
          onPress={() => router.push("/search")}
          testID="open-search-button"
        >
          <FontAwesome6 name="magnifying-glass" size={18} color={theme.textMuted} />
          <Text style={s.searchTxt} numberOfLines={1}>
            Where to?
          </Text>
          <View style={s.voiceBtn}>
            <FontAwesome6 name="microphone" size={16} color={theme.primaryContent} />
          </View>
        </TouchableOpacity>

        <View style={s.topActionsRow} pointerEvents="box-none">
          <TouchableOpacity
            style={s.profileChip}
            onPress={() => router.push("/profile")}
            testID="open-profile-button"
          >
            <FontAwesome6 name="user-astronaut" size={14} color={theme.primaryContent} />
            <Text style={s.profileChipTxt}>{user?.points ?? 0} pts</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={s.placesChip}
            onPress={() => router.push("/places")}
            testID="open-places-button"
          >
            <FontAwesome6 name="bookmark" size={14} color={theme.textMain} />
            <Text style={s.placesChipTxt}>Saved</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* Speedometer (bottom-left) */}
      <View
        style={[s.speedometer, { bottom: insets.bottom + 220 }]}
        pointerEvents="none"
        testID="speedometer"
      >
        <Text style={s.speedValue}>{speedKmh}</Text>
        <Text style={s.speedUnit}>km/h</Text>
      </View>

      {/* Recenter button */}
      <TouchableOpacity
        style={[s.recenter, { bottom: insets.bottom + 220 }]}
        onPress={recenterMe}
        testID="recenter-button"
      >
        <FontAwesome6 name="location-crosshairs" size={22} color={theme.textMain} />
      </TouchableOpacity>

      {/* Offline download button */}
      <TouchableOpacity
        style={[s.offlineBtn, { bottom: insets.bottom + 284 }]}
        onPress={downloadOfflineArea}
        testID="download-offline-button"
      >
        <FontAwesome6
          name={offlineTileCount > 0 ? "cloud-arrow-down" : "cloud-arrow-down"}
          size={20}
          color={offlineTileCount > 0 ? theme.success : theme.textMain}
        />
        {offlineTileCount > 0 && (
          <View style={s.offlineBadge} testID="offline-badge">
            <FontAwesome6 name="check" size={8} color="#FFFFFF" />
          </View>
        )}
      </TouchableOpacity>

      {/* Resume trip banner */}
      {pendingResume && !destination && (
        <View
          style={[s.resumeBanner, { top: insets.top + 132 }]}
          testID="resume-banner"
        >
          <View style={s.resumeIcon}>
            <FontAwesome6 name="route" size={18} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.resumeTitle}>Resume your trip?</Text>
            <Text style={s.resumeSub} numberOfLines={1}>
              To {pendingResume.name}
            </Text>
          </View>
          <TouchableOpacity
            style={s.resumeDismiss}
            onPress={clearPendingResume}
            testID="resume-dismiss"
          >
            <FontAwesome6 name="xmark" size={14} color={theme.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity
            style={s.resumeGo}
            onPress={resumeTrip}
            testID="resume-go"
          >
            <Text style={s.resumeGoTxt}>Resume</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Download progress */}
      {downloadProgress && downloadProgress.total > 1 && (
        <View style={[s.downloadProg, { top: insets.top + 132 }]} testID="download-progress">
          <FontAwesome6 name="cloud-arrow-down" size={14} color={theme.primaryContent} />
          <Text style={s.downloadProgTxt}>
            Downloading {downloadProgress.done}/{downloadProgress.total} tiles
          </Text>
        </View>
      )}

      {/* Report FAB (bottom-right) */}
      <TouchableOpacity
        style={[s.reportFab, { bottom: insets.bottom + 220 }]}
        onPress={() => router.push("/report")}
        activeOpacity={0.9}
        testID="open-report-button"
      >
        <FontAwesome6 name="triangle-exclamation" size={26} color={theme.primaryContent} />
      </TouchableOpacity>

      {/* Bottom sheet peek */}
      <View style={[s.sheet, { paddingBottom: insets.bottom + 12 }]} testID="bottom-sheet">
        <View style={s.sheetHandle} />
        <Text style={s.sheetTitle}>Quick go</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.chipsRow}
        >
          <Pressable
            style={[s.quickChip, { backgroundColor: "#06D6A0" }]}
            onPress={() => {
              if (homePlace) startNavigation(homePlace.lat, homePlace.lng, homePlace.name);
              else router.push("/search");
            }}
            testID="quick-home-chip"
          >
            <FontAwesome6 name="house" size={16} color="#FFF" />
            <Text style={s.quickChipTxt}>{homePlace ? "Home" : "Set Home"}</Text>
          </Pressable>
          <Pressable
            style={[s.quickChip, { backgroundColor: "#4361EE" }]}
            onPress={() => {
              if (workPlace) startNavigation(workPlace.lat, workPlace.lng, workPlace.name);
              else router.push("/search");
            }}
            testID="quick-work-chip"
          >
            <FontAwesome6 name="briefcase" size={16} color="#FFF" />
            <Text style={s.quickChipTxt}>{workPlace ? "Work" : "Set Work"}</Text>
          </Pressable>
          {places
            .filter((p) => p.label !== "home" && p.label !== "work")
            .slice(0, 6)
            .map((p) => (
              <Pressable
                key={p.id}
                style={[s.quickChip, { backgroundColor: p.color }]}
                onPress={() => startNavigation(p.lat, p.lng, p.name)}
                testID={`quick-place-${p.id}`}
              >
                <FontAwesome6 name="star" size={16} color="#FFF" />
                <Text style={s.quickChipTxt} numberOfLines={1}>
                  {p.name}
                </Text>
              </Pressable>
            ))}
        </ScrollView>

        <View style={s.statsRow}>
          <View style={s.statCell}>
            <Text style={s.statValue}>{incidents.length}</Text>
            <Text style={s.statLabel}>Nearby alerts</Text>
          </View>
          <View style={s.statDivider} />
          <View style={s.statCell}>
            <Text style={s.statValue}>{user?.km_driven.toFixed(1) ?? "0.0"}</Text>
            <Text style={s.statLabel}>Total km</Text>
          </View>
          <View style={s.statDivider} />
          <View style={s.statCell}>
            <Text style={s.statValue}>{user?.reports_count ?? 0}</Text>
            <Text style={s.statLabel}>Your reports</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = (c: any, dark: boolean) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.background },
    topWrap: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      paddingHorizontal: 16,
      gap: 10,
    },
    searchBar: {
      height: 56,
      backgroundColor: c.surface,
      borderRadius: 999,
      paddingHorizontal: 16,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      marginTop: 8,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: dark ? 0.4 : 0.12,
      shadowRadius: 20,
      elevation: 8,
      borderWidth: 1,
      borderColor: c.border,
    },
    searchTxt: { flex: 1, fontSize: 16, color: c.textMuted, fontWeight: "600" },
    voiceBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: c.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    topActionsRow: { flexDirection: "row", gap: 8, paddingHorizontal: 4 },
    profileChip: {
      flexDirection: "row",
      gap: 6,
      alignItems: "center",
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: c.primary,
    },
    profileChipTxt: { color: c.primaryContent, fontWeight: "800", fontSize: 13 },
    placesChip: {
      flexDirection: "row",
      gap: 6,
      alignItems: "center",
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
    },
    placesChipTxt: { color: c.textMain, fontWeight: "800", fontSize: 13 },

    speedometer: {
      position: "absolute",
      left: 16,
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: c.surface,
      alignItems: "center",
      justifyContent: "center",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: dark ? 0.45 : 0.15,
      shadowRadius: 16,
      elevation: 8,
      borderWidth: 2,
      borderColor: c.border,
    },
    speedValue: { fontSize: 22, fontWeight: "900", color: c.textMain },
    speedUnit: { fontSize: 10, fontWeight: "700", color: c.textMuted, marginTop: -2 },

    recenter: {
      position: "absolute",
      right: 16,
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: c.surface,
      alignItems: "center",
      justifyContent: "center",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: dark ? 0.4 : 0.15,
      shadowRadius: 12,
      elevation: 6,
      marginBottom: 76,
    },

    reportFab: {
      position: "absolute",
      right: 16,
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: c.primary,
      alignItems: "center",
      justifyContent: "center",
      shadowColor: c.primary,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.5,
      shadowRadius: 16,
      elevation: 10,
    },

    offlineBtn: {
      position: "absolute",
      right: 16,
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: c.surface,
      alignItems: "center",
      justifyContent: "center",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: dark ? 0.4 : 0.12,
      shadowRadius: 10,
      elevation: 5,
      borderWidth: 1,
      borderColor: c.border,
    },
    offlineBadge: {
      position: "absolute",
      top: -4,
      right: -4,
      width: 16,
      height: 16,
      borderRadius: 8,
      backgroundColor: c.success,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 2,
      borderColor: c.surface,
    },

    resumeBanner: {
      position: "absolute",
      left: 16,
      right: 16,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: c.surface,
      borderRadius: 20,
      padding: 10,
      borderWidth: 2,
      borderColor: c.primary,
      shadowColor: c.primary,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.3,
      shadowRadius: 14,
      elevation: 8,
    },
    resumeIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: c.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    resumeTitle: { fontSize: 14, fontWeight: "800", color: c.textMain },
    resumeSub: { fontSize: 12, color: c.textMuted, fontWeight: "600", marginTop: 2 },
    resumeDismiss: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: c.background,
      alignItems: "center",
      justifyContent: "center",
    },
    resumeGo: {
      paddingHorizontal: 14,
      height: 36,
      borderRadius: 999,
      backgroundColor: c.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    resumeGoTxt: { color: c.primaryContent, fontWeight: "800", fontSize: 12 },

    downloadProg: {
      position: "absolute",
      left: 16,
      right: 16,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: c.primary,
      borderRadius: 999,
      paddingHorizontal: 14,
      paddingVertical: 10,
      shadowColor: "#000",
      shadowOpacity: 0.2,
      shadowRadius: 10,
      elevation: 6,
    },
    downloadProgTxt: { color: c.primaryContent, fontWeight: "800", fontSize: 12 },

    sheet: {
      position: "absolute",
      bottom: 0,
      left: 0,
      right: 0,
      backgroundColor: c.surface,
      borderTopLeftRadius: 32,
      borderTopRightRadius: 32,
      paddingTop: 10,
      paddingHorizontal: 16,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: -8 },
      shadowOpacity: dark ? 0.5 : 0.12,
      shadowRadius: 20,
      elevation: 16,
    },
    sheetHandle: {
      alignSelf: "center",
      width: 44,
      height: 5,
      borderRadius: 3,
      backgroundColor: c.textMuted,
      opacity: 0.35,
      marginBottom: 10,
    },
    sheetTitle: {
      fontSize: 13,
      fontWeight: "800",
      color: c.textMuted,
      textTransform: "uppercase",
      letterSpacing: 1,
      marginBottom: 8,
    },
    chipsRow: { gap: 10, paddingBottom: 12, paddingRight: 10 },
    quickChip: {
      flexDirection: "row",
      gap: 8,
      alignItems: "center",
      paddingHorizontal: 16,
      height: 44,
      borderRadius: 999,
      maxWidth: 180,
    },
    quickChipTxt: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },

    statsRow: {
      flexDirection: "row",
      alignItems: "center",
      borderTopWidth: 1,
      borderTopColor: c.border,
      paddingTop: 12,
      paddingBottom: 4,
    },
    statCell: { flex: 1, alignItems: "center" },
    statDivider: { width: 1, height: 32, backgroundColor: c.border },
    statValue: { fontSize: 20, fontWeight: "800", color: c.textMain },
    statLabel: {
      fontSize: 11,
      fontWeight: "700",
      color: c.textMuted,
      marginTop: 2,
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },
  });
