import { useWindowDimensions } from 'react-native';
import { BREAKPOINT } from '../lib/theme';

/** phone < 700 <= tablet < 1000 <= desktop */
export function useBreakpoint() {
  const { width } = useWindowDimensions();
  return {
    width,
    isPhone: width < BREAKPOINT.tablet,
    isTablet: width >= BREAKPOINT.tablet && width < BREAKPOINT.desktop,
    isDesktop: width >= BREAKPOINT.desktop,
    /** event-card grid columns */
    columns: width < BREAKPOINT.tablet ? 1 : width < BREAKPOINT.desktop ? 2 : 3,
  };
}
