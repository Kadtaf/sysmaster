import { Link } from 'expo-router';
import { Body, Screen, Title } from '../components/ui';
import { useI18n } from '../i18n';

export default function NotFound() {
  const { t } = useI18n();
  return (
    <Screen>
      <Title>{t.notFound.title}</Title>
      <Body>{t.notFound.text}</Body>
      <Link href="/" accessibilityRole="link"><Body style={{ textDecorationLine: 'underline' }}>{t.notFound.home}</Body></Link>
    </Screen>
  );
}
