import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { UniversalStorage } from '../utils/storage';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface ThemeColors {
  bg: string;
  card: string;
  cardAlt: string;
  border: string;
  borderSubtle: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  textFaint: string;
  accent: string;
  accentSoft: string;
  accentBorder: string;
  inputBg: string;
  inputBorder: string;
  tabBarBg: string;
  headerBg: string;
  overlay: string;
  pillBg: string;
  pillActiveBg: string;
  chartGrid: string;
  statusBarStyle: 'light' | 'dark';
}

export const LIGHT_COLORS: ThemeColors = {
  bg: '#f8fafc',
  card: '#ffffff',
  cardAlt: '#f1f5f9',
  border: '#e2e8f0',
  borderSubtle: '#f1f5f9',
  text: '#0f172a',
  textSecondary: '#334155',
  textMuted: '#64748b',
  textFaint: '#94a3b8',
  accent: '#e11d48',
  accentSoft: '#fff1f2',
  accentBorder: '#fecdd3',
  inputBg: '#f8fafc',
  inputBorder: '#cbd5e1',
  tabBarBg: '#ffffff',
  headerBg: '#ffffff',
  overlay: 'rgba(15, 23, 42, 0.58)',
  pillBg: '#e2e8f0',
  pillActiveBg: '#ffffff',
  chartGrid: '#e2e8f0',
  statusBarStyle: 'dark',
};

export const DARK_COLORS: ThemeColors = {
  bg: '#0b1120',
  card: '#111827',
  cardAlt: '#1e293b',
  border: '#1f2937',
  borderSubtle: '#1e293b',
  text: '#f8fafc',
  textSecondary: '#cbd5e1',
  textMuted: '#94a3b8',
  textFaint: '#64748b',
  accent: '#f43f5e',
  accentSoft: '#3b1220',
  accentBorder: '#881337',
  inputBg: '#1e293b',
  inputBorder: '#334155',
  tabBarBg: '#0f172a',
  headerBg: '#0f172a',
  overlay: 'rgba(0, 0, 0, 0.78)',
  pillBg: '#1e293b',
  pillActiveBg: '#334155',
  chartGrid: '#1f2937',
  statusBarStyle: 'light',
};

const THEME_STORAGE_KEY = '@cardiovitals_pro_theme_mode_v1';

interface ThemeContextType {
  mode: ThemeMode;
  isDark: boolean;
  colors: ThemeColors;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    UniversalStorage.getItem(THEME_STORAGE_KEY)
      .then((saved) => {
        if (saved === 'light' || saved === 'dark' || saved === 'system') {
          setModeState(saved);
        }
      })
      .catch(() => {});
  }, []);

  const setMode = (next: ThemeMode) => {
    setModeState(next);
    UniversalStorage.setItem(THEME_STORAGE_KEY, next).catch(() => {});
  };

  const isDark = mode === 'dark' || (mode === 'system' && systemScheme === 'dark');

  const value = useMemo<ThemeContextType>(
    () => ({
      mode,
      isDark,
      colors: isDark ? DARK_COLORS : LIGHT_COLORS,
      setMode,
    }),
    [mode, isDark]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
};
