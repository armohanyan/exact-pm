import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';

export function OrgSettingsPage() {
  const { t } = useTranslation();
  return <PageHeader title={t('menu.orgSettings')} />;
}
