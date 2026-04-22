import React, { useCallback, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Alert,
  Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FontAwesome6 } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useApp } from "../src/store";
import { api, PlaceT } from "../src/api";

export default function Places() {
  const router = useRouter();
  const { theme, isDark, places, refreshPlaces, setDestination } = useApp();
  const s = styles(theme, isDark);

  useEffect(() => {
    refreshPlaces();
  }, [refreshPlaces]);

  const navTo = useCallback(
    (p: PlaceT) => {
      setDestination({ lat: p.lat, lng: p.lng, name: p.name });
      router.push("/navigation");
    },
    [router, setDestination]
  );

  const remove = (p: PlaceT) => {
    Alert.alert("Remove place?", p.name, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            await api.deletePlace(p.id);
            await refreshPlaces();
          } catch { }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={s.root} edges={["top", "bottom"]}>
      <View style={s.header}>
        <TouchableOpacity
          style={s.backBtn}
          onPress={() => router.back()}
          testID="places-back-button"
        >
          <FontAwesome6 name="arrow-left" size={18} color={theme.textMain} />
        </TouchableOpacity>
        <Text style={s.title}>Saved Places</Text>
        <TouchableOpacity
          style={s.addBtn}
          onPress={() => router.push("/search")}
          testID="places-add-button"
        >
          <FontAwesome6 name="plus" size={18} color={theme.primaryContent} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={places}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        ListEmptyComponent={
          <View style={s.emptyBox}>
            <Image
              source={{ uri: "https://images.unsplash.com/photo-1576692193615-291fbd273a14?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1OTV8MHwxfHNlYXJjaHwzfHxyb2FkJTIwdHJpcCUyMGRyaXZpbmclMjBjYXJ0b29uJTIwaWxsdXN0cmF0aW9ufGVufDB8fHx8MTc3Njg4MTAyOHww&ixlib=rb-4.1.0&q=85" }}
              style={s.emptyImg}
              resizeMode="cover"
            />
            <Text style={s.emptyTitle}>No saved places yet</Text>
            <Text style={s.emptySub}>
              Add Home, Work, or any favorite spot for one-tap navigation.
            </Text>
            <TouchableOpacity
              style={s.emptyBtn}
              onPress={() => router.push("/search")}
              testID="empty-add-btn"
            >
              <FontAwesome6 name="plus" size={14} color={theme.primaryContent} />
              <Text style={s.emptyBtnTxt}>Add place</Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={s.card}
            onPress={() => navTo(item)}
            onLongPress={() => remove(item)}
            testID={`place-${item.id}`}
          >
            <View style={[s.iconBox, { backgroundColor: item.color }]}>
              <FontAwesome6
                name={
                  item.label === "home"
                    ? "house"
                    : item.label === "work"
                      ? "briefcase"
                      : ("star" as any)
                }
                size={20}
                color="#FFF"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.cardTitle} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={s.cardAddr} numberOfLines={1}>
                {item.address}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => remove(item)}
              style={s.removeBtn}
              testID={`remove-place-${item.id}`}
            >
              <FontAwesome6 name="trash" size={14} color={theme.textMuted} />
            </TouchableOpacity>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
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
    addBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: c.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    title: { fontSize: 20, fontWeight: "800", color: c.textMain },

    card: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      padding: 14,
      backgroundColor: c.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: c.border,
    },
    iconBox: {
      width: 48,
      height: 48,
      borderRadius: 16,
      alignItems: "center",
      justifyContent: "center",
    },
    cardTitle: { fontSize: 15, fontWeight: "800", color: c.textMain },
    cardAddr: { fontSize: 12, color: c.textMuted, marginTop: 2, fontWeight: "600" },
    removeBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: c.background,
      alignItems: "center",
      justifyContent: "center",
    },

    emptyBox: {
      alignItems: "center",
      paddingTop: 40,
      gap: 10,
      paddingHorizontal: 32,
    },
    emptyImg: {
      width: "100%",
      height: 180,
      borderRadius: 20,
      marginBottom: 10,
    },
    emptyTitle: { fontSize: 20, fontWeight: "800", color: c.textMain },
    emptySub: {
      fontSize: 13,
      color: c.textMuted,
      textAlign: "center",
      fontWeight: "600",
      lineHeight: 20,
    },
    emptyBtn: {
      marginTop: 12,
      flexDirection: "row",
      gap: 8,
      alignItems: "center",
      backgroundColor: c.primary,
      paddingHorizontal: 20,
      height: 44,
      borderRadius: 999,
    },
    emptyBtnTxt: { color: c.primaryContent, fontWeight: "800", fontSize: 14 },
  });
