import { ref, computed } from 'vue';
import { formatRangeLabel } from '@/utils/periodRange';

// State shared by the monitoring pages: report by quarter (default) or by a From / To date range.
// dateRange / selectedYearName are the existing quarter and year labels of the page.
export const usePeriodSelection = (dateRange, selectedYearName) => {
  const periodMode = ref('quarter'); // 'quarter' | 'range'
  const fromDate = ref('');
  const toDate = ref('');

  // Text for "For the Period Covered ..."
  const periodLabel = computed(() =>
    periodMode.value === 'range' ? formatRangeLabel(fromDate.value, toDate.value) : dateRange.value
  );
  // The year is only shown for quarters; a date range already has its own years
  const periodYearLabel = computed(() => (periodMode.value === 'range' ? '' : selectedYearName.value));
  // { from, to } for a custom range, or null when reporting by quarter
  const customRange = () =>
    periodMode.value === 'range' ? { from: fromDate.value, to: toDate.value } : null;

  return { periodMode, fromDate, toDate, periodLabel, periodYearLabel, customRange };
};
