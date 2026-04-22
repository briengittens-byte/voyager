export type MapMarker = {
  id: string;
  lat: number;
  lng: number;
  color?: string;
  emoji?: string;
  label?: string;
};

export type MapProps = {
  center?: { lat: number; lng: number };
  zoom?: number;
  markers?: MapMarker[];
  routeGeoJSON?: [number, number][];
  traveledIndex?: number;
  userLocation?: { lat: number; lng: number; heading?: number } | null;
  navigating?: boolean;
  follow?: boolean;
  dark?: boolean;
  onMapClick?: (lat: number, lng: number) => void;
  onMarkerClick?: (id: string) => void;
  onReady?: () => void;
  onOfflineProgress?: (done: number, total: number) => void;
  onOfflineDone?: (count: number) => void;
};

export type MapHandle = {
  flyTo: (lat: number, lng: number, zoom?: number) => void;
  fitBounds: (points: { lat: number; lng: number }[]) => void;
  downloadArea: () => void;
  clearOffline: () => void;
};

export function getMapScript(
  tileUrl: string,
  attribution: string,
  routeColor: string,
  platform: "rn" | "web"
) {
  const postFn =
    platform === "rn"
      ? `function post(obj) { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(obj)); }`
      : `function post(obj) { parent.postMessage(obj, '*'); }`;

  const recvBind =
    platform === "rn"
      ? `window.__receive = receive;`
      : `window.addEventListener('message', (ev) => { if (ev.data && typeof ev.data === 'object') receive(ev.data); });`;

  return `
${postFn}

const DB_NAME = 'routecompass-tiles';
const STORE = 'tiles';
let _db = null;
function openDB() {
  return new Promise((resolve) => {
    if (_db) return resolve(_db);
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => { _db = req.result; resolve(_db); };
    req.onerror = () => resolve(null);
  });
}
async function getTile(key) {
  const db = await openDB(); if (!db) return null;
  return new Promise((res) => {
    const tx = db.transaction(STORE, 'readonly');
    const r = tx.objectStore(STORE).get(key);
    r.onsuccess = () => res(r.result || null);
    r.onerror = () => res(null);
  });
}
async function putTile(key, blob) {
  const db = await openDB(); if (!db) return;
  return new Promise((res) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(blob, key);
    tx.oncomplete = () => res();
    tx.onerror = () => res();
  });
}
async function clearTiles() {
  const db = await openDB(); if (!db) return;
  return new Promise((res) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => res();
  });
}

const CachedLayer = L.TileLayer.extend({
  createTile: function (coords, done) {
    const tile = document.createElement('img');
    tile.alt = '';
    tile.setAttribute('role', 'presentation');
    tile.setAttribute('crossorigin', '');
    const url = this.getTileUrl(coords);
    const key = coords.z + '/' + coords.x + '/' + coords.y;
    // Try to load from cache first
    getTile(key).then((cached) => {
      if (cached) {
        tile.src = URL.createObjectURL(cached);
        done(null, tile);
        return;
      }
      // No cache: set direct URL (fast path) + best-effort background cache
      tile.onload = () => done(null, tile);
      tile.onerror = () => done(null, tile);
      tile.src = url;
      fetch(url).then(r => r.ok ? r.blob() : null).then(b => { if (b) putTile(key, b); }).catch(() => {});
    });
    return tile;
  }
});

const map = L.map('map', { zoomControl: false, attributionControl: true }).setView([40.7128, -74.006], 13);
const tileLayer = new CachedLayer('${tileUrl}', { maxZoom: 19, attribution: '${attribution}' }).addTo(map);

let markerLayer = L.layerGroup().addTo(map);
let routeOuter = null, routeDone = null, routeUpcoming = null;
let userMarker = null;

map.on('click', (e) => { post({ type: 'click', lat: e.latlng.lat, lng: e.latlng.lng }); });

function makeUserIcon(navigating, heading) {
  if (navigating) {
    const h = (heading || 0);
    return L.divIcon({
      className: '',
      html: '<div class="nav-arrow-wrap" style="transform: rotate('+h+'deg)"><div class="nav-arrow"></div></div>',
      iconSize: [44,44], iconAnchor: [22,22],
    });
  }
  return L.divIcon({ className:'', html:'<div class="pulse"></div>', iconSize:[18,18], iconAnchor:[9,9] });
}

function receive(msg) {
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
      [routeOuter, routeDone, routeUpcoming].forEach(l => { if (l) map.removeLayer(l); });
      routeOuter = routeDone = routeUpcoming = null;
      if (msg.route && msg.route.length > 1) {
        const all = msg.route.map(c => [c[1], c[0]]);
        const idx = Math.max(0, Math.min(all.length - 1, msg.traveledIndex || 0));
        const doneCoords = all.slice(0, Math.max(1, idx + 1));
        const upcomingCoords = all.slice(idx);
        routeOuter = L.polyline(all, { color: '#1E293B', weight: 10, opacity: 0.85, lineCap: 'round', lineJoin: 'round' }).addTo(map);
        if (doneCoords.length > 1) {
          routeDone = L.polyline(doneCoords, { color: '#94A3B8', weight: 6, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }).addTo(map);
        }
        if (upcomingCoords.length > 1) {
          routeUpcoming = L.polyline(upcomingCoords, { color: '${routeColor}', weight: 6, opacity: 1, lineCap: 'round', lineJoin: 'round' }).addTo(map);
        }
      }
    } else if (msg.type === 'setUser') {
      if (userMarker) { map.removeLayer(userMarker); userMarker = null; }
      if (msg.user) {
        const icon = makeUserIcon(!!msg.navigating, msg.user.heading);
        userMarker = L.marker([msg.user.lat, msg.user.lng], { icon, interactive:false }).addTo(map);
        if (msg.follow) {
          map.panTo([msg.user.lat, msg.user.lng], { animate: true, duration: 0.6 });
        }
      }
    } else if (msg.type === 'downloadArea') {
      downloadCurrentArea();
    } else if (msg.type === 'clearOffline') {
      clearTiles().then(() => post({ type: 'offlineDone', count: 0 }));
    }
  } catch (e) {}
}

${recvBind}

async function downloadCurrentArea() {
  const b = map.getBounds();
  const cz = Math.max(11, Math.round(map.getZoom()));
  const zooms = [cz, Math.min(19, cz + 1), Math.min(19, cz + 2)];
  const tiles = [];
  zooms.forEach(z => {
    const nw = latLngToTile(b.getNorth(), b.getWest(), z);
    const se = latLngToTile(b.getSouth(), b.getEast(), z);
    for (let x = nw.x; x <= se.x; x++) {
      for (let y = nw.y; y <= se.y; y++) {
        tiles.push({ z, x, y });
      }
    }
  });
  const total = tiles.length;
  let done = 0;
  const subdomains = ['a','b','c'];
  for (const t of tiles) {
    const s = subdomains[(t.x + t.y) % 3];
    const url = '${tileUrl}'.replace('{s}', s).replace('{z}', t.z).replace('{x}', t.x).replace('{y}', t.y).replace('{r}', '');
    const key = t.z + '/' + t.x + '/' + t.y;
    try {
      const existing = await getTile(key);
      if (!existing) {
        const resp = await fetch(url, { mode: 'cors' });
        if (resp.ok) {
          const blob = await resp.blob();
          await putTile(key, blob);
        }
      }
    } catch {}
    done++;
    if (done % 10 === 0 || done === total) post({ type: 'offlineProgress', done, total });
  }
  post({ type: 'offlineDone', count: total });
}

function latLngToTile(lat, lng, z) {
  const x = Math.floor((lng + 180) / 360 * Math.pow(2, z));
  const y = Math.floor((1 - Math.log(Math.tan(lat * Math.PI/180) + 1/Math.cos(lat * Math.PI/180)) / Math.PI) / 2 * Math.pow(2, z));
  return { x, y };
}

setTimeout(() => post({ type: 'ready' }), 100);
`;
}
