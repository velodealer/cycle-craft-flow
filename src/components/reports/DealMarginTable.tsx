import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Search, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useDebounce } from '@/hooks/useDebounce';
import {
  DEFAULT_DEAL_SORT,
  EMPTY_DEAL_FILTERS,
  filterDeals,
  sortDeals,
  type DealFilters,
  type DealSort,
  type DealSortKey,
} from '@/lib/dealMargin';
import type { BikeRow } from '@/lib/reportMetrics';
import { downloadCsv, money, pct } from '@/lib/reports';

interface DealColumn {
  key: DealSortKey;
  label: string;
  right?: boolean;
  value: (row: BikeRow) => string | number;
}

const COLUMNS: DealColumn[] = [
  { key: 'label', label: 'Bike', value: (row) => row.label },
  { key: 'saleDate', label: 'Sold', value: (row) => (row.saleDate ? format(new Date(row.saleDate), 'd MMM yy') : 'Not recorded') },
  { key: 'revenue', label: 'Revenue', right: true, value: (row) => money(row.revenue) },
  { key: 'purchaseCost', label: 'Buy', right: true, value: (row) => money(row.purchaseCost) },
  { key: 'prepCost', label: 'Prep', right: true, value: (row) => money(row.prepCost) },
  { key: 'logisticsCost', label: 'Logistics', right: true, value: (row) => money(row.logisticsCost) },
  { key: 'margin', label: 'Margin', right: true, value: (row) => money(row.margin) },
  { key: 'marginPct', label: 'Margin %', right: true, value: (row) => pct(row.marginPct) },
  { key: 'daysToSell', label: 'Days', right: true, value: (row) => row.daysToSell ?? 'Not recorded' },
];

const SORT_LABELS: Record<DealSortKey, { asc: string; desc: string }> = {
  label: { asc: 'Bike: A to Z', desc: 'Bike: Z to A' },
  saleDate: { asc: 'Sold: oldest first', desc: 'Sold: newest first' },
  revenue: { asc: 'Revenue: low to high', desc: 'Revenue: high to low' },
  purchaseCost: { asc: 'Buy: low to high', desc: 'Buy: high to low' },
  prepCost: { asc: 'Prep: low to high', desc: 'Prep: high to low' },
  logisticsCost: { asc: 'Logistics: low to high', desc: 'Logistics: high to low' },
  margin: { asc: 'Margin: low to high', desc: 'Margin: high to low' },
  marginPct: { asc: 'Margin %: low to high', desc: 'Margin %: high to low' },
  daysToSell: { asc: 'Days: low to high', desc: 'Days: high to low' },
};

