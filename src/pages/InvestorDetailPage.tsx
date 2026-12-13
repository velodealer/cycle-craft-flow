import InvestorPerformance from '@/components/investors/InvestorPerformance';
import { investmentHolding } from '@/lib/investorDeployment';
import InvestorStatusAction from '@/components/investors/InvestorStatusAction';
import InvestorAllocationActions from '@/components/investors/InvestorAllocationActions';
import InvestorPayouts from '@/components/investors/InvestorPayouts';
import LegacyInvestments from '@/components/investors/LegacyInvestments';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Bike, Pencil, Plus } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useInvestorReports } from '@/hooks/useInvestorReports';
import StartingBalanceDialog from '@/components/investors/StartingBalanceDialog';
import AllocateBikeDialog from '@/components/investors/AllocateBikeDialog';
import { PageHeader } from '@/components/velo/PageShell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ListCard, ListCardRow } from '@/components/ui/list-card';
import { gbp as investorGbp } from '@/lib/gbp';
import { INVESTOR_MANAGER_ROLES } from '@/lib/investorAccess';
import BikeThumbnail from '@/components/bike/BikeThumbnail';

const pct = (value: number | null) => value == null ? '—' : `${value.toFixed(2)}%`;

export default function InvestorDetailPage() {
  const { id = '' } = useParams();
  const { hasRole } = useAuth();
  const reportsQuery = useInvestorReports();
  const [editingBalance, setEditingBalance] = useState(false);
  const [allocating, setAllocating] = useState(false);
  const canManage = hasRole(...INVESTOR_MANAGER_ROLES);
  const report = reportsQuery.data?.find((item) => item.investor.user_id === id);

  if (reportsQuery.isLoading) return <p className="text-sm text-muted-foreground">Loading investor report…</p>;
  if (reportsQuery.error) return <div role="alert" className="rounded-md border border-destructive/50 p-4 text-sm"><p className="text-destructive">{reportsQuery.error.message}</p><Button className="mt-3" variant="outline" size="sm" onClick={() => reportsQuery.refetch()}>Retry</Button></div>;
  if (!report) return <div><p>Investor not found or you do not have access.</p><Button asChild variant="outline" className="mt-4"><Link to="/investors">Back to investors</Link></Button></div>;

  return (
    <div className="space-y-5">
      <Button asChild variant="ghost" size="sm" className="w-fit"><Link to="/investors"><ArrowLeft className="mr-2 h-4 w-4" />Investors</Link></Button>
      <PageHeader
        title={report.investor.name}
        description={report.investor.email}
        actions={canManage ? <><InvestorStatusAction investorId={id} name={report.investor.name} isActive={report.isActive} /><Button variant="outline" onClick={() => setEditingBalance(true)}><Pencil className="mr-2 h-4 w-4" />{report.account ? 'Edit opening balance' : 'Set opening balance'}</Button><Button onClick={() => setAllocating(true)}><Plus className="mr-2 h-4 w-4" />Allocate bike</Button></> : undefined}
      />

      <Badge variant={report.isActive ? 'secondary' : 'outline'}>{report.isActive ? 'Active investor' : 'Inactive investor'}</Badge>

      {report.openingBalance == null && <div className="rounded-md border bg-muted/30 p-4 text-sm"><p className="font-medium">Opening balance not set</p><p className="mt-1 text-muted-foreground">Set the original cash contribution to calculate realised and projected ROI.</p></div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Opening balance" value={report.openingBalance == null ? 'Not set' : investorGbp(report.openingBalance)} />
        <Stat label="Balance remaining" value={report.remainingBalance == null ? 'Not set' : investorGbp(report.remainingBalance)} sub="Capital + realised returns − payouts − unsold purchases" />
        <Stat label="Bike purchase cost" value={investorGbp(report.bikeCost)} sub={`${report.totalBikes} bikes · ${investorGbp(report.totalCost)} total costs`} />
        <Stat label="Realised return" value={investorGbp(report.realisedReturn)} sub={`${investorGbp(report.saleRevenue)} sale revenue`} />
        <Stat label="Realised ROI" value={pct(report.realisedRoi)} sub="Completed sales ÷ opening balance" />
        <Stat label="Projected total return" value={investorGbp(report.projectedReturn)} sub="Realised plus unsold estimates" />
        <Stat label="Projected ROI" value={pct(report.projectedRoi)} sub="Includes current asking prices" />
        <Stat label="Unsold asking value" value={investorGbp(report.currentAskingValue)} sub={`${report.activeBikes} active bikes`} />
        <Stat label="Bikes" value={String(report.totalBikes)} sub={`${report.activeBikes} active · ${report.soldBikes} sold`} />
      </div>

      <p className="text-xs text-muted-foreground">ROI is the investor's share of positive net profit divided by opening balance. Projected figures use current asking prices and are not guaranteed. Live sale values come from the bike record; legacy returns use the imported figures.</p>

      <InvestorPerformance report={report} />

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Bike className="h-4 w-4" />Investor bikes</CardTitle></CardHeader>
        <CardContent>
          {report.metrics.length === 0 ? <div className="py-6 text-center"><p className="text-sm text-muted-foreground">No bikes allocated yet.</p>{canManage && <Button className="mt-3" variant="outline" onClick={() => setAllocating(true)}>Allocate the first bike</Button>}</div> : (
            <>
              <div className="space-y-3 lg:hidden">{report.metrics.map((metric) => (
                <div key={metric.bike.id}><ListCard>
                  <div className="flex items-start gap-2"><BikeThumbnail photos={metric.bike.photos} listingPhotos={metric.bike.listing_photos} alt={`${metric.bike.make} ${metric.bike.model}`} className="h-14 w-14" /><div className="min-w-0 flex-1"><Link to={`/bikes/${metric.bike.id}`} className="font-semibold hover:underline">{metric.bike.make} {metric.bike.model}</Link><p className="text-xs text-muted-foreground">{metric.bike.reference ?? 'No bike ID'}</p><Badge variant="outline">{metric.bike.status.replace(/_/g, ' ')}</Badge></div></div>
                  <ListCardRow label={metric.isSold ? 'Sale price' : 'Asking price'} value={investorGbp(metric.revenue)} />
                  <ListCardRow label="Holding time" value={investmentHolding(metric).label} />
                  <ListCardRow label="Total costs" value={investorGbp(metric.totalCost)} />
                  <ListCardRow label="Net profit" value={investorGbp(metric.netProfit)} />
                  <ListCardRow label={`Investor share (${metric.sharePct}%)`} value={`${investorGbp(metric.investorReturn)} ${metric.isSold ? 'realised' : 'estimated'}`} />
                  {canManage && <InvestorAllocationActions metric={metric} investorId={id} />}
                </ListCard></div>
              ))}</div>
              <div className="hidden lg:block"><Table>
                <TableHeader><TableRow><TableHead>Bike</TableHead><TableHead>Stage</TableHead><TableHead>Acquisition</TableHead><TableHead>Total costs</TableHead><TableHead>Sale / asking</TableHead><TableHead>Net profit</TableHead><TableHead>Investor return</TableHead>{canManage && <TableHead>Actions</TableHead>}</TableRow></TableHeader>
                <TableBody>{report.metrics.map((metric) => <TableRow key={metric.bike.id}>
                  <TableCell><div className="flex items-center gap-3"><BikeThumbnail photos={metric.bike.photos} listingPhotos={metric.bike.listing_photos} alt={`${metric.bike.make} ${metric.bike.model}`} className="h-12 w-12" /><div><Link className="font-medium hover:underline" to={`/bikes/${metric.bike.id}`}>{metric.bike.make} {metric.bike.model}</Link><p className="text-xs text-muted-foreground">{metric.bike.reference ?? 'No bike ID'}</p></div></div></TableCell>
                  <TableCell><Badge variant="outline">{metric.bike.status.replace(/_/g, ' ')}</Badge><p className="mt-1 text-xs text-muted-foreground">{investmentHolding(metric).label}</p></TableCell>
                  <TableCell>{investorGbp(metric.acquisition)}</TableCell><TableCell>{investorGbp(metric.totalCost)}</TableCell><TableCell>{investorGbp(metric.revenue)}</TableCell>
                  <TableCell className={metric.netProfit < 0 ? 'text-destructive' : ''}>{investorGbp(metric.netProfit)}</TableCell>
                  <TableCell>{investorGbp(metric.investorReturn)}<p className="text-xs text-muted-foreground">{metric.sharePct}% · {metric.isSold ? 'realised' : 'estimated'}</p></TableCell>
                  {canManage && <TableCell><InvestorAllocationActions metric={metric} investorId={id} /></TableCell>}
                </TableRow>)}</TableBody>
              </Table></div>
            </>
          )}
        </CardContent>
      </Card>

      <InvestorPayouts investorId={id} payouts={report.payouts} remainingBalance={report.remainingBalance} canRecord={canManage} />

      <LegacyInvestments investorId={id} imports={report.legacyImports} openingBalance={report.openingBalance} canManage={canManage} />

      <StartingBalanceDialog open={editingBalance} onOpenChange={setEditingBalance} investor={report.investor} account={report.account} />
      <AllocateBikeDialog open={allocating} onOpenChange={setAllocating} investorId={report.investor.user_id} investorName={report.investor.name} remainingBalance={report.remainingBalance} />
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>{sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}</CardContent></Card>;
}
