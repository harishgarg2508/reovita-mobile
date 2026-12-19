import { useInfiniteQuery } from '@tanstack/react-query';

import { api, queryKeys } from '@shared/api';

export type ReportType = 'blood_report' | 'prescription' | 'scan' | 'other';

export interface ReportListItem {
  id: string;
  created_at: string;
  report_type?: ReportType;
  /** The name the person gave when the type is other. */
  type_label?: string | null;
}

// The label shown for each report type. Kept in the app, not sent by the server.
export const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  blood_report: 'Lab report',
  prescription: 'Prescription',
  scan: 'Scan or imaging',
  other: 'Other document',
};

// The words shown for a report in a list: its type, or the name given for "other".
export function reportTypeLabel(item: Pick<ReportListItem, 'report_type' | 'type_label'>): string {
  if (item.report_type === 'other') return item.type_label?.trim() || REPORT_TYPE_LABELS.other;
  return REPORT_TYPE_LABELS[item.report_type ?? 'blood_report'];
}

// Only a lab report is read as lab results and reviewed. The other types are summarised, so they open on their summary.
export const isDocumentReport = (item: Pick<ReportListItem, 'report_type'>): boolean =>
  item.report_type !== undefined && item.report_type !== 'blood_report';

export interface ReportListPage {
  page: number;
  limit: number;
  has_more: boolean;
  items: ReportListItem[];
}

// GET /v1/health/reports: 10 reports per page. Only id and created_at are returned.
export async function fetchReportListPage(page: number, limit = 10): Promise<ReportListPage> {
  const { data } = await api.get<ReportListPage>('/v1/health/reports', { params: { page, limit } });
  return data;
}

// The signed-in subject's reports, loaded page by page. pageSize sets how many come per page; the cache key includes it, so
// two screens with different sizes do not share pages. Invalidating queryKeys.report.list() refreshes every size.
export function useReportList(pageSize = 10) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.report.list(), pageSize] as const,
    queryFn: ({ pageParam }) => fetchReportListPage(pageParam, pageSize),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => (lastPage.has_more ? lastPage.page + 1 : undefined),
  });
}
