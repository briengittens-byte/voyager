import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { StyleSheet, View } from "react-native";
import type { MapHandle, MapProps } from "./MapView";

export type { MapHandle, MapProps, MapMarker } from "./MapView";

const MapViewLeaflet = forwardRef<MapHandle, MapProps>(function MapViewLeafletWeb(
  {
    center = { lat: 40.7128, lng: -74.006 },
    zoom = 13,
    markers = [],
    routeGeoJSON,
    userLocation,
    dark = false,
    onMapClick,
    onMarkerClick,
    onReady,
  },
  ref
) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const readyRef = useRef(false);

  const html = useMemo(() => buildHTML(dark), [dark]);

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
        if (routeGeoJSON) send({ type: "setRoute", route: routeGeoJSON });
        if (userLocation) send({ type: "setUser", user: userLocation });
        onReady?.();
      } else if (data.type === "click") {
        onMapClick?.(data.lat, data.lng);
      } else if (data.type === "marker") {
        onMarkerClick?.(data.id);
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
    send({ type: "setRoute", route: routeGeoJSON || [] });
  }, [routeGeoJSON]);

  useEffect(() => {
    send({ type: "setUser", user: userLocation });
  }, [userLocation]);

  useImperativeHandle(ref, () => ({
    flyTo: (lat, lng, z) => send({ type: "flyTo", lat, lng, zoom: z ?? zoom }),
    fitBounds: (points) => send({ type: "fitBounds", points }),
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

function buildHTML(dark: boolean): string {
  const tileUrl = dark
    ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
    : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
  const attribution = dark
    ? "&copy; OpenStreetMap &copy; CARTO"
    : "&copy; OpenStreetMap contributors";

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
  .incident-pin { width: 36px; height: 36px; border-radius: 50%; display:flex; align-items:center; justify-content:center; color: white; font-weight:900; font-size:18px; border: 3px solid white; box-shadow: 0 4px 10px rgba(0,0,0,0.3); }
  .leaflet-control-attribution { font-size: 9px !important; opacity: 0.6; }
</style>
</head>
<body>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
  const map = L.map('map', { zoomControl: false, attributionControl: true }).setView([40.7128, -74.006], 13);
  L.tileLayer('${tileUrl}', { maxZoom: 19, attribution: '${attribution}' }).addTo(map);
  function post(obj) { parent.postMessage(obj, '*'); }
  let markerLayer = L.layerGroup().addTo(map);
  let routeLayer = null;
  let userMarker = null;
  map.on('click', (e) => { post({ type: 'click', lat: e.latlng.lat, lng: e.latlng.lng }); });

  window.addEventListener('message', (ev) => {
    const msg = ev.data;
    if (!msg || typeof msg !== 'object') return;
    try {
      if (msg.type === 'setCenter') {
        map.setView([msg.lat, msg.lng], msg.zoom || map.getZoom());
      } else if (msg.type === 'flyTo') {
        map.flyTo([msg.lat, msg.lng], msg.zoom || map.getZoom(), { duration: 0.8 });
      } else if (msg.type === 'fitBounds') {
        if (!msg.points || !msg.points.length) return;
        const b = L.latLngBounds(msg.points.map(p => [p.lat, p.lng]));
        map.fitBounds(b, { padding: [60, 60] });
      } else if (msg.type === 'setMarkers') {
        markerLayer.clearLayers();
        (msg.markers || []).forEach(m => {
          const icon = L.divIcon({
            className: '',
            html: '<div class="incident-pin" style="background:'+(m.color||'#FF6B6B')+'">'+(m.emoji||'!')+'</div>',
            iconSize: [36, 36], iconAnchor: [18, 18],
          });
          const mk = L.marker([m.lat, m.lng], { icon }).addTo(markerLayer);
          if (m.label) mk.bindTooltip(m.label, { direction: 'top', offset: [0, -18] });
          mk.on('click', () => post({ type: 'marker', id: m.id }));
        });
      } else if (msg.type === 'setRoute') {
        if (routeLayer) { map.removeLayer(routeLayer); routeLayer = null; }
        if (msg.route && msg.route.length > 1) {
          const latlngs = msg.route.map(c => [c[1], c[0]]);
          const outer = L.polyline(latlngs, { color: '#1E293B', weight: 10, opacity: 0.9, lineCap: 'round', lineJoin: 'round' });
          const inner = L.polyline(latlngs, { color: '${dark ? "#4CC9F0" : "#4361EE"}', weight: 6, opacity: 1, lineCap: 'round', lineJoin: 'round' });
          routeLayer = L.layerGroup([outer, inner]).addTo(map);
        }
      } else if (msg.type === 'setUser') {
        if (userMarker) { map.removeLayer(userMarker); userMarker = null; }
        if (msg.user) {
          const icon = L.divIcon({ className:'', html:'<div class="pulse"></div>', iconSize:[18,18], iconAnchor:[9,9] });
          userMarker = L.marker([msg.user.lat, msg.user.lng], { icon, interactive:false }).addTo(map);
        }
      }
    } catch (e) {}
  });

  setTimeout(() => post({ type: 'ready' }), 100);
</script>
</body>
</html>`;
}
