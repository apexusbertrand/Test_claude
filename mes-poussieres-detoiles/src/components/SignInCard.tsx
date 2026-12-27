import { useRouter } from 'expo-router';

import { useI18n } from '@/i18n';
import { Button, Card, T } from './ui';

/** « Se connecter » et « Demander un compte », toujours proposés aux visiteurs (PUB-06). */
export function SignInCard({ title, text }: { title: string; text: string }) {
  const { s } = useI18n();
  const router = useRouter();
  return (
    <Card>
      <T kind="heading">{title}</T>
      <T>{text}</T>
      <Button title={s.home.signIn} icon="log-in-outline" onPress={() => router.push('/connexion')} />
      <Button kind="secondary" title={s.home.askAccount} onPress={() => router.push('/demande')} />
    </Card>
  );
}
