import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { getMapScript, MapHandle, MapProps } from "./MapShared";

export type { MapHandle, MapProps, MapMarker } from "./MapShared";

const MapViewLeaflet = forwardRef<MapHandle, MapProps>(function MapViewLeafletWeb(
  {
    center = { lat: 40.7128, lng: -74.006 },
    zoom = 13,
    markers = [],
    routeGeoJSON,
    traveledIndex = 0,
    userLocation,
    navigating = false,
    follow = false,
    dark = false,
    onMapClick,
    onMarkerClick,
    onReady,
    onOfflineProgress,
    onOfflineDone,
  },
  ref
) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const readyRef = useRef(false);

  const html = useMemo(() => buildHTMLWeb(dark), [dark]);

  const send = (msg: any) => {
    if (!iframeRef.current || !readyRef.current) return;
    iframeRef.current.contentWindow?.postMessage(msg, "*");
  };

  useEffect(() => {
    const handler = (e: MessageEvent) => {
      const data = e.data;
      if (!data || typeof data !== "object") return;
      if (data.type === "ready") {
        readyRef.current = true;
        send({ type: "setCenter", lat: center.lat, lng: center.lng, zoom });
        send({ type: "setMarkers", markers });
        if (routeGeoJSON) send({ type: "setRoute", route: routeGeoJSON, traveledIndex });
        if (userLocation) send({ type: "setUser", user: userLocation, navigating, follow });
        onReady?.();
      } else if (data.type === "click") {
        onMapClick?.(data.lat, data.lng);
      } else if (data.type === "marker") {
        onMarkerClick?.(data.id);
      } else if (data.type === "offlineProgress") {
        onOfflineProgress?.(data.done, data.total);
      } else if (data.type === "offlineDone") {
        onOfflineDone?.(data.count);
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    send({ type: "setCenter", lat: center.lat, lng: center.lng, zoom });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center.lat, center.lng, zoom]);

  useEffect(() => {
    send({ type: "setMarkers", markers });
  }, [markers]);

  useEffect(() => {
    send({ type: "setRoute", route: routeGeoJSON || [], traveledIndex });
  }, [routeGeoJSON, traveledIndex]);

  useEffect(() => {
    send({ type: "setUser", user: userLocation, navigating, follow });
  }, [userLocation, navigating, follow]);

  useImperativeHandle(ref, () => ({
    flyTo: (lat, lng, z) => send({ type: "flyTo", lat, lng, zoom: z ?? zoom }),
    fitBounds: (points) => send({ type: "fitBounds", points }),
    downloadArea: () => send({ type: "downloadArea" }),
    clearOffline: () => send({ type: "clearOffline" }),
  }));

  return (
    <View style={styles.container} testID="map-webview-container">
      {/* @ts-ignore - using iframe on web only */}
      <iframe
        ref={iframeRef as any}
        srcDoc={html}
        style={{
          border: 0,
          width: "100%",
          height: "100%",
          background: dark ? "#0F172A" : "#F2F4F7",
        }}
        title="map"
        data-testid="map-iframe"
      />
    </View>
  );
});

export default MapViewLeaflet;

const styles = StyleSheet.create({
  container: { flex: 1, overflow: "hidden" },
});

function buildHTMLWeb(dark: boolean): string {
  const tileUrl = dark
    ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
    : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
  const attribution = dark
    ? "&copy; OpenStreetMap &copy; CARTO"
    : "&copy; OpenStreetMap contributors";
  const routeColor = dark ? "#4CC9F0" : "#4361EE";

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<style>
  html, body, #map { margin: 0; padding: 0; height: 100%; width: 100%; background:${dark ? "#0F172A" : "#F2F4F7"}; }
  .pulse { width: 18px; height: 18px; border-radius: 50%; background: #4361EE; border: 3px solid white; box-shadow: 0 0 0 rgba(67,97,238,0.6); animation: pulse 1.8s infinite; }
  @keyframes pulse { 0% { box-shadow: 0 0 0 0 rgba(67,97,238,0.6); } 70% { box-shadow: 0 0 0 18px rgba(67,97,238,0); } 100% { box-shadow: 0 0 0 0 rgba(67,97,238,0); } }
  .nav-arrow-wrap { width: 44px; height: 44px; display:flex; align-items:center; justify-content:center; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.45)); transform-origin: 50% 50%; transition: transform 0.25s linear; }
  .nav-arrow { width: 0; height: 0; border-left: 14px solid transparent; border-right: 14px solid transparent; border-bottom: 26px solid #4361EE; position: relative; }
  .nav-arrow::after { content:''; position:absolute; left:-10px; top:14px; width: 20px; height: 20px; border-radius: 50%; background: white; z-index:-1; box-shadow: 0 0 0 4px #4361EE; }
  .incident-pin { width: 36px; height: 36px; border-radius: 50%; display:flex; align-items:center; justify-content:center; color: white; font-weight:900; font-size:18px; border: 3px solid white; box-shadow: 0 4px 10px rgba(0,0,0,0.3); }
  .leaflet-control-attribution { font-size: 9px !important; opacity: 0.6; }
</style>
</head>
<body>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
${getMapScript(tileUrl, attribution, routeColor, "web")}
</script>
</body>
</html>`;
}
