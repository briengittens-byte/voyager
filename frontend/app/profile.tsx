import React, { useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Switch,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FontAwesome6 } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useApp } from "../src/store";

export default function Profile() {
  const router = useRouter();
  const {
    theme,
    isDark,
    user,
    refreshUser,
    places,
    incidents,
    settings,
    updateSettings,
    offlineTileCount,
    setOfflineTileCount,
  } = useApp();
  const s = styles(theme, isDark);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const myReports = user?.reports_count ?? 0;

  return (
    <SafeAreaView style={s.root} edges={["top", "bottom"]}>
      <View style={s.header}>
        <TouchableOpacity
          style={s.backBtn}
          onPress={() => router.back()}
          testID="profile-back-button"
        >
          <FontAwesome6 name="arrow-left" size={18} color={theme.textMain} />
        </TouchableOpacity>
        <Text style={s.title}>Profile</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
        <View style={s.heroCard}>
          <View style={s.avatar}>
            <FontAwesome6 name="user-astronaut" size={40} color="#FFFFFF" />
          </View>
          <Text style={s.nickname}>{user?.nickname ?? "Driver"}</Text>
          <View style={s.levelPill}>
            <FontAwesome6 name="trophy" size={12} color={theme.secondaryContent} />
            <Text style={s.levelTxt}>{user?.level ?? "Rookie Rider"}</Text>
          </View>
        </View>

        <View style={s.statsRow}>
          <View style={s.statCard}>
            <Text style={s.statVal}>{user?.points ?? 0}</Text>
            <Text style={s.statLabel}>Points</Text>
          </View>
          <View style={s.statCard}>
            <Text style={s.statVal}>{user?.km_driven.toFixed(1) ?? "0.0"}</Text>
            <Text style={s.statLabel}>Km driven</Text>
          </View>
          <View style={s.statCard}>
            <Text style={s.statVal}>{myReports}</Text>
            <Text style={s.statLabel}>Reports</Text>
          </View>
        </View>

        <View style={s.sectionCard}>
          <Text style={s.sectionTitle}>Driving assistant</Text>
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
              <FontAwesome6 name="gauge-high" size={16} color={theme.danger} />
              <Text style={s.rowTxt}>Speed-limit alerts</Text>
            </View>
            <Switch
              value={settings.speedAlertsEnabled}
              onValueChange={(v) => updateSettings({ speedAlertsEnabled: v })}
              trackColor={{ true: theme.primary, false: theme.border }}
              testID="toggle-speed-alerts"
            />
          </View>
          {settings.speedAlertsEnabled && (
            <View style={s.speedLimitRow}>
              <Text style={[s.rowTxt, { color: theme.textMuted, flex: 1, fontSize: 12 }]}>
                Alert when I exceed
              </Text>
              <View style={s.speedLimitBtns}>
                {[30, 50, 80, 100, 120].map((v) => (
                  <TouchableOpacity
                    key={v}
                    style={[
                      s.speedLimitChip,
                      settings.speedLimitKmh === v && { backgroundColor: theme.primary, borderColor: theme.primary },
                    ]}
                    onPress={() => updateSettings({ speedLimitKmh: v })}
                    testID={`speed-limit-${v}`}
                  >
                    <Text
                      style={[
                        s.speedLimitChipTxt,
                        settings.speedLimitKmh === v && { color: theme.primaryContent },
                      ]}
                    >
                      {v}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
              <FontAwesome6 name="volume-high" size={16} color={theme.success} />
              <Text style={s.rowTxt}>Voice guidance</Text>
            </View>
            <Switch
              value={settings.voiceEnabled}
              onValueChange={(v) => updateSettings({ voiceEnabled: v })}
              trackColor={{ true: theme.primary, false: theme.border }}
              testID="toggle-voice"
            />
          </View>
        </View>

        <View style={s.sectionCard}>
          <Text style={s.sectionTitle}>Offline maps</Text>
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <View style={{ flexDirection: "row", gap: 10, alignItems: "center", flex: 1 }}>
              <FontAwesome6
                name={offlineTileCount > 0 ? "cloud-arrow-down" : "cloud"}
                size={16}
                color={offlineTileCount > 0 ? theme.success : theme.textMuted}
              />
              <Text style={s.rowTxt}>
                {offlineTileCount > 0
                  ? `${offlineTileCount} tiles cached`
                  : "No offline tiles"}
              </Text>
            </View>
            {offlineTileCount > 0 && (
              <TouchableOpacity
                style={s.clearBtn}
                onPress={() =>
                  Alert.alert("Clear offline cache?", "All cached tiles will be removed.", [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Clear",
                      style: "destructive",
                      onPress: async () => {
                        await setOfflineTileCount(0);
                        Alert.alert("Cleared", "Offline cache removed on next map load.");
                      },
                    },
                  ])
                }
                testID="clear-offline-cache"
              >
                <Text style={s.clearBtnTxt}>Clear</Text>
              </TouchableOpacity>
            )}
          </View>
          <Text style={[s.rowTxt, { color: theme.textMuted, fontSize: 12 }]}>
            Tap the cloud icon on the home map to download the current area.
          </Text>
        </View>


        <View style={s.sectionCard}>
          <Text style={s.sectionTitle}>How you earn points</Text>
          <View style={s.row}>
            <FontAwesome6 name="road" size={16} color={theme.success} />
            <Text style={s.rowTxt}>+2 points per kilometer driven</Text>
          </View>
          <View style={s.row}>
            <FontAwesome6 name="triangle-exclamation" size={16} color={theme.primary} />
            <Text style={s.rowTxt}>+10 points per incident reported</Text>
          </View>
          <View style={s.row}>
            <FontAwesome6 name="thumbs-up" size={16} color={theme.warning} />
            <Text style={s.rowTxt}>+2 points when you verify a report</Text>
          </View>
        </View>

        <View style={s.sectionCard}>
          <Text style={s.sectionTitle}>Your stats</Text>
          <Row label="Saved places" value={places.length.toString()} />
          <Row label="Nearby alerts" value={incidents.length.toString()} />
          <Row
            label="Member since"
            value={
              user?.created_at
                ? new Date(user.created_at).toLocaleDateString()
                : "--"
            }
          />
        </View>

        <TouchableOpacity
          style={s.actionBtn}
          onPress={() => router.push("/places")}
          testID="profile-open-places"
        >
          <FontAwesome6 name="bookmark" size={16} color={theme.textMain} />
          <Text style={s.actionTxt}>Manage saved places</Text>
          <FontAwesome6 name="chevron-right" size={14} color={theme.textMuted} />
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const { theme, isDark } = useApp();
  const s = styles(theme, isDark);
  return (
    <View style={[s.row, { justifyContent: "space-between" }]}>
      <Text style={[s.rowTxt, { color: theme.textMuted }]}>{label}</Text>
      <Text style={[s.rowTxt, { fontWeight: "800" }]}>{value}</Text>
    </View>
  );
}

const styles = (c: any, dark: boolean) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.background },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: c.border,
      backgroundColor: c.surface,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
    },
    title: { fontSize: 20, fontWeight: "800", color: c.textMain },

    heroCard: {
      backgroundColor: c.surface,
      borderRadius: 32,
      padding: 24,
      alignItems: "center",
      borderWidth: 1,
      borderColor: c.border,
      gap: 10,
    },
    avatar: {
      width: 96,
      height: 96,
      borderRadius: 48,
      backgroundColor: c.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    nickname: { fontSize: 22, fontWeight: "900", color: c.textMain, marginTop: 6 },
    levelPill: {
      flexDirection: "row",
      gap: 6,
      alignItems: "center",
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: c.secondary,
    },
    levelTxt: {
      color: c.secondaryContent,
      fontWeight: "900",
      fontSize: 12,
      letterSpacing: 0.5,
      textTransform: "uppercase",
    },

    statsRow: { flexDirection: "row", gap: 10 },
    statCard: {
      flex: 1,
      backgroundColor: c.surface,
      borderRadius: 20,
      padding: 16,
      alignItems: "center",
      borderWidth: 1,
      borderColor: c.border,
    },
    statVal: { fontSize: 24, fontWeight: "900", color: c.textMain },
    statLabel: {
      fontSize: 11,
      color: c.textMuted,
      marginTop: 4,
      fontWeight: "800",
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },

    sectionCard: {
      backgroundColor: c.surface,
      borderRadius: 24,
      padding: 16,
      gap: 10,
      borderWidth: 1,
      borderColor: c.border,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: "900",
      color: c.textMuted,
      textTransform: "uppercase",
      letterSpacing: 1,
      marginBottom: 4,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingVertical: 4,
    },
    rowTxt: { color: c.textMain, fontWeight: "700", fontSize: 14 },

    actionBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      padding: 16,
      backgroundColor: c.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: c.border,
    },
    actionTxt: { flex: 1, color: c.textMain, fontWeight: "800", fontSize: 14 },

    speedLimitRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginTop: 4,
      marginBottom: 4,
    },
    speedLimitBtns: { flexDirection: "row", gap: 6 },
    speedLimitChip: {
      paddingHorizontal: 10,
      height: 30,
      minWidth: 36,
      borderRadius: 999,
      backgroundColor: c.background,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: c.border,
    },
    speedLimitChipTxt: { fontWeight: "800", fontSize: 12, color: c.textMain },
    clearBtn: {
      paddingHorizontal: 14,
      height: 32,
      borderRadius: 999,
      backgroundColor: c.danger,
      alignItems: "center",
      justifyContent: "center",
    },
    clearBtnTxt: { color: "#FFFFFF", fontWeight: "800", fontSize: 12 },
  });
