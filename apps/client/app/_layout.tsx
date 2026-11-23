import React, { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { Slot } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { BricolageGrotesque_600SemiBold } from '@expo-google-fonts/bricolage-grotesque/600SemiBold';
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AuthProvider } from '../lib/auth';
import { getMode } from '../lib/mode';
import { BottomNav, Header } from '../components/Header';
import { MobileShell } from '../components/mobile/MobileShell';
import { Onboarding, useShowOnboarding } from '../components/Onboarding';
import { ToastProvider } from '../components/ToastHost';
import { DesktopShell } from '../components/desktop/DesktopShell';
import { colors, fontFamily } from '../lib/theme';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Web / desktop: load Inter and use it everywhere. Falls back to the system font offline. */
function useWebFont(mode: string) {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap';
    document.head.appendChild(link);
    const style = document.createElement('style');
    // The desktop window is software, not a page: no text selection on chrome, no bounce, fixed viewport.
    const soft = mode === 'desktop' ? 'body{overflow:hidden;user-select:none;-webkit-user-select:none;} input,textarea{user-select:text;-webkit-user-select:text;}' : '';
    style.textContent = `html,body,#root{height:100%;} body{font-family:${fontFamily};-webkit-font-smoothing:antialiased;background:${colors.bg};} *{font-family:inherit;} ::selection{background:#ffe4e6;} :focus-visible{outline:2px solid ${colors.ink};outline-offset:2px;} @media (prefers-reduced-motion: reduce){*{animation-duration:0.01ms !important;transition-duration:0.01ms !important;}} ${soft}`;
    document.head.appendChild(style);
    // Bust browser favicon cache so the new Midnight Ribbon tab icon appears immediately.
    document.querySelectorAll("link[rel*='icon']").forEach((el) => el.remove());
    const fav = document.createElement('link');
    fav.rel = 'icon';
    fav.type = 'image/png';
    fav.href = '/favicon.png?v=3';
    document.head.appendChild(fav);
  }, [mode]);
}

/** Browser website: top header, pages with a footer, bottom tabs on small screens. */
function WebShell() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}>
      <Header />
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Slot />
      </View>
      <BottomNav />
    </SafeAreaView>
  );
}

/**
 * One codebase, three interfaces:
 *  - website (browser)          -> WebShell
 *  - Android app (native)       -> MobileShell: native stack + bottom tabs
 *  - Windows software (Electron)-> DesktopShell: title bar + sidebar + status bar
 */
export default function RootLayout() {
  const mode = getMode();
  useWebFont(mode);
  // hold the splash until the display face is ready; if it cannot load (offline), carry on with the system font
  const [fontsReady, fontError] = useFonts({ BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold });
  const ready = fontsReady || !!fontError;
  useEffect(() => { if (ready) void SplashScreen.hideAsync().catch(() => undefined); }, [ready]);
  const { show, finish } = useShowOnboarding();
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <ToastProvider>
        <StatusBar style={mode === 'desktop' ? 'light' : 'dark'} />
        {show === null || !ready ? <View style={{ flex: 1, backgroundColor: colors.surface }} /> : show ? <Onboarding onDone={finish} /> : mode === 'mobile' ? <MobileShell /> : mode === 'desktop' ? <DesktopShell><Slot /></DesktopShell> : <WebShell />}
        </ToastProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
