import { Construction } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card, Empty, PageHeader } from '@/components/ui';

export function Placeholder({ title }: { title: string }) {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t(title)} />
      <Card>
        <Empty icon={<Construction className="size-8" />}>…</Empty>
      </Card>
    </>
  );
}
