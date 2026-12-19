import { useLocalSearchParams } from 'expo-router';

import { ReportOpenScreen } from '@features/report-confirm';

export default function ReportRoute() {
  const { id, review } = useLocalSearchParams<{ id: string; review?: string }>();
  return <ReportOpenScreen reportId={id} review={review === 'true'} />;
}
