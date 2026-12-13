import type { InvestorSummary } from '@/lib/investorMetrics';
import { gbp } from '@/lib/gbp';
import { Card, CardContent } from '@/components/ui/card';

export default function InvestorPerformance({ report, loading = false }: { report: InvestorSummary; loading?: boolean }) {
  const days = (v: number | null) => v == null ? '—' : `${v.toFixed(1)} days`;
  const pct = (v: number | null) => v == null ? '—' : `${v.toFixed(2)}%`;
  const items = [
    ['Capital deployed', gbp(report.deployedCapital), 'Unsold bike acquisition costs only'],
    ['Available cash', report.availableCash == null ? 'Not recorded' : gbp(report.availableCash), 'After realised returns, adjustments and payouts'],
    ['Capital utilisation', pct(report.utilisationPct), 'Deployed ÷ current capital; may exceed 100%'],
    ['Avg current holding time', days(report.averageHoldingDays), `${report.datedActiveCount} unsold bikes with valid purchase dates`],
    ['Avg sold turnaround', days(report.averageTurnaroundDays), `${report.datedSoldCount} live sales with valid purchase and sale dates`],
    ['Avg annualised bike ROI', pct(report.averageAnnualisedRoi), `${report.annualisedCount} dated live sales; simple estimate`],
  ];
  return <section aria-label="Holding time and capital deployment" className="space-y-2">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{items.map(([label, value, sub]) => <Card key={label}><CardContent className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 break-words text-xl font-semibold tabular-nums">{loading ? '…' : value}</p><p className="mt-1 text-xs text-muted-foreground">{sub}</p></CardContent></Card>)}</div>
    <p className="text-xs text-muted-foreground">Annualised bike ROI = realised investor profit share ÷ acquisition cost × 365 ÷ holding days, averaged equally across eligible bikes. Not compounded or guaranteed; it differs from ROI on opening funds. Missing dates, same-day sales and undated legacy investments are excluded. No intake dates are substituted.</p>
  </section>;
}