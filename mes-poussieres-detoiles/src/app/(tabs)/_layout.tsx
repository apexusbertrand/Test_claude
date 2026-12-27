import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/ui';
import { useI18n } from '@/i18n';
import { isAdmin } from '@/lib/visibility';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';

const icon = (name: IconName, active: IconName) => function TabIcon({ color, focused }: { color: unknown; focused: boolean }) {
  return <Icon name={focused ? active : name} size={24} color={String(color)} />;
};

export default function TabsLayout() {
  const { s } = useI18n();
  const { account } = useSession();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.deep, tabBarInactiveTintColor: colors.soft,
        tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.line, height: 60 + insets.bottom, paddingTop: 4 },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
        tabBarLabelPosition: 'below-icon',
        sceneStyle: { backgroundColor: colors.cream },
      }}
    >
      <Tabs.Screen name="index" options={{ title: s.tabs.home, tabBarIcon: icon('home-outline', 'home') }} />
      <Tabs.Screen name="evenements" options={{ title: s.tabs.events, tabBarIcon: icon('calendar-outline', 'calendar') }} />
      <Tabs.Screen name="equipe" options={{ title: s.tabs.team, tabBarIcon: icon('people-outline', 'people') }} />
      <Tabs.Screen name="parents" options={{ title: s.tabs.parents, tabBarIcon: icon(account ? 'person-circle-outline' : 'lock-closed-outline', account ? 'person-circle' : 'lock-closed') }} />
      <Tabs.Protected guard={isAdmin(account)}>
        <Tabs.Screen name="gestion" options={{ title: s.tabs.admin, tabBarIcon: icon('settings-outline', 'settings') }} />
      </Tabs.Protected>
    </Tabs>
  );
}
