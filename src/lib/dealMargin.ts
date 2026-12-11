import type { BikeRow } from './reportMetrics';

export type DealSaleFilter = 'all' | 'export' | 'uk';
export type DealOutcomeFilter = 'all' | 'profit' | 'loss';
export type DealSortKey =
  | 'label'
  | 'saleDate'
  | 'revenue'
  | 'purchaseCost'
  | 'prepCost'
  | 'logisticsCost'
  | 'margin'
  | 'marginPct'
  | 'daysToSell';

export interface DealFilters {
  query: string;
  sale: DealSaleFilter;
  outcome: DealOutcomeFilter;
}

export interface DealSort {
  key: DealSortKey;
  direction: 'asc' | 'desc';
}

export const EMPTY_DEAL_FILTERS: DealFilters = { query: '', sale: 'all', outcome: 'all' };
export const DEFAULT_DEAL_SORT: DealSort = { key: 'saleDate', direction: 'desc' };

export function filterDeals(rows: BikeRow[], filters: DealFilters): BikeRow[] {
  const query = filters.query.trim().toLocaleLowerCase('en-GB');
  return rows.filter((row) => {
    const searchable = `${row.label} ${row.reference} ${row.brand} ${row.model}`.toLocaleLowerCase('en-GB');
    return (!query || searchable.includes(query))
      && (filters.sale === 'all' || (filters.sale === 'export' ? row.isExport : !row.isExport))
      && (filters.outcome === 'all' || (filters.outcome === 'profit' ? row.margin > 0 : row.margin < 0));
  });
}

function sortValue(row: BikeRow, key: DealSortKey): string | number | null {
  if (key === 'label') return row.label;
  if (key === 'saleDate') return row.saleDate;
  return row[key];
}

export function sortDeals(rows: BikeRow[], sort: DealSort): BikeRow[] {
  const direction = sort.direction === 'asc' ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const av = sortValue(a.row, sort.key);
      const bv = sortValue(b.row, sort.key);
      if (av == null || av === '') return bv == null || bv === '' ? a.index - b.index : 1;
      if (bv == null || bv === '') return -1;
      if (av === bv) return a.index - b.index;
      if (typeof av === 'string' || typeof bv === 'string') {
        return String(av).localeCompare(String(bv), 'en-GB', { numeric: true }) * direction;
      }
      return (av < bv ? -1 : 1) * direction;
    })
    .map(({ row }) => row);
}
