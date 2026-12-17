import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useReportState } from '@entities/report';
import { usePalette } from '@shared/ui/theme';

import { ReportReviewScreen } from './report-review-screen';

// Opening a report: wait for its state, then go to the screen that matches it. The interpretation is shown once the
// report is done or being written; every other state goes to the review. review=true skips the check (used when the
// interpretation sent the person back here).
export function ReportOpenScreen({ reportId, review = false }: { reportId: string; review?: boolean }) {
  const p = usePalette();
  const router = useRouter();
  const state = useReportState(reportId, null);
  const status = state.data?.status;
  const toInterpretation = !review && (status === 'DONE' || status === 'INTERPRETING');

  useEffect(() => {
    if (toInterpretation) router.replace({ pathname: '/(app)/reports/interpretation/[id]', params: { id: reportId } });
  }, [toInterpretation, reportId, router]);

  if (!review && (state.isPending || toInterpretation)) {
    return (
      <View style={{ flex: 1, backgroundColor: p.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={p.accent} size="large" />
      </View>
    );
  }
  return <ReportReviewScreen reportId={reportId} />;
}
