import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FontAwesome6 } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { api, SearchResult } from "../src/api";
import { useApp } from "../src/store";

export default function Search() {
  const router = useRouter();
  const { theme, isDark, setDestination, places, deviceId, refreshPlaces } = useApp();
  const s = styles(theme, isDark);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 250);
  }, []);

  useEffect(() => {
    if (q.trim().length < 3) {
      setResults([]);
      return;
    }
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r = await api.search(q.trim());
        setResults(r.results);
      } catch (e) {
        console.warn(e);
      } finally {
        setLoading(false);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [q]);

  const pick = (r: SearchResult) => {
    setDestination({ lat: r.lat, lng: r.lng, name: r.name });
    router.replace("/navigation");
  };

  const saveAs = async (r: SearchResult, label: "home" | "work" | "favorite") => {
    if (!deviceId) return;
    try {
      // remove existing home/work if present
      if (label !== "favorite") {
        const existing = places.find((p) => p.label === label);
        if (existing) await api.deletePlace(existing.id);
      }
      await api.createPlace({
        device_id: deviceId,
        label,
        name: r.name,
        address: r.address,
        lat: r.lat,
        lng: r.lng,
        icon: label === "home" ? "house" : label === "work" ? "briefcase" : "star",
        color: label === "home" ? "#06D6A0" : label === "work" ? "#4361EE" : "#FFD166",
      });
      await refreshPlaces();
      Alert.alert("Saved", `Added as ${label}`);
    } catch {
      Alert.alert("Error", "Could not save");
    }
  };

  return (
    <SafeAreaView style={s.root} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <View style={s.header}>
          <TouchableOpacity
            style={s.backBtn}
            onPress={() => router.back()}
            testID="search-back-button"
          >
            <FontAwesome6 name="arrow-left" size={18} color={theme.textMain} />
          </TouchableOpacity>
          <View style={s.inputWrap}>
            <FontAwesome6 name="magnifying-glass" size={16} color={theme.textMuted} />
            <TextInput
              ref={inputRef}
              style={s.input}
              placeholder="Search address, place..."
              placeholderTextColor={theme.textMuted}
              value={q}
              onChangeText={setQ}
              autoCapitalize="none"
              returnKeyType="search"
              testID="search-input"
            />
            {q.length > 0 && (
              <TouchableOpacity onPress={() => setQ("")} testID="search-clear">
                <FontAwesome6 name="xmark" size={16} color={theme.textMuted} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {loading && <ActivityIndicator color={theme.primary} style={{ marginTop: 20 }} />}

        <FlatList
          data={results}
          keyExtractor={(_, i) => String(i)}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            !loading && q.length > 0 ? (
              <Text style={s.empty}>No results found</Text>
            ) : !loading ? (
              <View style={s.hintBox}>
                <FontAwesome6 name="location-dot" size={28} color={theme.primary} />
                <Text style={s.hintTitle}>Where to?</Text>
                <Text style={s.hintSub}>
                  Type an address or place name. Long results work too — we use OpenStreetMap.
                </Text>
              </View>
            ) : null
          }
          renderItem={({ item }) => (
            <View style={s.resultCard}>
              <TouchableOpacity
                style={s.resultMain}
                onPress={() => pick(item)}
                testID={`search-result-${item.lat}`}
              >
                <View style={s.resIcon}>
                  <FontAwesome6 name="location-dot" size={18} color={theme.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.resTitle} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={s.resSub} numberOfLines={2}>
                    {item.address}
                  </Text>
                </View>
                <FontAwesome6 name="arrow-right" size={16} color={theme.textMuted} />
              </TouchableOpacity>
              <View style={s.saveRow}>
                <TouchableOpacity
                  style={[s.saveBtn, { backgroundColor: "#06D6A0" }]}
                  onPress={() => saveAs(item, "home")}
                  testID="save-home"
                >
                  <FontAwesome6 name="house" size={12} color="#FFF" />
                  <Text style={s.saveBtnTxt}>Home</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.saveBtn, { backgroundColor: "#4361EE" }]}
                  onPress={() => saveAs(item, "work")}
                  testID="save-work"
                >
                  <FontAwesome6 name="briefcase" size={12} color="#FFF" />
                  <Text style={s.saveBtnTxt}>Work</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.saveBtn, { backgroundColor: "#FFD166" }]}
                  onPress={() => saveAs(item, "favorite")}
                  testID="save-favorite"
                >
                  <FontAwesome6 name="star" size={12} color="#1E293B" />
                  <Text style={[s.saveBtnTxt, { color: "#1E293B" }]}>Fav</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = (c: any, dark: boolean) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.background },
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 10,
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
    inputWrap: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: c.background,
      borderRadius: 999,
      height: 44,
      paddingHorizontal: 16,
    },
    input: { flex: 1, color: c.textMain, fontSize: 15, fontWeight: "600" },
    empty: { textAlign: "center", color: c.textMuted, marginTop: 24, fontWeight: "600" },
    hintBox: {
      marginTop: 40,
      alignItems: "center",
      paddingHorizontal: 32,
      gap: 8,
    },
    hintTitle: { fontSize: 22, fontWeight: "800", color: c.textMain, marginTop: 8 },
    hintSub: { textAlign: "center", color: c.textMuted, lineHeight: 20 },

    resultCard: {
      backgroundColor: c.surface,
      borderRadius: 20,
      padding: 12,
      gap: 10,
      borderWidth: 1,
      borderColor: c.border,
    },
    resultMain: { flexDirection: "row", alignItems: "center", gap: 12 },
    resIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: dark ? "#334155" : "#FEF2F2",
      alignItems: "center",
      justifyContent: "center",
    },
    resTitle: { fontSize: 16, fontWeight: "800", color: c.textMain },
    resSub: { fontSize: 12, color: c.textMuted, marginTop: 2, fontWeight: "500" },
    saveRow: { flexDirection: "row", gap: 8 },
    saveBtn: {
      flexDirection: "row",
      gap: 6,
      alignItems: "center",
      paddingHorizontal: 12,
      height: 32,
      borderRadius: 999,
    },
    saveBtnTxt: { color: "#FFF", fontWeight: "800", fontSize: 12 },
  });
