// Pure-function checks for the venue map helpers. Run: node --experimental-strip-types scripts/geo.test.mjs (Node 22.6+)
import { directionsUrl, hasPin, osmEmbedUrl, parseCoords } from '../apps/client/lib/geo.ts';
import { pinPickerHtml, venueMapHtml } from '../apps/client/lib/pinPickerHtml.ts';

let failed = 0;
const t = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { failed++; console.error('FAIL', name, 'got', JSON.stringify(got), 'want', JSON.stringify(want)); }
};

t('plain pair', parseCoords('23.8119, 90.3571'), { lat: 23.8119, lng: 90.3571 });
t('space separated', parseCoords('23.8119 90.3571'), { lat: 23.8119, lng: 90.3571 });
t('negative', parseCoords('-33.86, 151.21'), { lat: -33.86, lng: 151.21 });
t('google @', parseCoords('https://www.google.com/maps/place/BUBT/@23.8119187,90.3571516,17z/data=!3m1'), { lat: 23.8119187, lng: 90.3571516 });
t('google !3d!4d', parseCoords('https://www.google.com/maps/place/X/data=!4m6!3d23.81!4d90.35'), { lat: 23.81, lng: 90.35 });
t('q=', parseCoords('https://maps.google.com/?q=23.82,90.43'), { lat: 23.82, lng: 90.43 });
t('destination=', parseCoords('https://www.google.com/maps/dir/?api=1&destination=23.82,90.43'), { lat: 23.82, lng: 90.43 });
t('encoded', parseCoords('23.82%2C90.43'), { lat: 23.82, lng: 90.43 });
t('stray percent does not throw', parseCoords('100% sure, 23.8 90.4'), null);
t('short link has no coordinates', parseCoords('https://maps.app.goo.gl/abcDEF123'), null);
t('latitude out of range', parseCoords('123.4, 90.3'), null);
t('longitude out of range', parseCoords('23.4, 190.3'), null);
t('plain words', parseCoords('near the gate'), null);
t('empty', parseCoords('   '), null);
t('hasPin', [hasPin({ latitude: 1, longitude: 2 }), hasPin({ latitude: null, longitude: 2 }), hasPin({ latitude: 99, longitude: 2 }), hasPin(null)], [true, false, false, false]);
t('directions use the pin', directionsUrl({ latitude: 23.8, longitude: 90.4 }), 'https://www.google.com/maps/dir/?api=1&destination=23.8,90.4');
t('directions fall back to the address', directionsUrl({ name: 'Hall', address: '1 Road', city: 'Dhaka' }), 'https://www.google.com/maps/dir/?api=1&destination=Hall%2C%201%20Road%2C%20Dhaka');
t('directions with nothing', directionsUrl({}), null);
t('embed has the marker', osmEmbedUrl(23.8119187, 90.3571516).includes('marker=23.811919%2C90.357152'), true);

const view = venueMapHtml({ lat: 23.811919, lng: 90.357152 });
t('venue map has the pin, the tile source, the attribution and no scroll hijack', [view.includes('23.811919'), view.includes('tile.openstreetmap.org'), view.includes('OpenStreetMap contributors'), view.includes('scrollWheelZoom: false')], [true, true, true, true]);
const picker = pinPickerHtml(null);
t('picker without a pin starts over Dhaka and has no marker', [picker.includes('"hasPin":false'), picker.includes('23.8103')], [true, true]);
t('picker reports pins by postMessage', picker.includes('postMessage'), true);
t('a closing tag can never leak out of the embedded config', view.split('\n').filter((l) => l.includes('var cfg')).every((l) => !l.includes('</')), true);

if (failed) { console.error(`${failed} geo check(s) failed`); process.exit(1); }
console.log('geo checks ok');
