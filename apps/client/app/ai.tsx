import React, { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { api } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import { getMode } from '../lib/mode';
import { colors, radius, shadow } from '../lib/theme';
import { Icon, IconName } from '../components/Icon';
import { Page } from '../components/Layout';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  events?: any[];
}

const PROMPT_CARDS: { icon: IconName; title: string; sub: string; prompt: string; tint: string; bg: string }[] = [
  {
    icon: 'dollar-sign',
    title: 'Budget picks',
    sub: 'Events under 1,000 BDT',
    prompt: 'Show me upcoming events under 1000 BDT',
    tint: '#059669',
    bg: '#ECFDF5',
  },
  {
    icon: 'music',
    title: 'Live shows',
    sub: 'Concerts & trending events',
    prompt: 'What upcoming concerts or live shows have seats left?',
    tint: '#7C3AED',
    bg: '#F5F3FF',
  },
  {
    icon: 'clock',
    title: 'Seat holds',
    sub: 'How 10-min locks work',
    prompt: 'How do 10-minute seat holds work?',
    tint: '#D97706',
    bg: '#FFFBEB',
  },
  {
    icon: 'tag',
    title: 'QR tickets',
    sub: 'Entry passes & scanning',
    prompt: 'How do QR tickets and gate entry work?',
    tint: '#E11D48',
    bg: '#FFF1F2',
  },
];

function SparkIcon({ size = 20, color = '#fff' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M10.5 3.2L12.5 9L18.3 11L12.5 13L10.5 18.8L8.5 13L2.7 11L8.5 9L10.5 3.2Z" fill={color} />
      <Path d="M18.6 13.5L19.5 16.1L22.1 17L19.5 17.9L18.6 20.5L17.7 17.9L15.1 17L17.7 16.1L18.6 13.5Z" fill={color} opacity={0.9} />
    </Svg>
  );
}

/** Renders simple **bold** segments cleanly inside chat bubbles. */
function RichText({ text, isUser }: { text: string; isUser: boolean }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <Text style={[styles.bubbleText, isUser && styles.bubbleTextUser]}>
      {parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <Text key={idx} style={{ fontWeight: '800' }}>
              {part.slice(2, -2)}
            </Text>
          );
        }
        return <Text key={idx}>{part}</Text>;
      })}
    </Text>
  );
}

