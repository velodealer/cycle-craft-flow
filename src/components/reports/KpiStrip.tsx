import { useMemo } from 'react';
import MetricCard from './MetricCard';
import { delta, money, num, rangeLabel, type Range } from '@/lib/reports';
import { type BikeRow } from '@/lib/reportMetrics';
import { reportSummary } from '@/lib/reportSummary';
import type { ReportsData } from '@/hooks/useReportsData';

interface Props {
  rows: BikeRow[];
  data: ReportsData;
  range: Range;
  compareRange: Range | null;
}

export default function KpiStrip({ rows, range, compareRange }: Props) {
  const { current, sold } = useMemo(() => reportSummary(rows, range), [rows, range]);
  const prev = useMemo(() => compareRange ? reportSummary(rows, compareRange).sold : null, [rows, compareRange]);
  const d = (k: keyof typeof sold) => prev ? delta(sold[k], prev[k]) : null;
  const cash = (n: number | null) => n == null ? '—' : money(n);
  const days = (n: number | null) => n == null ? '—' : `${num(n, 0)} days`;

  return (
    <div className="space-y-6">
      <section aria-labelledby="current-stock-summary" className="space-y-3">
        <div><h2 id="current-stock-summary" className="text-lg font-semibold">Current stock</h2>
          <p className="text-xs text-muted-foreground">Today's unsold bikes · all workflow stages · selected filters apply</p></div>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
          <MetricCard label="Number of bikes" value={String(current.units)} />
          <MetricCard label="Owned by us" value={String(current.ownedUnits)} sub="dealership-owned bikes" />
          <MetricCard label="Purchase cost" value={money(current.purchaseCost)} sub="purchase price only" />
          <MetricCard label="Asking value" value={money(current.askingValue)} sub="total advertised value" />
          <MetricCard label="Avg projected profit" value={cash(current.avgProfit)} sub="at asking · after prep & VAT" />
          <MetricCard label="Avg purchase price" value={cash(current.avgPurchase)} sub="recorded prices only" />
          <MetricCard label="Avg asking price" value={cash(current.avgAsking)} sub="recorded prices only" />
          <MetricCard label="Avg age" value={days(current.avgAge)} sub="days since intake" />
          <MetricCard label="Avg days since purchase" value={days(current.avgPurchaseAge)} sub="recorded purchase dates only" />
        </div>
        {current.missingPurchaseDates > 0 && <p className="text-xs text-muted-foreground">{current.missingPurchaseDates} current {current.missingPurchaseDates === 1 ? 'bike' : 'bikes'} without a valid purchase date excluded from the purchase-age average.</p>}
        {current.unpriced > 0 && <p className="text-xs text-muted-foreground">{current.unpriced} bikes without asking prices excluded from asking-price and projected-profit averages.</p>}
      </section>
      <section aria-labelledby="sold-summary" className="space-y-3">
        <div><h2 id="sold-summary" className="text-lg font-semibold">Sold</h2>
          <p className="text-xs text-muted-foreground">{rangeLabel(range)} · bike sales only · selected filters apply</p></div>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
          <MetricCard label="Units sold" value={String(sold.units)} delta={d('units')} />
          <MetricCard label="Owned by us" value={String(sold.ownedUnits)} delta={d('ownedUnits')} />
          <MetricCard label="Revenue" value={money(sold.revenue)} delta={d('revenue')} sub="bike sale revenue" />
          <MetricCard label="Profit" value={money(sold.profit)} delta={d('profit')} sub="after costs & net VAT" />
          <MetricCard label="Total costs" value={money(sold.totalCost)} delta={d('totalCost')} sub="purchase, prep & logistics" />
          <MetricCard label="Avg profit / bike" value={cash(sold.avgProfit)} delta={d('avgProfit')} />
          <MetricCard label="Avg purchase price" value={cash(sold.avgPurchase)} delta={d('avgPurchase')} />
          <MetricCard label="Avg sale price" value={cash(sold.avgRevenue)} delta={d('avgRevenue')} />
          <MetricCard label="Avg cost / bike" value={cash(sold.avgCost)} delta={d('avgCost')} />
          <MetricCard label="Avg days to sell" value={days(sold.avgDaysToSell)} delta={d('avgDaysToSell')} sub="from intake to sale" invert />
          <MetricCard label="Avg purchase to sale" value={days(sold.avgPurchaseToSale)} delta={d('avgPurchaseToSale')} sub="recorded dates only" invert />
        </div>
        {sold.missingPurchaseDates > 0 && <p className="text-xs text-muted-foreground">{sold.missingPurchaseDates} sold {sold.missingPurchaseDates === 1 ? 'bike' : 'bikes'} without valid purchase-to-sale dates excluded from that average.</p>}
      </section>
    </div>
  );
}
