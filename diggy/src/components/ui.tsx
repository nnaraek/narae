import React from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { useTheme, type Theme } from '@/theme';

export function Screen({ children, scroll = true, pad = true }: { children: React.ReactNode; scroll?: boolean; pad?: boolean }) {
  const t = useTheme();
  const inner = scroll
    ? <ScrollView contentContainerStyle={{ padding: pad ? 16 : 0, gap: 12, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
    : <View style={{ flex: 1, padding: pad ? 16 : 0, gap: 12 }}>{children}</View>;
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: t.bg }}>{inner}</SafeAreaView>;
}

export function T({ children, size = 15, color, bold, style, numberOfLines }: {
  children: React.ReactNode; size?: number; color?: keyof Theme; bold?: boolean; style?: object; numberOfLines?: number;
}) {
  const t = useTheme();
  return <Text numberOfLines={numberOfLines} style={[{ fontSize: size, color: color ? (t[color] as string) : t.text, fontWeight: bold ? '700' : '400' }, style]}>{children}</Text>;
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.card, borderColor: t.line, borderWidth: 1, borderRadius: 16, padding: 14, gap: 8 }, style]}>{children}</View>;
}

export function Button({ label, onPress, kind = 'primary', small, disabled, testID }: {
  label: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; small?: boolean; disabled?: boolean; testID?: string;
}) {
  const t = useTheme();
  const bg = kind === 'primary' ? t.accent : 'transparent';
  const fg = kind === 'primary' ? t.onAccent : kind === 'danger' ? t.bad : t.text;
  const border = kind === 'primary' ? t.accent : kind === 'danger' ? t.bad : t.line;
  return (
    <Pressable testID={testID} accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({ backgroundColor: bg, borderColor: border, borderWidth: 1, borderRadius: 12, paddingVertical: small ? 8 : 13, paddingHorizontal: small ? 12 : 16, alignItems: 'center', opacity: disabled ? 0.5 : pressed ? 0.8 : 1 })}>
      <Text style={{ color: fg, fontWeight: '700', fontSize: small ? 13 : 15 }}>{label}</Text>
    </Pressable>
  );
}

export function Badge({ label, tone }: { label: string; tone: 'ok' | 'warn' | 'bad' | 'accent' | 'muted' }) {
  const t = useTheme();
  const c = t[tone] as string;
  return <View style={{ borderColor: c, borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 }}><Text style={{ color: c, fontSize: 12, fontWeight: '700' }}>{label}</Text></View>;
}

export function Field({ label, ...p }: TextInputProps & { label: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: t.muted, fontSize: 13 }}>{label}</Text>
      <TextInput placeholderTextColor={t.muted} autoCapitalize="none" autoCorrect={false}
        {...p}
        style={[{ backgroundColor: t.input, borderColor: t.line, borderWidth: 1, borderRadius: 12, color: t.text, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15 }, p.multiline ? { minHeight: 110, textAlignVertical: 'top' } : null, p.style]} />
    </View>
  );
}

export function SwitchRow({ label, sub, value, onValueChange, testID }: { label: string; sub?: string; value: boolean; onValueChange: (v: boolean) => void; testID?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}><T bold>{label}</T>{sub ? <T size={12} color="muted">{sub}</T> : null}</View>
      <Switch testID={testID} value={value} onValueChange={onValueChange} trackColor={{ true: t.accent, false: t.line }} />
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, style]}>{children}</View>;
}

export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? t.accent : t.line, backgroundColor: on ? t.accent : 'transparent', paddingHorizontal: 12, paddingVertical: 6 }}>
      <Text style={{ color: on ? t.onAccent : t.muted, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export function Mole({ size = 68 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Ellipse cx="32" cy="35" rx="19" ry="17" fill="#6b7280" />
      <Ellipse cx="32" cy="41" rx="10.5" ry="8.5" fill="#f4b6c2" />
      <Ellipse cx="32" cy="44.3" rx="4.4" ry="3" fill="#e0587c" />
      <Circle cx="24.5" cy="30.5" r="1.9" fill="#111827" />
      <Circle cx="39.5" cy="30.5" r="1.9" fill="#111827" />
      <Path d="M3 62c3-10 14-14 29-14s26 4 29 14Z" fill="#5d4037" />
      <Ellipse cx="13.5" cy="51" rx="8" ry="4.8" fill="#f4b6c2" />
      <Ellipse cx="50.5" cy="51" rx="8" ry="4.8" fill="#f4b6c2" />
      <Path d="M8 48.4l-1.6-3.6M12.5 47.4l-.4-3.9M17 48l1.3-3.6M47 48l-1.3-3.6M51.5 47.4l.4-3.9M56 48.4l1.6-3.6" stroke="#fff7ed" strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function TabIcon({ name, color, size = 24 }: { name: 'key' | 'note' | 'cal' | 'cog'; color: string; size?: number }) {
  const p = { stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'key' && <><Circle cx="8" cy="15" r="4" {...p} /><Path d="M11 12l9-9M16 7l3 3M14 9l2 2" {...p} /></>}
      {name === 'note' && <><Rect x="4" y="3" width="16" height="18" rx="2" {...p} /><Path d="M8 8h8M8 12h8M8 16h5" {...p} /></>}
      {name === 'cog' && <><Circle cx="12" cy="12" r="3" {...p} /><Path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" {...p} /></>}
      {name === 'cal' && <><Rect x="3" y="5" width="18" height="16" rx="2" {...p} /><Path d="M3 10h18M8 3v4M16 3v4" {...p} /></>}
    </Svg>
  );
}

export const s = StyleSheet.create({ flex: { flex: 1 } });
