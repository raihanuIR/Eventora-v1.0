export const colors = {
  bg: '#f7f5f2', // warm paper
  surface: '#ffffff',
  surfaceAlt: '#efece7',
  border: '#e6e1da',
  text: '#0f0d14',
  textSoft: '#3d3946',
  muted: '#6a6571',

  ink: '#0f0d14', // dark surfaces: hero, ticket stub, gate mode
  inkSoft: '#1c1824', // cards on dark surfaces
  gold: '#f2b84b', // featured, VIP, highlights on dark
  primary: '#e11d48',
  primaryDark: '#be123c',
  primarySoft: '#ffe4e6',
  accent: '#f43f5e',

  success: '#12a150',
  successSoft: '#dcfce7',
  warning: '#b45309',
  warningSoft: '#fef3c7',
  danger: '#dc2626',
  dangerSoft: '#fee2e2',

  // legacy aliases
  panel: '#ffffff',
  panelAlt: '#efece7',
};

/** Dark surfaces (home hero, staff gate, full-screen QR, live Q&A). Same keys as `colors`; there is no app-wide dark mode. */
export const darkTheme = {
  ...colors,
  bg: '#0f0d14',
  surface: '#1c1824',
  surfaceAlt: '#272232',
  border: '#332e3f',
  text: '#ffffff',
  textSoft: '#d9d6e0',
  muted: '#a59fb0',
};


/** Type scale (px) and weights. 800 is reserved for big stat numbers; everything else uses these. */
export const type = { pageTitle: 28, sectionTitle: 18, body: 15, caption: 13 } as const;
export const weight = { title: '700', card: '600', label: '500', body: '400', stat: '800' } as const;

export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 };
/** Durations in ms. Use these everywhere; no ad hoc values. */
export const motion = { fast: 150, base: 250, slow: 400, ease: [0.2, 0.8, 0.2, 1] as const };

/** Display face for titles, big dates and hero numbers (loaded in the root layout). UI text stays Inter. */
export const font = {
  display: 'BricolageGrotesque_700Bold',
  displayMedium: 'BricolageGrotesque_600SemiBold',
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 };

export const shadow = {
  card: {
    shadowColor: '#0b1020',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  lift: {
    shadowColor: '#0b1020',
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
};

/** Seat tier colours (available seats are coloured by tier). */
export const tierColor: Record<string, string> = {
  VIP: '#f5a524',
  PREMIUM: '#ec4899',
  REGULAR: '#14b8a6',
};
export const tierColorFor = (type: string) => tierColor[type] ?? '#64748b';

export const seatState = {
  HELD: '#fcd34d',
  BOOKED: '#d5dae5',
  SELECTED: '#0f0d14',
};

export const CATEGORIES = ['Concert', 'Tech', 'Sports', 'Theatre', 'Comedy', 'Festival', 'Other'] as const;

type FeatherName = 'music' | 'cpu' | 'award' | 'film' | 'smile' | 'sun' | 'tag';
const categoryStyle: Record<string, { colors: [string, string]; icon: FeatherName }> = {
  Concert: { colors: ['#7c3aed', '#ec4899'], icon: 'music' },
  Tech: { colors: ['#0ea5e9', '#6366f1'], icon: 'cpu' },
  Sports: { colors: ['#16a34a', '#0ea5e9'], icon: 'award' },
  Theatre: { colors: ['#be123c', '#7c2d12'], icon: 'film' },
  Comedy: { colors: ['#f59e0b', '#ef4444'], icon: 'smile' },
  Festival: { colors: ['#f97316', '#db2777'], icon: 'sun' },
  Other: { colors: ['#475569', '#1e293b'], icon: 'tag' },
};
export const categoryLook = (c?: string | null) => categoryStyle[c ?? 'Other'] ?? categoryStyle.Other;

export const BREAKPOINT = { tablet: 700, desktop: 1000 };

/** Inter on web (loaded in the root layout); system font elsewhere. */
export const fontFamily = 'Inter, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

/**
 * "Glass Signal" — the dark glass + violet→cyan gradient world for the public
 * marketing surfaces (index/about/how-it-works) and the desktop start hub.
 * Scoped to those surfaces only; the rest of the app keeps the paper/ink theme above.
 */
export const glass = {
  bg: '#060509',
  bgRaised: '#0D0B14',
  panel: 'rgba(255,255,255,0.06)',
  panelBorder: 'rgba(255,255,255,0.12)',
  panelHover: 'rgba(255,255,255,0.09)',
  text: '#F5F3FF',
  textSoft: 'rgba(245,243,255,0.72)',
  muted: 'rgba(245,243,255,0.52)',
  // No violet/lavender per the design-taste-frontend skill's house rules: cyan + hot magenta carries the accent instead.
  gradient: ['#FF2E88', '#22D3EE'] as const,
  gradientBold: ['#FF2E88', '#FFB020', '#22D3EE'] as const,
  gradientSoft: ['rgba(255,46,136,0.25)', 'rgba(34,211,238,0.25)'] as const,
  violet: '#22D3EE',
  cyan: '#22D3EE',
  magenta: '#FF2E88',
  glow: 'rgba(255,46,136,0.5)',
};
export const glassRadius = { md: 16, lg: 20, xl: 28 };

/** Tokens for the Windows software UI (Graphite & Coral: matte zinc-black chrome, clean light workspace). */
export const desk = {
  titlebar: '#0f0f12',
  sidebar: '#151519',
  sidebarHover: '#1f1f26',
  sidebarActive: '#2b181f',
  sidebarText: '#a1a1aa',
  sidebarMuted: '#71717a',
  chromeBorder: '#25252b',
  chromeInput: '#1e1e24',
  chromeInputHover: '#27272f',
  workspace: '#f7f5f2',
  pane: '#ffffff',
  line: '#e6e1da',
  statusbar: '#0f0f12',
  titlebarHeight: 52,
  sidebarWidth: 244,
  sidebarCollapsed: 64,
};
