import { useColorScheme } from 'react-native';
import { type ThemeMode, useAppStore } from '../stores/appStore';
import { darkColors, lightColors, type ThemeColors } from './tokens';

export * from './tokens';

/**
 * Returns the color palette respecting the user's selected theme mode
 * ('light', 'dark', or 'system' following OS color scheme).
 */
export function useTheme(): {
  colors: ThemeColors;
  dark: boolean;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
} {
  const systemScheme = useColorScheme();
  const themeMode = useAppStore((s) => s.themeMode);
  const setThemeMode = useAppStore((s) => s.setThemeMode);

  const dark =
    themeMode === 'dark' ? true : themeMode === 'light' ? false : systemScheme === 'dark';

  return {
    colors: dark ? darkColors : lightColors,
    dark,
    themeMode,
    setThemeMode,
  };
}
