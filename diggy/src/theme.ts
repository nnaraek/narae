import { useColorScheme } from 'react-native';

export const dark = {
  bg: '#0f172a', card: '#1e293b', line: '#334155', text: '#e2e8f0', muted: '#94a3b8',
  input: '#0b1220', accent: '#38bdf8', onAccent: '#06202e', ok: '#4ade80', warn: '#fbbf24', bad: '#f87171',
  mode: 'dark' as 'dark' | 'light',
};
export type Theme = typeof dark;
export const light: Theme = {
  bg: '#f8fafc', card: '#ffffff', line: '#e2e8f0', text: '#0f172a', muted: '#64748b',
  input: '#ffffff', accent: '#0369a1', onAccent: '#ffffff', ok: '#15803d', warn: '#b45309', bad: '#b91c1c',
  mode: 'light',
};
export const useTheme = (): Theme => (useColorScheme() === 'light' ? light : dark);
