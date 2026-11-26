import React from 'react';
import {
  ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle,
} from 'react-native';
import { colors, font, radius, shadow } from '../lib/theme';
import { Icon, IconName } from './Icon';

// Three levels: primary (coral, one per screen), secondary (white with a border), quiet (text only).
// `ghost` is the old name for secondary and renders the same, so existing screens keep working.
type Variant = 'primary' | 'secondary' | 'quiet' | 'ghost' | 'danger' | 'dark' | 'light';

const variantStyle: Record<Variant, { bg: string; hover: string; border: string; text: string }> = {
  primary: { bg: colors.primary, hover: colors.primaryDark, border: colors.primary, text: '#fff' },
  secondary: { bg: colors.surface, hover: colors.surfaceAlt, border: colors.border, text: colors.text },
  ghost: { bg: colors.surface, hover: colors.surfaceAlt, border: colors.border, text: colors.text },
  quiet: { bg: 'transparent', hover: colors.surfaceAlt, border: 'transparent', text: colors.textSoft },
  danger: { bg: colors.danger, hover: '#b91c1c', border: colors.danger, text: '#fff' },
  dark: { bg: colors.ink, hover: colors.inkSoft, border: colors.ink, text: '#fff' },
  light: { bg: '#fff', hover: colors.surfaceAlt, border: '#fff', text: colors.ink },
};

export function Button({
  title, onPress, disabled, loading, variant = 'primary', size = 'md', style, icon, iconRight,
}: {
  title: string; onPress: () => void; disabled?: boolean; loading?: boolean;
  variant?: Variant; size?: 'sm' | 'md' | 'lg'; style?: ViewStyle; icon?: IconName; iconRight?: IconName;
}) {
  const v = variantStyle[variant];
  const fs = size === 'sm' ? 13 : size === 'lg' ? 16 : 15;
  // A disabled button is plainly grey, never a pale version of its colour (which looks like it is loading).
  const off = !!disabled && !loading;
  const textColor = off ? '#a1a1aa' : v.text;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ hovered, pressed }: any) => [
        styles.btn,
        size === 'sm' && styles.btnSm,
        size === 'lg' && styles.btnLg,
        { backgroundColor: v.bg, borderColor: v.border },
        hovered && !off && { backgroundColor: v.hover },
        pressed && !off && { opacity: 0.9, transform: [{ scale: 0.98 }] },
        hovered && !off && Platform.OS === 'web' && ({ transform: [{ translateY: -1 }] } as any),
        off && { backgroundColor: variant === 'quiet' ? 'transparent' : colors.surfaceAlt, borderColor: variant === 'quiet' ? 'transparent' : colors.border },
        loading && { opacity: 0.7 },
        Platform.OS === 'web' && ({ transitionProperty: 'background-color, opacity, transform', transitionDuration: '120ms', cursor: disabled ? 'not-allowed' : 'pointer' } as any),
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {icon ? <Icon name={icon} size={fs + 2} color={textColor} /> : null}
          <Text style={[styles.btnText, { fontSize: fs, color: textColor }]}>{title}</Text>
          {iconRight ? <Icon name={iconRight} size={fs + 2} color={textColor} /> : null}
        </View>
      )}
    </Pressable>
  );
}

/** Text in the display face: event titles, big dates, hero numbers. Weight comes from the font file, so none is set. */
export function DisplayText({ children, style, size = 28, medium, numberOfLines }: { children: React.ReactNode; style?: any; size?: number; medium?: boolean; numberOfLines?: number }) {
  return <Text numberOfLines={numberOfLines} style={[{ fontFamily: medium ? font.displayMedium : font.display, fontSize: size, color: colors.text, letterSpacing: -0.3 }, style]}>{children}</Text>;
}

export function Input(props: TextInputProps & { label?: string; icon?: IconName; hint?: string }) {
  const { label, icon, hint, style, ...rest } = props;
  const [focus, setFocus] = React.useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.inputWrap, focus && { borderColor: colors.primary, ...(Platform.OS === 'web' ? ({ boxShadow: '0 0 0 4px rgba(225,29,72,0.16)' } as any) : null) }]}>
        {icon ? <Icon name={icon} size={18} color={colors.muted} /> : null}
        <TextInput
          placeholderTextColor="#98a2b3"
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          {...rest}
          style={[styles.input, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any), style]}
        />
      </View>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

/** Flat bordered card for lists and content. Pass `raised` for something that floats (a summary panel, a modal). */
export function Card({ children, style, raised = false }: { children: React.ReactNode; style?: any; raised?: boolean }) {
  return <View style={[styles.card, raised && shadow.lift, style]}>{children}</View>;
}

export function ErrorText({ children }: { children?: string | null }) {
  return children ? (
    <View style={styles.errorBox}>
      <Icon name="alert-circle" size={16} color={colors.danger} />
      <Text style={{ color: colors.danger, fontSize: 14, flex: 1 }}>{children}</Text>
    </View>
  ) : null;
}

export function SuccessText({ children }: { children?: string | null }) {
  return children ? (
    <View style={[styles.errorBox, { backgroundColor: colors.successSoft }]}>
      <Icon name="check-circle" size={16} color={colors.success} />
      <Text style={{ color: colors.success, fontSize: 14, flex: 1 }}>{children}</Text>
    </View>
  ) : null;
}