function AiScreenBody() {
  const router = useRouter();
  const mode = getMode();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<any>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [kbHeight, setKbHeight] = useState(0);
  const [messages, setMessages] = useState<ChatMsg[]>([]);

  // Explicit Android keyboard height listener so the composer ALWAYS rises cleanly above the keyboard.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      setKbHeight(e.endCoordinates?.height || 0);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setKbHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const resetChat = () => {
    if (busy) return;
    setMessages([]);
    setInput('');
  };

  const send = async (override?: string) => {
    const q = (override ?? input).trim();
    if (!q || busy) return;
    if (!override) setInput('');
    const userMsg: ChatMsg = { id: `u-${Date.now()}`, role: 'user', text: q };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setBusy(true);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);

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
          text: (e as Error).message || 'Could not reach Eventora AI right now. Please try again.',
        },
      ]);
    } finally {
      setBusy(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  const isEmpty = messages.length === 0;

  return (
    <KeyboardAvoidingView
      style={[styles.root, Platform.OS === 'android' && kbHeight > 0 && { paddingBottom: kbHeight }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
    >
      {/* Clean Industry-Standard Top Bar */}
      <View style={styles.topBar}>
        {mode === 'mobile' ? (
          <Pressable onPress={goBack} style={styles.topIconBtn} hitSlop={8}>
            <Icon name="arrow-left" size={20} color={colors.text} />
          </Pressable>
        ) : null}

        <View style={styles.topCenter}>
          <LinearGradient colors={['#09090B', '#312E81', '#EC4899']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.topOrb}>
            <SparkIcon size={16} />
          </LinearGradient>
          <View>
            <Text style={styles.topTitle}>Eventora AI</Text>
            <View style={styles.statusRow}>
              <View style={styles.liveDot} />
              <Text style={styles.topSub}>Live events &amp; seat concierge</Text>
            </View>
          </View>
        </View>

        <Pressable
          onPress={resetChat}
          disabled={isEmpty || busy}
          style={[styles.topIconBtn, (isEmpty || busy) && { opacity: 0.35 }]}
          hitSlop={8}
        >
          <Icon name="rotate-ccw" size={18} color={colors.text} />
        </Pressable>
      </View>

      {/* Scrollable Chat / Empty Welcome State */}
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.scrollContent,
          isEmpty && { flexGrow: 1, justifyContent: 'center' },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {isEmpty ? (
          <View style={styles.welcomeWrap}>
            <LinearGradient
              colors={['#09090B', '#1E1B4B', '#7C3AED', '#EC4899']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroOrb}
            >
              <SparkIcon size={32} />
            </LinearGradient>
            <Text style={styles.heroTitle}>What can I help you find?</Text>
            <Text style={styles.heroSub}>
              Search live events by budget or city, check remaining seats, or ask anything about Eventora.
            </Text>

            <View style={styles.cardGrid}>
              {PROMPT_CARDS.map((c) => (
                <Pressable
                  key={c.title}
                  onPress={() => send(c.prompt)}
                  style={({ pressed }) => [styles.promptCard, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}
                >
                  <View style={[styles.promptIcon, { backgroundColor: c.bg }]}>
                    <Icon name={c.icon} size={17} color={c.tint} />
                  </View>
                  <Text style={styles.promptTitle}>{c.title}</Text>
                  <Text style={styles.promptSub} numberOfLines={2}>{c.sub}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          messages.map((m) => {
            const isUser = m.role === 'user';
            return (
              <View key={m.id} style={[styles.msgRow, isUser && styles.msgRowUser]}>
                {!isUser && (
                  <LinearGradient colors={['#09090B', '#312E81']} style={styles.msgAvatar}>
                    <SparkIcon size={13} />
                  </LinearGradient>
                )}
                <View style={{ flex: 1, alignItems: isUser ? 'flex-end' : 'flex-start', gap: 8 }}>
                  <View style={[styles.bubble, isUser ? styles.bubbleUser : styles.bubbleBot]}>
                    <RichText text={m.text} isUser={isUser} />
                  </View>

                  {m.events && m.events.length > 0 && (
                    <View style={{ width: '100%', gap: 8 }}>
                      {m.events.map((ev) => (
                        <Pressable
                          key={ev.event_id}
                          onPress={() => router.push(`/events/${ev.event_id}`)}
                          style={({ pressed }) => [styles.evCard, pressed && { opacity: 0.9 }]}
                        >
                          <View style={{ flex: 1, gap: 4 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              {ev.category ? (
                                <View style={styles.evCatPill}>
                                  <Text style={styles.evCatText}>{ev.category}</Text>
                                </View>
                              ) : null}
                              <Text style={styles.evSeats}>{ev.available_seats} seats left</Text>
                            </View>
                            <Text style={styles.evTitle} numberOfLines={1}>{ev.title}</Text>
                            <Text style={styles.evMeta} numberOfLines={1}>
                              {formatDate(ev.event_date)} · {ev.venue_name}
                            </Text>
                            <Text style={styles.evPrice}>From {formatMoney(ev.min_price)}</Text>
                          </View>
                          <View style={styles.evGo}>
                            <Icon name="arrow-right" size={16} color="#fff" />
                          </View>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              </View>
            );
          })
        )}

        {busy && (
          <View style={styles.msgRow}>
            <LinearGradient colors={['#09090B', '#312E81']} style={styles.msgAvatar}>
              <SparkIcon size={13} />
            </LinearGradient>
            <View style={[styles.bubble, styles.bubbleBot, { paddingVertical: 12 }]}>
              <Text style={{ fontSize: 13, color: colors.muted, fontWeight: '600' }}>Eventora AI is thinking…</Text>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Modern Floating Pill Composer (always stays cleanly above keyboard) */}
      <View
        style={[
          styles.composerOuter,
          { paddingBottom: kbHeight > 0 ? 10 : Math.max(insets.bottom, 12) },
        ]}
      >
        <View style={styles.composerPill}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Message Eventora AI…"
            placeholderTextColor="#94A3B8"
            style={styles.input}
            multiline
            maxLength={600}
            onSubmitEditing={() => {
              if (Platform.OS === 'web') send();
            }}
            returnKeyType="send"
          />
          <Pressable
            onPress={() => send()}
            disabled={!input.trim() || busy}
            style={[
              styles.sendBtn,
              input.trim() && !busy ? styles.sendBtnReady : styles.sendBtnDisabled,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Send message"
          >
            <Icon name="arrow-up" size={18} color="#fff" />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

export default function AiRoute() {
  if (getMode() === 'website') {
    return (
      <Page>
        <View style={styles.webFrame}>
          <AiScreenBody />
        </View>
      </Page>
    );
  }
  return <AiScreenBody />;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  webFrame: {
    maxWidth: 840,
    width: '100%',
    alignSelf: 'center',
    flex: 1,
    minHeight: 600,
    marginVertical: 24,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 10,
  },
  topIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  topOrb: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 1,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  topSub: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '500',
  },
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 20,
  },
  welcomeWrap: {
    alignItems: 'center',
    paddingVertical: 16,
    gap: 10,
  },
  heroOrb: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    shadowColor: '#7C3AED',
    shadowOpacity: 0.28,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  heroSub: {
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    maxWidth: 300,
    lineHeight: 19,
    marginBottom: 10,
  },
  cardGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
  },
  promptCard: {
    width: '48.3%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  promptIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  promptTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  promptSub: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 16,
  },
  msgRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
  },
  msgRowUser: {
    justifyContent: 'flex-end',
  },
  msgAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  bubble: {
    maxWidth: '86%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  bubbleBot: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderTopLeftRadius: 6,
  },
  bubbleUser: {
    backgroundColor: '#0F172A',
    borderTopRightRadius: 6,
  },
  bubbleText: {
    fontSize: 14.5,
    lineHeight: 21,
    color: '#1E293B',
  },
  bubbleTextUser: {
    color: '#FFFFFF',
  },
  evCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  evCatPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  evCatText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
  },
  evTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  evMeta: {
    fontSize: 12,
    color: '#64748B',
  },
  evPrice: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.primary,
    marginTop: 1,
  },
  evSeats: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#059669',
  },
  evGo: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerOuter: {
    paddingHorizontal: 14,
    paddingTop: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  composerPill: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    backgroundColor: '#F1F5F9',
    borderRadius: 26,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  input: {
    flex: 1,
    minHeight: 36,
    maxHeight: 100,
    fontSize: 15,
    color: '#0F172A',
    paddingTop: Platform.OS === 'ios' ? 8 : 6,
    paddingBottom: Platform.OS === 'ios' ? 8 : 6,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnReady: {
    backgroundColor: '#0F172A',
  },
  sendBtnDisabled: {
    backgroundColor: '#CBD5E1',
  },
});
