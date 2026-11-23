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
import { colors, desk, shadow } from '../lib/theme';
import { Icon, IconName } from '../components/Icon';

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
            <Text key={idx} style={{ fontWeight: '700' }}>
              {part.slice(2, -2)}
            </Text>
          );
        }
        return <Text key={idx}>{part}</Text>;
      })}
    </Text>
  );
}

export default function AiRoute() {
  const router = useRouter();
  const mode = getMode();
  const isWide = mode === 'desktop' || mode === 'website';
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<any>(null);
  const [input, setInput] = useState('');
  const [focused, setFocused] = useState(false);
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
      style={[
        styles.root,
        mode === 'desktop' && { backgroundColor: desk.workspace },
        Platform.OS === 'android' && kbHeight > 0 && { paddingBottom: kbHeight },
      ]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
    >
      {/* Top Bar — compact native header on Mobile, clean centered bar on Web/Desktop */}
      <View style={styles.topBarWrap}>
        <View style={[styles.topBarInner, isWide && styles.colWide]}>
          {mode === 'mobile' ? (
            <Pressable onPress={goBack} style={styles.topIconBtn} hitSlop={8}>
              <Icon name="arrow-left" size={20} color={colors.text} />
            </Pressable>
          ) : null}

          <View style={styles.topCenter}>
            <LinearGradient
              colors={['#09090B', '#312E81', '#EC4899']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.topOrb}
            >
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
            style={({ hovered }: any) => [
              styles.newChatBtn,
              hovered && !isEmpty && { backgroundColor: '#E2E8F0' },
              (isEmpty || busy) && { opacity: 0.35 },
            ]}
            hitSlop={8}
          >
            <Icon name="rotate-ccw" size={15} color={colors.text} />
            {isWide && <Text style={styles.newChatText}>New chat</Text>}
          </Pressable>
        </View>
      </View>

      {/* Scrollable Chat / Welcome Area — centered column on Web/Desktop like ChatGPT/Claude */}
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.scrollOuter,
          isEmpty && { flexGrow: 1, justifyContent: 'center' },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.colInner, isWide && styles.colWide]}>
          {isEmpty ? (
            <View style={styles.welcomeWrap}>
              <LinearGradient
                colors={['#09090B', '#1E1B4B', '#7C3AED', '#EC4899']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.heroOrb}
              >
                <SparkIcon size={30} />
              </LinearGradient>
              <Text style={[styles.heroTitle, isWide && { fontSize: 28 }]}>
                What can I help you find?
              </Text>
              <Text style={styles.heroSub}>
                Search live events by budget or city, check remaining seats, or ask anything about Eventora.
              </Text>

              <View style={[styles.cardGrid, isWide && { maxWidth: 640 }]}>
                {PROMPT_CARDS.map((c) => (
                  <Pressable
                    key={c.title}
                    onPress={() => send(c.prompt)}
                    style={({ hovered, pressed }: any) => [
                      styles.promptCard,
                      hovered && { borderColor: '#CBD5E1', backgroundColor: '#F8FAFC' },
                      pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
                    ]}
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
            <View style={{ gap: 16 }}>
              {messages.map((m) => {
                const isUser = m.role === 'user';
                return (
                  <View key={m.id} style={[styles.msgRow, isUser && styles.msgRowUser]}>
                    {!isUser && (
                      <LinearGradient colors={['#09090B', '#312E81']} style={styles.msgAvatar}>
                        <SparkIcon size={13} />
                      </LinearGradient>
                    )}
                    <View style={{ flex: 1, alignItems: isUser ? 'flex-end' : 'flex-start', gap: 10 }}>
                      <View style={[styles.bubble, isUser ? styles.bubbleUser : styles.bubbleBot]}>
                        <RichText text={m.text} isUser={isUser} />
                      </View>

                      {m.events && m.events.length > 0 && (
                        <View style={{ width: '100%', maxWidth: 520, gap: 8 }}>
                          {m.events.map((ev) => (
                            <Pressable
                              key={ev.event_id}
                              onPress={() => router.push(`/events/${ev.event_id}`)}
                              style={({ hovered, pressed }: any) => [
                                styles.evCard,
                                hovered && { borderColor: colors.primary },
                                pressed && { opacity: 0.9 },
                              ]}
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
              })}

              {busy && (
                <View style={styles.msgRow}>
                  <LinearGradient colors={['#09090B', '#312E81']} style={styles.msgAvatar}>
                    <SparkIcon size={13} />
                  </LinearGradient>
                  <View style={[styles.bubble, styles.bubbleBot, { paddingVertical: 12 }]}>
                    <Text style={{ fontSize: 13, color: colors.muted, fontWeight: '600' }}>
                      Eventora AI is thinking…
                    </Text>
                  </View>
                </View>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Centered Floating Pill Composer */}
      <View
        style={[
          styles.composerOuter,
          { paddingBottom: kbHeight > 0 ? 10 : isWide ? 18 : Math.max(insets.bottom, 12) },
        ]}
      >
        <View style={[styles.composerPill, isWide && styles.colWide, focused && styles.composerPillFocused]}>
          <TextInput
            value={input}
            onChangeText={setInput}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Message Eventora AI…"
            placeholderTextColor="#94A3B8"
            style={styles.input}
            multiline={Platform.OS !== 'web'}
            numberOfLines={1}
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

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  colWide: {
    width: '100%',
    maxWidth: 780,
    alignSelf: 'center',
  },
  topBarWrap: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  topBarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  topIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  newChatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 11,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
  },
  newChatText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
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
    fontSize: 15.5,
    fontWeight: '700',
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
  scrollOuter: {
    paddingHorizontal: 16,
    paddingVertical: 18,
  },
  colInner: {
    width: '100%',
  },
  welcomeWrap: {
    alignItems: 'center',
    paddingVertical: 16,
    gap: 10,
  },
  heroOrb: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    shadowColor: '#7C3AED',
    shadowOpacity: 0.25,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  heroSub: {
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    maxWidth: 380,
    lineHeight: 20,
    marginBottom: 12,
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
    gap: 5,
    ...shadow.card,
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
    fontWeight: '700',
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
    gap: 10,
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
    maxWidth: '82%',
    borderRadius: 18,
    paddingHorizontal: 15,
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
    ...shadow.card,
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
    fontWeight: '700',
    color: '#0F172A',
  },
  evMeta: {
    fontSize: 12,
    color: '#64748B',
  },
  evPrice: {
    fontSize: 13,
    fontWeight: '700',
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
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F1F5F9',
    borderRadius: 28,
    paddingLeft: 18,
    paddingRight: 7,
    paddingVertical: 6,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  composerPillFocused: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
  },
  input: {
    flex: 1,
    minHeight: 38,
    maxHeight: 110,
    fontSize: 15,
    lineHeight: 20,
    color: '#0F172A',
    paddingVertical: 8,
    paddingHorizontal: 0,
    borderWidth: 0,
    textAlignVertical: 'center',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as any) : {}),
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
