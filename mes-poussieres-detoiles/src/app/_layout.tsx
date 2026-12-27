import { Jost_400Regular } from '@expo-google-fonts/jost/400Regular';
import { Jost_500Medium } from '@expo-google-fonts/jost/500Medium';
import { Jost_600SemiBold } from '@expo-google-fonts/jost/600SemiBold';
import { SpecialElite_400Regular } from '@expo-google-fonts/special-elite/400Regular';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { LockScreen } from '@/components/LockScreen';
import { I18nProvider, useI18n } from '@/i18n';
import { isAdmin, isTeam } from '@/lib/visibility';
import { SessionProvider, useSession } from '@/session';
import { colors, fonts } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Une notification peut ouvrir une page précise : l'accueil reste dessous pour le bouton retour.
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  const [loaded, failed] = useFonts({ Jost_400Regular, Jost_500Medium, Jost_600SemiBold, SpecialElite_400Regular });
  if (!loaded && !failed) return null;
  return (
    <I18nProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <Navigation />
      </SessionProvider>
    </I18nProvider>
  );
}

function Navigation() {
  const { ready, account, lock } = useSession();
  const { s } = useI18n();
  useEffect(() => { if (ready) SplashScreen.hide(); }, [ready]);
  if (!ready) return null;

  const active = account?.status === 'active';
  const locked = lock !== 'open';
  return (
    <View style={styles.flex}>
      {/* Verrouillé, le contenu reste en place mais les lecteurs d'écran ne le lisent pas. */}
      <View style={styles.flex} aria-hidden={locked} accessibilityElementsHidden={locked} importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'}>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.cream }, headerTintColor: colors.deep, headerShadowVisible: false,
            headerTitleStyle: { fontFamily: fonts.title, fontSize: 19 }, headerBackButtonDisplayMode: 'minimal', headerBackTitle: s.common.back,
            contentStyle: { backgroundColor: colors.cream }, title: '',
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false, title: s.appName }} />
          <Stack.Screen name="page/[id]" />
          <Stack.Screen name="evenement/[id]" />
          <Stack.Protected guard={!account}>
            <Stack.Screen name="connexion" options={{ title: s.auth.signIn }} />
            <Stack.Screen name="demande" options={{ title: s.auth.askTitle }} />
            <Stack.Screen name="code" options={{ title: s.auth.codeTitle }} />
            <Stack.Screen name="mot-de-passe" options={{ title: s.auth.resetTitle }} />
          </Stack.Protected>
          <Stack.Protected guard={!!account}>
            <Stack.Screen name="compte" options={{ title: s.account.title }} />
          </Stack.Protected>
          <Stack.Protected guard={active}>
            <Stack.Screen name="agenda" options={{ title: s.parents.agenda }} />
            <Stack.Screen name="documents/index" options={{ title: s.documents.title }} />
            <Stack.Screen name="messages/index" options={{ title: s.messages.title }} />
            <Stack.Screen name="messages/conversation" />
          </Stack.Protected>
          <Stack.Protected guard={isTeam(account)}>
            <Stack.Screen name="evenement/formulaire" />
          </Stack.Protected>
          <Stack.Protected guard={isAdmin(account)}>
            <Stack.Screen name="documents/formulaire" />
            <Stack.Screen name="gestion/demandes" options={{ title: s.admin.requests }} />
            <Stack.Screen name="gestion/demande/[id]" />
            <Stack.Screen name="gestion/familles" options={{ title: s.admin.families }} />
            <Stack.Screen name="gestion/enfant/[id]" />
            <Stack.Screen name="gestion/equipe" options={{ title: s.admin.team }} />
            <Stack.Screen name="gestion/echanges" options={{ title: s.admin.importExport }} />
            <Stack.Screen name="gestion/signalements" options={{ title: s.admin.reports }} />
            <Stack.Screen name="gestion/journal" options={{ title: s.admin.journal }} />
          </Stack.Protected>
        </Stack>
      </View>
      {locked ? <LockScreen /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1, backgroundColor: colors.cream } });
