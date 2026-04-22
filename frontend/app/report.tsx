import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FontAwesome6 } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useApp } from "../src/store";
import { INCIDENT_TYPES } from "../src/theme";
import { api } from "../src/api";

export default function Report() {
  const router = useRouter();
  const { theme, isDark, location, deviceId, refreshIncidents, refreshUser } = useApp();
  const s = styles(theme, isDark);
  const [submitting, setSubmitting] = useState<string | null>(null);

  const submit = async (type: string) => {
    if (!deviceId || !location) {
      Alert.alert("Location needed", "Waiting for GPS signal...");
      return;
    }
    setSubmitting(type);
    try {
      await api.createIncident({
        device_id: deviceId,
        type,
        lat: location.lat,
        lng: location.lng,
      });
      await refreshIncidents();
      await refreshUser();
      router.back();
    } catch {
      Alert.alert("Error", "Could not report. Try again.");
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <SafeAreaView style={s.root} edges={["top", "bottom"]}>
      <View style={s.header}>
        <TouchableOpacity
          style={s.backBtn}
          onPress={() => router.back()}
          testID="report-close-button"
        >
          <FontAwesome6 name="xmark" size={20} color={theme.textMain} />
        </TouchableOpacity>
        <Text style={s.title}>Report</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={s.bonusCard}>
        <FontAwesome6 name="gift" size={20} color={theme.primaryContent} />
        <Text style={s.bonusTxt}>+10 points for every verified report!</Text>
      </View>

      <View style={s.grid}>
        {INCIDENT_TYPES.map((t) => (
          <Pressable
            key={t.key}
            style={[s.tile, { backgroundColor: t.color }]}
            onPress={() => submit(t.key)}
            disabled={!!submitting}
            testID={`report-tile-${t.key}`}
          >
            {submitting === t.key ? (
              <ActivityIndicator color="#FFF" size="large" />
            ) : (
              <>
                <FontAwesome6 name={t.icon as any} size={40} color="#FFFFFF" />
                <Text style={s.tileLabel}>{t.label}</Text>
              </>
            )}
          </Pressable>
        ))}
      </View>

      {location ? (
        <Text style={s.footTxt}>
          <FontAwesome6 name="location-dot" size={11} color={theme.textMuted} /> Reporting at{" "}
          {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
        </Text>
      ) : (
        <Text style={s.footTxt}>Waiting for GPS...</Text>
      )}
    </SafeAreaView>
  );
}

const styles = (c: any, dark: boolean) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.background, padding: 16 },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 16,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: c.surface,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: c.border,
    },
    title: { fontSize: 22, fontWeight: "800", color: c.textMain },
    bonusCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: c.primary,
      borderRadius: 20,
      paddingHorizontal: 16,
      paddingVertical: 14,
      marginBottom: 16,
    },
    bonusTxt: { color: c.primaryContent, fontWeight: "800", fontSize: 14 },
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: 12,
    },
    tile: {
      width: "48%",
      aspectRatio: 1,
      borderRadius: 24,
      alignItems: "center",
      justifyContent: "center",
      gap: 12,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: dark ? 0.4 : 0.15,
      shadowRadius: 12,
      elevation: 6,
    },
    tileLabel: {
      color: "#FFFFFF",
      fontWeight: "900",
      fontSize: 16,
      letterSpacing: 0.3,
    },
    footTxt: {
      textAlign: "center",
      color: c.textMuted,
      fontWeight: "600",
      fontSize: 12,
      marginTop: 20,
    },
  });
