import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { colors, radius } from '../lib/theme';

/** Shows a page (`uri`) or inline HTML (`html`) in a frame. Web version: a plain iframe. */
export function MapFrame({ uri, html, height, title, onMessage }: { uri?: string; html?: string; height: number; title: string; onMessage?: (data: string) => void }) {
  const ref = useRef<any>(null);

  // Messages from our own map page (the pin picker), ignoring anything that did not come from this frame.
  useEffect(() => {
    if (!onMessage) return;
    const handler = (e: MessageEvent) => {
      if (e.source !== ref.current?.contentWindow || typeof e.data !== 'string') return;
      onMessage(e.data);
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [onMessage]);

  return (
    <View style={{ height, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt }}>
      {React.createElement('iframe', {
        ref,
        title,
        src: uri,
        srcDoc: html,
        sandbox: html ? 'allow-scripts' : undefined, // our own HTML runs, but cannot reach the page around it
        style: { border: 0, width: '100%', height: '100%' },
      })}
    </View>
  );
}
