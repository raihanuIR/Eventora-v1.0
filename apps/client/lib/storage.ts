import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// SecureStore on devices, localStorage on web/desktop.
export async function getItem(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return window.localStorage.getItem(key);
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

export async function setItem(key: string, value: string) {
  try {
    if (Platform.OS === 'web') window.localStorage.setItem(key, value);
    else await SecureStore.setItemAsync(key, value);
  } catch {}
}

export async function removeItem(key: string) {
  try {
    if (Platform.OS === 'web') window.localStorage.removeItem(key);
    else await SecureStore.deleteItemAsync(key);
  } catch {}
}

