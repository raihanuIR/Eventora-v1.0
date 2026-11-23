/**
 * The two small map pages used inside a frame: the organizer's pin picker and the read-only venue map. Both are an
 * OpenStreetMap-style map (Leaflet 1.9.4). The tile source is a parameter, so the app can switch to a paid tile host
 * (see MAP_TILE_URL in config.ts) without touching these pages.
 */
export interface TileSource { url: string; attribution: string }

export const DEFAULT_TILES: TileSource = {
  url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: '&copy; OpenStreetMap contributors',
};

/** JSON for embedding inside a <script>: a "<" can never appear raw, so nothing can close the script early. */
const safeJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

/**
 * The pin picker: tap to drop a pin, drag it to adjust. It reports the pin with postMessage ({type:'pin',lat,lng})
 * and nothing else leaves the page.
 */
export function pinPickerHtml(pin: { lat: number; lng: number } | null, tiles: TileSource = DEFAULT_TILES): string {
  const start = pin ?? { lat: 23.8103, lng: 90.4125 }; // Dhaka when there is no pin yet
  const config = safeJson({ lat: start.lat, lng: start.lng, zoom: pin ? 16 : 11, hasPin: !!pin, tiles: tiles.url, attribution: tiles.attribution });
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>html,body,#m{height:100%;margin:0}body{font-family:system-ui,sans-serif}#hint{position:absolute;z-index:1000;left:8px;bottom:22px;background:rgba(255,255,255,.92);padding:4px 9px;border-radius:8px;font-size:12px;color:#3f3f46}</style></head>
<body><div id="m"></div><div id="hint">Tap the map to drop the pin. Drag it to adjust.</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function () {
  var cfg = ${config};
  var map = L.map('m').setView([cfg.lat, cfg.lng], cfg.zoom);
  L.tileLayer(cfg.tiles, { maxZoom: 19, attribution: cfg.attribution }).addTo(map);
  var marker = null;
  function send(ll) {
    var msg = JSON.stringify({ type: 'pin', lat: Math.round(ll.lat * 1e6) / 1e6, lng: Math.round(ll.lng * 1e6) / 1e6 });
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(msg); else parent.postMessage(msg, '*');
  }
  function place(ll) {
    if (!marker) {
      marker = L.marker(ll, { draggable: true }).addTo(map);
      marker.on('dragend', function () { send(marker.getLatLng()); });
    } else { marker.setLatLng(ll); }
  }
  if (cfg.hasPin) place([cfg.lat, cfg.lng]);
  map.on('click', function (e) { place(e.latlng); send(e.latlng); });
})();
</script></body></html>`;
}

/**
 * Read-only map for the event and venue pages: one fixed marker, and no scroll-wheel zoom so it never hijacks the page
 * scroll. (Tap and drag still pan it; the +/- buttons zoom.)
 */
export function venueMapHtml(pin: { lat: number; lng: number }, tiles: TileSource = DEFAULT_TILES): string {
  const config = safeJson({ lat: pin.lat, lng: pin.lng, tiles: tiles.url, attribution: tiles.attribution });
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>html,body,#m{height:100%;margin:0}</style></head>
<body><div id="m"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function () {
  var cfg = ${config};
  var map = L.map('m', { scrollWheelZoom: false }).setView([cfg.lat, cfg.lng], 16);
  L.tileLayer(cfg.tiles, { maxZoom: 19, attribution: cfg.attribution }).addTo(map);
  L.marker([cfg.lat, cfg.lng]).addTo(map);
})();
</script></body></html>`;
}
