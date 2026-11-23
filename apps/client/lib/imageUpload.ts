import { Platform } from 'react-native';

/** Largest side, in pixels, of an uploaded cover or photo. Big enough for a banner, small enough to stay well under 2 MB. */
const MAX_SIDE = 1600;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file is not an image we can read')); };
    img.src = url;
  });
}

/** Web: shrink a picked file with a canvas and return it as a JPEG data URL. */
export async function shrinkFile(file: File, maxSide = MAX_SIDE): Promise<string> {
  const img = await loadImage(file);
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process the image');
  ctx.fillStyle = '#ffffff'; // transparent PNGs become white instead of black in a JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

/**
 * Phone: pick a photo from the gallery and shrink it. The picker modules are native, so they are required lazily:
 * an app build made before they were added gets a clear message instead of a crash. Returns null if cancelled.
 */
export async function pickPhoneImage(maxSide = MAX_SIDE): Promise<string | null> {
  let ImagePicker: any; let Manipulator: any;
  try {
    ImagePicker = require('expo-image-picker');
    Manipulator = require('expo-image-manipulator');
  } catch {
    throw new Error('Uploading from the gallery needs the latest version of the app. Paste an image link instead.');
  }
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (r.canceled || !r.assets?.length) return null;
  const a = r.assets[0];
  const actions = a.width && a.width > maxSide ? [{ resize: { width: maxSide } }] : [];
  const out = await Manipulator.manipulateAsync(a.uri, actions, { format: Manipulator.SaveFormat.JPEG, compress: 0.85, base64: true });
  if (!out.base64) throw new Error('Could not read that image');
  return `data:image/jpeg;base64,${out.base64}`;
}

export const isWeb = Platform.OS === 'web';
