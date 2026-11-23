import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadow } from '../lib/theme';
import { FadeSlide } from './Motion';
import { Icon, IconName } from './Icon';

type Variant = 'success' | 'info' | 'warning';
interface ToastItem { id: number; message: string; variant: Variant }
const Ctx = createContext<{ show: (message: string, variant?: Variant) => void }>({ show: () => undefined });

/** One app-wide toast stack: top right on the website and desktop, top centre on a phone. Auto-dismisses after 4 seconds. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const dismiss = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const show = useCallback((message: string, variant: Variant = 'info') => {
    const id = next.current++;
    setItems((l) => [...l.slice(-2), { id, message, variant }]);
    setTimeout(() => dismiss(id), 4000);
  }, [dismiss]);
  const value = useMemo(() => ({ show }), [show]);
  const icon: Record<Variant, IconName> = { success: 'check-circle', info: 'info', warning: 'alert-triangle' };
  const tint: Record<Variant, string> = { success: colors.success, info: '#fff', warning: colors.gold };
  const wide = Platform.OS === 'web';
  return (
    <Ctx.Provider value={value}>
      {children}
      <View pointerEvents="box-none" style={[styles.stack, wide ? styles.right : styles.centre]}>
        {items.map((t) => (
          <FadeSlide key={t.id} distance={-8} duration={250}>
            <Pressable onPress={() => dismiss(t.id)} style={styles.toast} accessibilityRole="alert" {...(Platform.OS === 'web' ? ({ role: 'status' } as any) : null)}>
              <Icon name={icon[t.variant]} size={16} color={tint[t.variant]} />
              <Text style={styles.text}>{t.message}</Text>
            </Pressable>
          </FadeSlide>
        ))}
      </View>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);

const styles = StyleSheet.create({
  stack: { position: 'absolute', top: 12, gap: 8, zIndex: 100 },
  right: { right: 16, alignItems: 'flex-end' },
  centre: { left: 12, right: 12, alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.ink, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.md, maxWidth: 420, ...shadow.lift },
  text: { color: '#fff', fontSize: 14, fontWeight: '500', flexShrink: 1 },
});
