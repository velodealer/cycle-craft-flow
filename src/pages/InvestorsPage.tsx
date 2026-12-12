import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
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
import { INVESTOR_MANAGER_ROLES, INVESTOR_REPORT_ROLES } from '@/lib/investorAccess';

const PAGE_SIZE = 25;
const investorGbp = gbp;
const pct = (value: number | null) => value == null ? 'Set balance' : `${value.toFixed(2)}%`;

export default function InvestorsPage() {
  const { loading: authLoading, hasRole } = useAuth();
  const reportsQuery = useInvestorReports();
  const [searchInput, setSearchInput] = useState('');
  const search = useDebounce(searchInput, 200).trim().toLowerCase();
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const queryClient = useQueryClient();
  const canManage = hasRole(...INVESTOR_MANAGER_ROLES);

  const reports = useMemo(() => (reportsQuery.data ?? []).filter((report) =>
    !search || `${report.investor.name} ${report.investor.email}`.toLowerCase().includes(search),
  ), [reportsQuery.data, search]);
  const pageCount = Math.max(1, Math.ceil(reports.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visible = reports.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const totals = (reportsQuery.data ?? []).reduce((sum, report) => ({
    opening: sum.opening + (report.openingBalance ?? 0),
    bikes: sum.bikes + report.totalBikes,
    cost: sum.cost + report.bikeCost,
  }), { opening: 0, bikes: 0, cost: 0 });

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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Summary label="Investors" value={String(reportsQuery.data?.length ?? 0)} />
        <Summary label="Opening balances" value={investorGbp(totals.opening)} />
        <Summary label="Investor bikes" value={String(totals.bikes)} />
        <Summary label="Bike purchase cost" value={investorGbp(totals.cost)} />
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input aria-label="Search investors" className="pl-9" placeholder="Search name or email" value={searchInput} onChange={(event) => { setSearchInput(event.target.value); setPage(1); }} />
      </div>

      {reportsQuery.isLoading && <p className="text-sm text-muted-foreground">Loading investor reports…</p>}
      {reportsQuery.error && <div role="alert" className="rounded-md border border-destructive/50 p-4 text-sm"><p className="text-destructive">{reportsQuery.error.message}</p><Button className="mt-3" variant="outline" size="sm" onClick={() => reportsQuery.refetch()}>Retry</Button></div>}
      {!reportsQuery.isLoading && !reportsQuery.error && reports.length === 0 && (
        <Card><CardContent className="p-8 text-center"><Briefcase className="mx-auto mb-3 h-6 w-6 text-muted-foreground" /><p className="font-medium">No investors found</p><p className="mt-1 text-sm text-muted-foreground">Add an investor, then set their opening balance and allocate a bike.</p></CardContent></Card>
      )}

      {visible.length > 0 && (
        <>
          <div className="space-y-3 md:hidden">
            {visible.map((report) => (
              <Link key={report.investor.user_id} to={`/investors/${report.investor.user_id}`} className="block">
                <ListCard>
                  <div><p className="font-semibold">{report.investor.name}</p><p className="break-all text-xs text-muted-foreground">{report.investor.email}</p></div>
                  <ListCardRow label="Opening balance" value={report.openingBalance == null ? 'Not set' : investorGbp(report.openingBalance)} />
                  <ListCardRow label="Balance remaining" value={report.remainingBalance == null ? 'Not set' : investorGbp(report.remainingBalance)} />
                  <ListCardRow label="Bikes" value={`${report.activeBikes} active · ${report.soldBikes} sold`} />
                  <ListCardRow label="Bike purchase cost" value={investorGbp(report.bikeCost)} />
                  <ListCardRow label="Realised return / ROI" value={`${investorGbp(report.realisedReturn)} · ${pct(report.realisedRoi)}`} />
                  <ListCardRow label="Projected return / ROI" value={`${investorGbp(report.projectedReturn)} · ${pct(report.projectedRoi)}`} />
                </ListCard>
              </Link>
            ))}
          </div>
          <div className="hidden rounded-md border md:block">
            <Table>
              <TableHeader><TableRow><TableHead>Investor</TableHead><TableHead>Opening balance</TableHead><TableHead>Remaining</TableHead><TableHead>Bikes</TableHead><TableHead>Purchase cost</TableHead><TableHead>Realised return</TableHead><TableHead>Realised ROI</TableHead><TableHead>Projected ROI</TableHead></TableRow></TableHeader>
              <TableBody>{visible.map((report) => (
                <TableRow key={report.investor.user_id}>
                  <TableCell><Link className="font-medium hover:underline" to={`/investors/${report.investor.user_id}`}>{report.investor.name}</Link><p className="text-xs text-muted-foreground">{report.investor.email}</p></TableCell>
                  <TableCell>{report.openingBalance == null ? <span className="text-muted-foreground">Not set</span> : investorGbp(report.openingBalance)}</TableCell>
                  <TableCell>{report.remainingBalance == null ? <span className="text-muted-foreground">Not set</span> : investorGbp(report.remainingBalance)}</TableCell>
                  <TableCell>{report.totalBikes}<p className="text-xs text-muted-foreground">{report.activeBikes} active · {report.soldBikes} sold</p></TableCell>
                  <TableCell>{investorGbp(report.bikeCost)}</TableCell>
                  <TableCell>{investorGbp(report.realisedReturn)}</TableCell>
                  <TableCell>{pct(report.realisedRoi)}</TableCell>
                  <TableCell>{pct(report.projectedRoi)}</TableCell>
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

function Summary({ label, value }: { label: string; value: string }) {
  return <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{value}</p></CardContent></Card>;
}
