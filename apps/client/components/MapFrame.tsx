import React from 'react';
import { View } from 'react-native';
import { API_URL } from '../lib/config';
import { colors, radius } from '../lib/theme';

/**
 * Shows a page (`uri`) or inline HTML (`html`) in a frame. Phone version: a web view. The web view is a native module,
 * so an app build made before it was added simply shows no map (the screens still show the address and directions).
 */
export function MapFrame({ uri, html, height, onMessage }: { uri?: string; html?: string; height: number; title: string; onMessage?: (data: string) => void }) {
  let WebView: any = null;
  try {
    WebView = require('react-native-webview').WebView;
  } catch {
    return null;
  }
  return (
    <View style={{ height, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt }}>
      <WebView
        source={uri ? { uri } : { html: html ?? '', baseUrl: (API_URL || 'https://eventora-bd.eastasia.cloudapp.azure.com').replace(/\/$/, '') + '/' }}
        originWhitelist={['https://*', 'about:blank']}
        javaScriptEnabled
        onMessage={(e: any) => onMessage?.(String(e.nativeEvent.data))}
        nestedScrollEnabled
        style={{ flex: 1, backgroundColor: 'transparent' }}
      />
    </View>
  );
}
