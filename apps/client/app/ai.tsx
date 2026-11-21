import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { api } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import { colors, radius, shadow } from '../lib/theme';
import { Icon } from '../components/Icon';
import { Page } from '../components/Layout';
import { getMode } from '../lib/mode';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  events?: any[];
}

const SUGGESTIONS = [
  'Events under 1,000 BDT',
  'Upcoming concerts or shows',
  'How do 10-min seat holds work?',
  'How do QR tickets work?',
];

function SparkIcon({ size = 20, color = '#fff' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2L14.2 8.8L21 11L14.2 13.2L12 20L9.8 13.2L3 11L9.8 8.8L12 2Z"
        fill={color}
      />
      <Path
        d="M19 3L19.8 5.2L22 6L19.8 6.8L19 9L18.2 6.8L16 6L18.2 5.2L19 3Z"
        fill={color}
        opacity={0.85}
      />
    </Svg>
  );
}

function AiScreenBody() {
  const router = useRouter();
  const scrollRef = useRef<any>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: "Hi! I'm **Eventora AI**. Ask me to find events by budget or city, check available seats, or explain how 10-minute seat locks and QR tickets work.",
    },
  ]);

  const send = async (override?: string) => {
    const q = (override ?? input).trim();
    if (!q || busy) return;
    if (!override) setInput('');
    const userMsg: ChatMsg = { id: `u-${Date.now()}`, role: 'user', text: q };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setBusy(true);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);

    try {
      const res = await api.aiChat(
        q,
        nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
      );
      setMessages((cur) => [
        ...cur,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          events: res.events,
        },
      ]);
    } catch (e) {
      setMessages((cur) => [
        ...cur,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: (e as Error).message || 'Could not reach Eventora AI right now.',
        },
      ]);
    } finally {
      setBusy(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header */}
      <LinearGradient
        colors={['#09090B', '#1E1B4B', '#312E81']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <View style={styles.orbSmall}>
          <SparkIcon size={20} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.hTitle}>Eventora AI</Text>
          <Text style={styles.hSub}>Smart event finder &amp; instant seat assistant</Text>
        </View>
      </LinearGradient>

      {/* Messages */}
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
      >
        {messages.map((m) => {
          const isUser = m.role === 'user';
          return (
            <View key={m.id} style={{ alignItems: isUser ? 'flex-end' : 'flex-start', gap: 8 }}>
              <View style={[styles.bubble, isUser ? styles.bubbleUser : styles.bubbleBot]}>
                <Text style={[styles.bubbleText, isUser && { color: '#fff' }]}>
                  {m.text.replace(/\*\*/g, '')}
                </Text>
              </View>

              {m.events && m.events.length > 0 && (
                <View style={{ width: '100%', gap: 8 }}>
                  {m.events.map((ev) => (
                    <Pressable
                      key={ev.event_id}
                      onPress={() => router.push(`/events/${ev.event_id}`)}
                      style={styles.evCard}
                    >
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text style={styles.evTitle} numberOfLines={1}>{ev.title}</Text>
                        <Text style={styles.evMeta} numberOfLines={1}>
                          {formatDate(ev.event_date)} · {ev.venue_name}
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 10, marginTop: 2 }}>
                          <Text style={styles.evPrice}>From {formatMoney(ev.min_price)}</Text>
                          <Text style={styles.evSeats}>{ev.available_seats} seats left</Text>
                        </View>
                      </View>
                      <View style={styles.evGo}>
                        <Icon name="arrow-right" size={16} color="#fff" />
                      </View>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          );
        })}

        {busy && (
          <View style={[styles.bubble, styles.bubbleBot]}>
            <Text style={[styles.bubbleText, { color: colors.muted }]}>Thinking…</Text>
          </View>
        )}

        {/* Quick prompts */}
        {messages.length <= 2 && (
          <View style={styles.chipsWrap}>
            {SUGGESTIONS.map((s) => (
              <Pressable key={s} onPress={() => send(s)} style={styles.chip}>
                <Text style={styles.chipText}>{s}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Composer (lifted above the floating bottom bar on mobile) */}
      <View style={[styles.composerWrap, getMode() === 'mobile' && { marginBottom: 112, borderBottomWidth: 1, borderBottomColor: colors.border }]}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Ask Eventora AI anything…"
          placeholderTextColor={colors.muted}
          style={styles.input}
          onSubmitEditing={() => send()}
          returnKeyType="send"
        />
        <Pressable
          onPress={() => send()}
          disabled={!input.trim() || busy}
          style={[styles.sendBtn, (!input.trim() || busy) && { opacity: 0.45 }]}
        >
          <Icon name="arrow-up" size={18} color="#fff" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

export default function AiRoute() {
  if (getMode() === 'website') {
    return (
      <Page>
        <View style={{ maxWidth: 820, width: '100%', alignSelf: 'center', flex: 1, minHeight: 560, marginVertical: 24, borderRadius: radius.xl, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }}>
          <AiScreenBody />
        </View>
      </Page>
    );
  }
  return <AiScreenBody />;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 14 },
  orbSmall: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(236,72,153,0.28)', borderWidth: 1, borderColor: 'rgba(244,114,182,0.5)', alignItems: 'center', justifyContent: 'center' },
  hTitle: { fontSize: 17, fontWeight: '800', color: '#fff' },
  hSub: { fontSize: 12, color: '#cbd5e1', marginTop: 1 },
  bubble: { maxWidth: '86%', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  bubbleBot: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderTopLeftRadius: 4 },
  bubbleUser: { backgroundColor: colors.primary, borderTopRightRadius: 4 },
  bubbleText: { fontSize: 14, lineHeight: 20, color: colors.text },
  evCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, borderWidth: 1, borderColor: colors.border, ...shadow.card },
  evTitle: { fontSize: 14, fontWeight: '800', color: colors.text },
  evMeta: { fontSize: 12, color: colors.muted },
  evPrice: { fontSize: 12, fontWeight: '800', color: colors.primary },
  evSeats: { fontSize: 12, fontWeight: '600', color: colors.success },
  evGo: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.textSoft },
  composerWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  input: { flex: 1, height: 42, borderRadius: 21, backgroundColor: colors.bg, paddingHorizontal: 16, fontSize: 14, color: colors.text, borderWidth: 1, borderColor: colors.border },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
