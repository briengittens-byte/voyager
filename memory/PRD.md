# RouteCompass — Waze-like Travel & Navigation App

## Problem
Build a travel and navigation app similar to Waze that can be uploaded to the Google Play Store.

## Platforms
- Expo React Native (iOS, Android, Web preview)
- Target for Play Store upload: Android app (EAS build → AAB)

## Core Features (MVP shipped)
1. **Full-screen map** with OpenStreetMap tiles (Leaflet in WebView / iframe on web)
2. **Live GPS tracking** via expo-location with animated user marker
3. **Destination search** — Nominatim (OSM) backend proxy
4. **Turn-by-turn navigation** — OSRM (public router) with animated route polyline, instruction card, voice TTS (expo-speech)
5. **Community incident reports** — traffic, police, crash, hazard, closure, map_issue
6. **Saved places** (Home, Work, Favorites) with quick-access chips
7. **Gamified user profile** — points (+2/km, +10/report, +2/verify), levels, stats
8. **Speedometer** in driving view
9. **Day/Night auto-theme**
10. **Play Store ready app.json** (ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION, INTERNET permissions + iOS usage descriptions)

## Auth
Anonymous device-based (UUID stored in AsyncStorage). No login/signup screens.

## Tech
- Backend: FastAPI + Motor (MongoDB) + httpx (OSRM/Nominatim proxies)
- Frontend: Expo Router, expo-location, expo-speech, react-native-webview, Leaflet, @expo/vector-icons (FontAwesome6), @react-native-async-storage/async-storage

## Play Store Upload Instructions (for user)
1. Create Google Play Console account ($25 one-time fee)
2. Install EAS CLI: `npm install -g eas-cli`
3. Run `eas login` then `eas build -p android --profile production`
4. Upload the resulting .aab file to Play Console

## Future Enhancements
- Lane guidance & speed-limit alerts (requires premium map data)
- Offline maps caching
- Crash-based trip resume
- Social features (friend's location, carpools)
- In-app purchases for premium voices (subscription revenue)
