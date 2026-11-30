import { useMemo } from 'react';
import type { CrmDataset } from '../types/database';
import { computeKpiMetrics } from '../lib/crmLogic';

export function useKpiMetrics(dataset: CrmDataset, now: Date) {
  return useMemo(() => computeKpiMetrics(dataset, dataset.settings, now), [dataset, now]);
}
