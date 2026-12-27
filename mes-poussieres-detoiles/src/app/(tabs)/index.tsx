import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Image, Linking, View } from 'react-native';

import logo from '../../../assets/logo.png';
import { EventRow } from '@/components/events';
import { RemindersCard } from '@/components/RemindersCard';
import { SignInCard } from '@/components/SignInCard';
import { Button, Chips, List, Notice, Pending, Row, Screen, T, type IconName } from '@/components/ui';
import { backend } from '@/data';
import { localeList, useI18n } from '@/i18n';
import { contact, mapUrl, type PageId } from '@/i18n/pages';
import { useLoad } from '@/lib/useLoad';
import { useSession } from '@/session';
import { space } from '@/theme';

const pages: { id: PageId; icon: IconName }[] = [
  { id: 'projet', icon: 'school-outline' }, { id: 'nature', icon: 'leaf-outline' }, { id: 'pratique', icon: 'time-outline' },
  { id: 'inscription', icon: 'create-outline' }, { id: 'soutenir', icon: 'heart-outline' },
];

export default function Home() {
  const { s, locale, setLocale } = useI18n();
  const { account } = useSession();
  const router = useRouter();
  const accountId = account?.id;
  const { data, loaded, error, reload } = useLoad(useCallback(() => {
    void accountId; // La liste visible dépend du compte : on recharge à la connexion et à la déconnexion.
    return backend.events(new Date());
  }, [accountId]));
  const next = (data ?? []).filter((e) => !e.cancelled_at).slice(0, 3);
  const open = (url: string) => { Linking.openURL(url).catch(() => {}); };

  return (
    <Screen top gap={space.l}>
      <View style={{ alignItems: 'center', gap: space.s }}>
        <Image source={logo} style={{ height: 210, width: 183 }} resizeMode="contain" accessibilityLabel={s.appName} />
        <T kind="heading" style={{ textAlign: 'center' }}>{account ? s.home.hello(account.first_name) : s.tagline}</T>
      </View>
      {backend.demo ? <Notice text={s.common.demo} /> : null}
      {account?.status === 'active' ? <RemindersCard /> : null}

      <View style={{ gap: space.s }}>
        <T kind="heading">{s.home.next}</T>
        {!loaded || error ? <Pending error={error} onRetry={reload} /> : next.length === 0 ? <T>{s.home.noEvent}</T> : (
          <List>{next.map((e) => <EventRow key={e.id} event={e} />)}</List>
        )}
        <Button kind="plain" title={s.home.allEvents} onPress={() => router.navigate('/evenements')} />
      </View>

      {account ? null : <SignInCard title={s.home.parentSpace} text={s.home.parentSpaceText} />}

      <View style={{ gap: space.s }}>
        <T kind="heading">{s.home.discover}</T>
        <List>
          {pages.map(({ id, icon }) => (
            <Row key={id} icon={icon} title={s.pages[id].title} detail={s.pages[id].intro} onPress={() => router.push(`/page/${id}`)} />
          ))}
        </List>
      </View>

      <View style={{ gap: space.s }}>
        <T kind="heading">{s.school.contact}</T>
        <List>
          <Row icon="navigate-outline" title={s.school.directions} detail={contact.address} trailing="open-outline" onPress={() => open(mapUrl(contact.address))} />
          <Row icon="mail-outline" title={s.school.email} detail={contact.email} trailing="open-outline" onPress={() => open(`mailto:${contact.email}`)} />
          <Row icon="globe-outline" title="Site" detail="lespoussieresdetoiles.fr" trailing="open-outline" onPress={() => open(contact.website)} />
          <Row icon="logo-facebook" title="Facebook" trailing="open-outline" onPress={() => open(contact.facebook)} />
          <Row icon="logo-instagram" title="Instagram" trailing="open-outline" onPress={() => open(contact.instagram)} />
        </List>
      </View>

      <Chips label={s.account.language} options={localeList.map((l) => ({ value: l.id, label: l.label }))} value={locale} onChange={setLocale} />
    </Screen>
  );
}
