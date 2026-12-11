import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import LockScreen from '@/components/lock-screen';
import { SessionProvider, useSession } from '@/state/session';
import { useTheme } from '@/theme';

function Gate() {
  const { status, touch } = useSession();
  const t = useTheme();
  if (status === 'loading') return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  if (status !== 'open') return <LockScreen />;
  return (
    <View style={{ flex: 1 }} onTouchStart={touch}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="change/[id]" options={{ presentation: 'modal' }} />
      </Stack>
    </View>
  );
}

export default function Root() {
  const t = useTheme();
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style={t.mode === 'dark' ? 'light' : 'dark'} />
        <Gate />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
