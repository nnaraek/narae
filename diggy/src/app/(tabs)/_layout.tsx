import { Tabs } from 'expo-router';
import { TabIcon } from '@/components/ui';
import { useTheme } from '@/theme';

export default function TabsLayout() {
  const t = useTheme();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: t.accent, tabBarInactiveTintColor: t.muted,
      tabBarStyle: { backgroundColor: t.card, borderTopColor: t.line } }}>
      <Tabs.Screen name="index" options={{ title: '비밀번호', tabBarIcon: ({ color }) => <TabIcon name="key" color={color as string} /> }} />
      <Tabs.Screen name="memos" options={{ title: '메모', tabBarIcon: ({ color }) => <TabIcon name="note" color={color as string} /> }} />
      <Tabs.Screen name="calendar" options={{ title: '캘린더', tabBarIcon: ({ color }) => <TabIcon name="cal" color={color as string} /> }} />
      <Tabs.Screen name="settings" options={{ title: '설정', tabBarIcon: ({ color }) => <TabIcon name="cog" color={color as string} /> }} />
    </Tabs>
  );
}