type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'dark';
const tones: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: colors.surfaceAlt, fg: colors.textSoft },
  primary: { bg: colors.primarySoft, fg: colors.primary },
  success: { bg: colors.successSoft, fg: colors.success },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  dark: { bg: 'rgba(11,16,32,0.78)', fg: '#fff' },
};

export function Badge({ label, tone = 'neutral', icon }: { label: string; tone?: Tone; icon?: IconName }) {
  return (
    <View style={[styles.badge, { backgroundColor: tones[tone].bg }]}>
      {icon ? <Icon name={icon} size={12} color={tones[tone].fg} /> : null}
      <Text style={[styles.badgeText, { color: tones[tone].fg }]}>{label}</Text>
    </View>
  );
}

export function Chip({ label, active, onPress, icon }: { label: string; active?: boolean; onPress: () => void; icon?: IconName }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ hovered }: any) => [
        styles.chip,
        active && { backgroundColor: colors.ink, borderColor: colors.ink },
        !active && hovered && { backgroundColor: colors.surfaceAlt },
      ]}
    >
      {icon ? <Icon name={icon} size={14} color={active ? '#fff' : colors.textSoft} /> : null}
      <Text style={[styles.chipText, active && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

/** Row of mutually exclusive options. */
export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  // on a narrow screen the strip scrolls sideways and keeps the chosen option in view, so nothing is cut off
  const scroller = React.useRef<any>(null);
  const xs = React.useRef<Record<string, number>>({});
  React.useEffect(() => { const x = xs.current[value]; if (x != null) scroller.current?.scrollTo({ x: Math.max(0, x - 24), animated: true }); }, [value]);
  return (
    <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, alignSelf: 'flex-start', maxWidth: '100%' }} accessibilityRole="tablist">
      <View style={styles.segment}>
        {options.map((o) => (
          <Pressable key={o.value} onLayout={(e) => { xs.current[o.value] = e.nativeEvent.layout.x; }} onPress={() => onChange(o.value)} style={[styles.segItem, value === o.value && styles.segActive]} accessibilityRole="tab" accessibilityState={{ selected: value === o.value }}>
            <Text style={[styles.segText, value === o.value && { color: '#fff' }]}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.42 }}>{name.slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

export function Skeleton({ height = 16, width = '100%', style, dark }: { height?: number; width?: number | string; style?: any; dark?: boolean }) {
  return <View style={[{ height, width: width as any, backgroundColor: dark ? 'rgba(255,255,255,0.08)' : colors.surfaceAlt, borderRadius: 8 }, style]} />;
}

/** Shown wherever a fetch fails: what happened, the reason in small text, and a way to retry. */
export function ErrorState({ reason, onRetry, dark }: { reason?: string | null; onRetry?: () => void; dark?: boolean }) {
  return (
    <EmptyState
      dark={dark}
      icon="wifi-off"
      title="Can't reach Eventora"
      text={`Check your connection and try again.${reason ? ` (${reason})` : ''}`}
      action={onRetry ? <Button title="Retry" icon="refresh-cw" variant="secondary" onPress={onRetry} /> : undefined}
    />
  );
}

export function EmptyState({ icon = 'inbox', title, text, action, dark }: { icon?: IconName; title: string; text?: string; action?: React.ReactNode; dark?: boolean }) {
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, dark && { backgroundColor: 'rgba(255,255,255,0.12)' }]}><Icon name={icon} size={26} color={dark ? colors.gold : colors.primary} /></View>
      <Text style={[styles.emptyTitle, dark && { color: '#fff' }]}>{title}</Text>
      {text ? <Text style={[styles.emptyText, dark && { color: 'rgba(255,255,255,0.72)' }]}>{text}</Text> : null}
      {action ? <View style={{ marginTop: 8 }}>{action}</View> : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  btn: {
    paddingVertical: 12, paddingHorizontal: 18, borderRadius: radius.md, alignItems: 'center',
    justifyContent: 'center', borderWidth: 1, minHeight: 44,
  },
  btnSm: { paddingVertical: 7, paddingHorizontal: 12, minHeight: 36, borderRadius: radius.md },
  btnLg: { paddingVertical: 15, paddingHorizontal: 24, minHeight: 54, borderRadius: radius.lg },
  btnText: { fontWeight: '600' },
  label: { color: colors.textSoft, fontWeight: '500', fontSize: 13 },
  hint: { color: colors.muted, fontSize: 12 },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface,
    borderRadius: radius.md, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.border,
  },
  input: { flex: 1, color: colors.text, paddingVertical: 13, fontSize: 15 },
  card: {
    backgroundColor: colors.surface, borderRadius: radius.lg, padding: 20,
    borderWidth: 1, borderColor: colors.border,
  },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.dangerSoft, padding: 12, borderRadius: radius.md },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  badgeText: { fontSize: 12, fontWeight: '600' },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 9,
    borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  chipText: { color: colors.textSoft, fontWeight: '600', fontSize: 14 },
  segment: { flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: 4, alignSelf: 'flex-start' },
  segItem: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.sm },
  segActive: { backgroundColor: colors.ink },
  segText: { fontSize: 13, fontWeight: '700', color: colors.muted },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 56, paddingHorizontal: 16 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { color: colors.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  emptyText: { color: colors.muted, textAlign: 'center', maxWidth: 380, lineHeight: 21 },
});
