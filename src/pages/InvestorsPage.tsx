import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Briefcase, ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useInvestorReports } from '@/hooks/useInvestorReports';
import AddInvestorDialog from '@/components/management/AddInvestorDialog';
import { PageHeader } from '@/components/velo/PageShell';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ListCard, ListCardRow } from '@/components/ui/list-card';
import { gbp } from '@/lib/gbp';
import { Badge } from '@/components/ui/badge';
import InvestorStatusAction from '@/components/investors/InvestorStatusAction';
import { investorOverview, matchesInvestorStatus, type InvestorStatusFilter } from '@/lib/investorOverview';
import { INVESTOR_MANAGER_ROLES, INVESTOR_REPORT_ROLES } from '@/lib/investorAccess';
import { portfolioTiming } from '@/lib/investorDeployment';

const PAGE_SIZE = 25;
const investorGbp = gbp;
const pct = (value: number | null) => value == null ? 'Set balance' : `${value.toFixed(2)}%`;

export default function InvestorsPage() {
  const { loading: authLoading, hasRole } = useAuth();
  const reportsQuery = useInvestorReports();
  const [params, setParams] = useSearchParams();
  const status: InvestorStatusFilter = params.get('status') === 'active' ? 'active' : params.get('status') === 'inactive' ? 'inactive' : 'all';
  const searchInput = params.get('search') ?? '';
  const search = useDebounce(searchInput, 200).trim().toLowerCase();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const setPage = (value: number) => setParams(previous => { previous.set('page', String(value)); return previous; });
  const [adding, setAdding] = useState(false);
  const queryClient = useQueryClient();
  const canManage = hasRole(...INVESTOR_MANAGER_ROLES);

  const reports = useMemo(() => (reportsQuery.data ?? []).filter((report) =>
    matchesInvestorStatus(report.isActive, status) && (!search || `${report.investor.name} ${report.investor.email}`.toLowerCase().includes(search)),
  ), [reportsQuery.data, search, status]);
  const pageCount = Math.max(1, Math.ceil(reports.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visible = reports.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const totals = investorOverview(reports);
  const funded = reports.filter(report => report.availableCash != null);
  const deployed = funded.reduce((sum, report) => sum + report.deployedCapital, 0);
  const available = funded.reduce((sum, report) => sum + report.availableCash!, 0);
  const opportunities = reports.filter(report => report.isActive && report.availableCash != null && report.availableCash > 0);
  const { holding, turnaround, annualised } = portfolioTiming(reports);
  const opening = reports.reduce((sum, report) => sum + (report.openingBalance ?? 0), 0);
  const loaded = !reportsQuery.isLoading && !reportsQuery.error && reportsQuery.data != null;
  const money = (value: number | null) => !loaded ? '—' : value == null ? '—' : investorGbp(value);
  const number = (value: number | null) => !loaded || value == null ? '—' : value.toLocaleString('en-GB', { maximumFractionDigits: 1 });
  const averagePct = (value: number | null) => !loaded || value == null ? '—' : pct(value);

  if (!authLoading && !hasRole(...INVESTOR_REPORT_ROLES)) {
    return <p className="text-sm text-muted-foreground">You do not have access to investor reports.</p>;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Investors"
        description="Opening balances, investor-owned bikes and realised or projected returns."
        actions={canManage ? <Button onClick={() => setAdding(true)}><Plus className="mr-2 h-4 w-4" />Add investor</Button> : undefined}
      />

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Investor status filter">
        {(['all', 'active', 'inactive'] as const).map(value => <Button key={value} size="sm" variant={status === value ? 'default' : 'outline'} aria-pressed={status === value} onClick={() => setParams(previous => { previous.set('status', value); previous.delete('page'); return previous; })}>{value === 'all' ? 'All' : value === 'active' ? 'Active' : 'Inactive'}</Button>)}
        <div className="relative min-w-0 w-full sm:ml-auto sm:max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search investors" className="pl-9" placeholder="Search name or email" value={searchInput} onChange={event => { setParams(previous => { previous.set('search', event.target.value); previous.delete('page'); return previous; }, { replace: true }); }} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Summary label="Investors" value={number(totals.count)} sub="Matching the selected filters" />
        <Summary label="Opening balances" value={money(opening)} />
        <Summary label="Total bikes" value={number(totals.bikes)} sub={`${totals.liveBikes} live · ${totals.legacyBikes} legacy`} />
        <Summary label="Total purchase costs" value={money(totals.purchase)} sub="Live acquisition + retained legacy purchases" />
        <Summary label="Total potential sales" value={money(totals.potentialSales)} sub={`${totals.unsoldBikes} unsold live bikes at asking price`} />
        <Summary label="Realised sale revenue" value={money(totals.saleRevenue)} sub="Live and retained legacy sales" />
        <Summary label="Avg realised ROI" value={averagePct(totals.realisedRoi.value)} sub={`${totals.realisedRoi.count} investors with valid ROI`} />
        <Summary label="Avg projected ROI" value={averagePct(totals.projectedRoi.value)} sub="Includes unsold estimates" />
        <Summary label="Avg purchase costs / investor" value={money(totals.avgPurchase)} />
        <Summary label="Avg potential sales / investor" value={money(totals.avgPotentialSales)} />
        <Summary label="Avg bikes / investor" value={number(totals.avgBikes)} />
        <Summary label="Realised investor returns" value={money(totals.realisedReturn)} />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3" aria-label="Portfolio capital deployment">
        <Summary label="Capital deployed" value={funded.length ? money(deployed) : '—'} sub={`${funded.length} investors with recorded balances; unsold acquisitions only`} />
        <Summary label="Available cash" value={funded.length ? money(available) : '—'} sub="Includes negative balances; investors without balances excluded" />
        <Summary label="Capital utilisation" value={!loaded || deployed + available <= 0 ? '—' : pct(deployed / (deployed + available) * 100)} sub="Deployed ÷ current capital for recorded balances" />
      </div>
      {canManage && loaded && <Card><CardContent className="p-4">
        <h2 className="font-semibold">Funds available for allocation</h2>
        <p className="mt-1 text-xs text-muted-foreground">Active investors with positive available cash, matching your filters. Open an investor to allocate a bike; nothing is allocated automatically.</p>
        {opportunities.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No active investors with available funds.</p> : <ul className="mt-3 space-y-2">{visible.filter(report => opportunities.includes(report)).map(report => <li key={report.investor.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"><Link className="break-words font-medium text-primary hover:underline" to={`/investors/${report.investor.user_id}`}>{report.investor.name}</Link><span className="text-sm tabular-nums">{investorGbp(report.availableCash!)} available</span></li>)}</ul>}
      </CardContent></Card>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Summary label="Avg current holding time" value={!loaded || holding == null ? '—' : `${holding.toFixed(1)} days`} sub="Dated unsold live bikes; no intake-date fallback" />
        <Summary label="Avg sold turnaround" value={!loaded || turnaround == null ? '—' : `${turnaround.toFixed(1)} days`} sub="Purchase to recorded sale; dated live bikes only" />
        <Summary label="Avg annualised bike ROI" value={averagePct(annualised)} sub="Simple equal-bike average; not compounded or guaranteed" />
      </div>
      <p className="text-xs text-muted-foreground">Annualised bike ROI uses realised investor share ÷ acquisition × 365 ÷ holding days. Missing dates, same-day sales and undated legacy bikes are excluded. Available-funds opportunities are shown for investors on the current page.</p>
      <p className="text-xs text-muted-foreground">Totals and averages cover all matching investors, not just this page. ROI is the equal-weight average of each investor’s ROI; investors without a positive opening balance are excluded. Potential sales use unsold live asking prices, with missing prices contributing no value. Purchase costs exclude preparation costs. Inactive status does not change finances or staff access.</p>

      {reportsQuery.isLoading && <p className="text-sm text-muted-foreground">Loading investor reports…</p>}
      {reportsQuery.error && <div role="alert" className="rounded-md border border-destructive/50 p-4 text-sm"><p className="text-destructive">{reportsQuery.error.message}</p><Button className="mt-3" variant="outline" size="sm" onClick={() => reportsQuery.refetch()}>Retry</Button></div>}
      {!reportsQuery.isLoading && !reportsQuery.error && reports.length === 0 && (
        <Card><CardContent className="p-8 text-center"><Briefcase className="mx-auto mb-3 h-6 w-6 text-muted-foreground" /><p className="font-medium">No investors found</p><p className="mt-1 text-sm text-muted-foreground">Add an investor, then set their opening balance and allocate a bike.</p></CardContent></Card>
      )}

      {visible.length > 0 && (
        <>
          <div className="space-y-3 md:hidden">
            {visible.map((report) => (
              <div key={report.investor.user_id}>
                <ListCard>
                  <div><Link className="font-semibold hover:underline" to={`/investors/${report.investor.user_id}`}>{report.investor.name}</Link> <Badge variant={report.isActive ? 'secondary' : 'outline'}>{report.isActive ? 'Active' : 'Inactive'}</Badge><p className="break-all text-xs text-muted-foreground">{report.investor.email}</p></div>
                  <ListCardRow label="Opening balance" value={report.openingBalance == null ? 'Not set' : investorGbp(report.openingBalance)} />
                  <ListCardRow label="Balance remaining" value={report.remainingBalance == null ? 'Not set' : investorGbp(report.remainingBalance)} />
                  <ListCardRow label="Bikes" value={`${report.activeBikes} active · ${report.soldBikes} sold`} />
                  <ListCardRow label="Bike purchase cost" value={investorGbp(report.bikeCost)} />
                  <ListCardRow label="Realised return / ROI" value={`${investorGbp(report.realisedReturn)} · ${pct(report.realisedRoi)}`} />
                  <ListCardRow label="Projected return / ROI" value={`${investorGbp(report.projectedReturn)} · ${pct(report.projectedRoi)}`} />
                  <ListCardRow label="Capital deployed / utilisation" value={`${investorGbp(report.deployedCapital)} · ${report.utilisationPct == null ? '—' : pct(report.utilisationPct)}`} />
                  <ListCardRow label="Avg holding / turnaround" value={`${report.averageHoldingDays == null ? '—' : report.averageHoldingDays.toFixed(1) + ' days'} / ${report.averageTurnaroundDays == null ? '—' : report.averageTurnaroundDays.toFixed(1) + ' days'}`} />
                  <ListCardRow label="Potential sales" value={investorGbp(report.currentAskingValue)} />
                  {canManage && <InvestorStatusAction investorId={report.investor.user_id} name={report.investor.name} isActive={report.isActive} />}
                </ListCard>
              </div>
            ))}
          </div>
          <div className="hidden rounded-md border md:block">
            <Table className="min-w-[1150px] [&_td]:whitespace-nowrap">
              <TableHeader><TableRow><TableHead>Investor</TableHead><TableHead>Opening balance</TableHead><TableHead>Remaining</TableHead><TableHead>Bikes</TableHead><TableHead>Purchase cost</TableHead><TableHead>Realised return</TableHead><TableHead>Realised ROI</TableHead><TableHead>Projected ROI</TableHead><TableHead>Potential sales</TableHead>{canManage && <TableHead>Status</TableHead>}</TableRow></TableHeader>
              <TableBody>{visible.map((report) => (
                <TableRow key={report.investor.user_id}>
                  <TableCell><Link className="font-medium hover:underline" to={`/investors/${report.investor.user_id}`}>{report.investor.name}</Link> <Badge variant={report.isActive ? 'secondary' : 'outline'}>{report.isActive ? 'Active' : 'Inactive'}</Badge><p className="text-xs text-muted-foreground">{report.investor.email}</p></TableCell>
                  <TableCell>{report.openingBalance == null ? <span className="text-muted-foreground">Not set</span> : investorGbp(report.openingBalance)}</TableCell>
                  <TableCell>{report.remainingBalance == null ? <span className="text-muted-foreground">Not set</span> : investorGbp(report.remainingBalance)}<p className="text-xs text-muted-foreground">{investorGbp(report.deployedCapital)} deployed · {report.utilisationPct == null ? '—' : pct(report.utilisationPct)}</p></TableCell>
                  <TableCell>{report.totalBikes}<p className="text-xs text-muted-foreground">{report.activeBikes} active · {report.soldBikes} sold</p></TableCell>
                  <TableCell>{investorGbp(report.bikeCost)}</TableCell>
                  <TableCell>{investorGbp(report.realisedReturn)}</TableCell>
                  <TableCell>{pct(report.realisedRoi)}</TableCell>
                  <TableCell>{pct(report.projectedRoi)}</TableCell><TableCell>{investorGbp(report.currentAskingValue)}</TableCell>{canManage && <TableCell><InvestorStatusAction investorId={report.investor.user_id} name={report.investor.name} isActive={report.isActive} /></TableCell>}
                </TableRow>
              ))}</TableBody>
            </Table>
          </div>
        </>
      )}

      {reports.length > PAGE_SIZE && <div className="flex items-center justify-between"><Button variant="outline" size="sm" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft className="mr-1 h-4 w-4" />Previous</Button><span className="text-sm text-muted-foreground">Page {currentPage} of {pageCount}</span><Button variant="outline" size="sm" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next<ChevronRight className="ml-1 h-4 w-4" /></Button></div>}

      <AddInvestorDialog open={adding} onOpenChange={setAdding} onCreated={() => { void queryClient.invalidateQueries({ queryKey: ['investor-reports'] }); }} />
    </div>
  );
}

function Summary({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>{sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}</CardContent></Card>;
}