export default function DealMarginTable({ rows }: { rows: BikeRow[] }) {
  const [search, setSearch] = useState('');
  const [sale, setSale] = useState<DealFilters['sale']>('all');
  const [outcome, setOutcome] = useState<DealFilters['outcome']>('all');
  const [sort, setSort] = useState<DealSort>(DEFAULT_DEAL_SORT);
  const query = useDebounce(search, 200);
  const filters = useMemo(() => ({ query, sale, outcome }), [query, sale, outcome]);
  const filtered = useMemo(() => filterDeals(rows, filters), [rows, filters]);
  const sorted = useMemo(() => sortDeals(filtered, sort), [filtered, sort]);
  const displayed = sorted.slice(0, 100);
  const filtersActive = Boolean(search || sale !== 'all' || outcome !== 'all');

  const changeSort = (key: DealSortKey) => {
    setSort((current) => current.key === key
      ? { key, direction: current.direction === 'desc' ? 'asc' : 'desc' }
      : { key, direction: key === 'label' ? 'asc' : 'desc' });
  };

  const clearFilters = () => {
    setSearch('');
    setSale('all');
    setOutcome('all');
  };

  const exportCsv = () => downloadCsv(
    'deals',
    COLUMNS.map((column) => column.label),
    sorted.map((row) => COLUMNS.map((column) => column.value(row))),
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_150px_150px_190px_auto]">
        <div className="relative sm:col-span-2 xl:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-9 pr-9"
            placeholder="Search bike or reference"
            aria-label="Search deals by bike or reference"
          />
          {search && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2"
              onClick={() => setSearch('')}
              aria-label="Clear deal search"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
        <Select value={sale} onValueChange={(value: DealFilters['sale']) => setSale(value)}>
          <SelectTrigger aria-label="Filter deals by sale type"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All sales</SelectItem>
            <SelectItem value="export">Export only</SelectItem>
            <SelectItem value="uk">UK sales only</SelectItem>
          </SelectContent>
        </Select>
        <Select value={outcome} onValueChange={(value: DealFilters['outcome']) => setOutcome(value)}>
          <SelectTrigger aria-label="Filter deals by outcome"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All outcomes</SelectItem>
            <SelectItem value="profit">Profit only</SelectItem>
            <SelectItem value="loss">Loss only</SelectItem>
          </SelectContent>
        </Select>
        <Select
          value={`${sort.key}:${sort.direction}`}
          onValueChange={(value) => {
            const [key, direction] = value.split(':') as [DealSortKey, DealSort['direction']];
            setSort({ key, direction });
          }}
        >
          <SelectTrigger aria-label="Sort deals">
            <ArrowUpDown className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COLUMNS.flatMap((column) => (['desc', 'asc'] as const).map((direction) => (
              <SelectItem key={`${column.key}:${direction}`} value={`${column.key}:${direction}`}>
                {SORT_LABELS[column.key][direction]}
              </SelectItem>
            )))}
          </SelectContent>
        </Select>
        {sorted.length > 0 && (
          <Button variant="outline" className="gap-2 sm:col-span-2 xl:col-span-1" onClick={exportCsv}>
            <Download className="h-4 w-4" /> CSV
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground" aria-live="polite">
        <span>{sorted.length} of {rows.length} deals</span>
        {sorted.length > 100 && <span>Showing the first 100</span>}
        {filtersActive && sorted.length > 0 && (
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={clearFilters}>Clear filters</Button>
        )}
      </div>

      {displayed.length === 0 ? (
        <div className="rounded-md border border-dashed p-6 text-center">
          <p className="text-sm font-medium">No deals match these filters</p>
          <p className="mt-1 text-sm text-muted-foreground">Try a different bike, reference, sale type or outcome.</p>
          {filtersActive && <Button variant="outline" size="sm" className="mt-4" onClick={clearFilters}>Clear filters</Button>}
        </div>
      ) : (
        <>
          <ul className="space-y-3 lg:hidden" aria-label="Sold bike deals">
            {displayed.map((row) => (
              <li key={row.id} className="rounded-lg border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="break-words font-medium">{row.label}</h3>
                    {row.reference && <p className="mt-0.5 break-words text-xs text-muted-foreground">{row.reference}</p>}
                  </div>
                  {row.isExport && <Badge variant="outline">Export · 0% sale VAT</Badge>}
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                  {COLUMNS.slice(1).map((column) => (
                    <div key={column.key} className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{column.label}</dt>
                      <dd className={`mt-0.5 break-words tabular-nums ${column.key === 'margin' && row.margin < 0 ? 'text-destructive' : ''}`}>
                        {column.value(row)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>

          <div className="relative hidden lg:block">
            <Table className="min-w-[900px]" aria-label="Deal-by-deal bike margins">
              <TableCaption className="sr-only">Sold bikes with revenue, costs, margin and days to sell. Use the column buttons to sort.</TableCaption>
              <TableHeader>
                <TableRow>
                  {COLUMNS.map((column) => (
                    <TableHead
                      key={column.key}
                      scope="col"
                      aria-sort={sort.key === column.key ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
                      className={`p-1 ${column.right ? 'text-right' : ''}`}
                    >
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className={`h-8 w-full gap-1 px-2 ${column.right ? 'justify-end' : 'justify-start'}`}
                        onClick={() => changeSort(column.key)}
                      >
                        {column.label}
                        {sort.key !== column.key && <ArrowUpDown className="h-3 w-3" />}
                        {sort.key === column.key && sort.direction === 'asc' && <ArrowUp className="h-3 w-3" />}
                        {sort.key === column.key && sort.direction === 'desc' && <ArrowDown className="h-3 w-3" />}
                      </Button>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayed.map((row) => (
                  <TableRow key={row.id}>
                    <th scope="row" className="max-w-64 p-4 text-left align-middle font-medium">
                      <span className="block break-words">{row.label}</span>
                      {row.reference && <span className="mt-0.5 block break-words text-xs font-normal text-muted-foreground">{row.reference}</span>}
                      {row.isExport && <Badge variant="outline" className="mt-2">Export · 0% sale VAT</Badge>}
                    </th>
                    {COLUMNS.slice(1).map((column) => (
                      <TableCell
                        key={column.key}
                        className={`${column.right ? 'text-right tabular-nums' : ''} ${column.key === 'margin' && row.margin < 0 ? 'text-destructive' : ''}`}
                      >
                        {column.value(row)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}
