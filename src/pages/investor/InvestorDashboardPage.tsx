import InvestorPerformance from '@/components/investors/InvestorPerformance';
import { investmentHolding } from '@/lib/investorDeployment';
import InvestorPayouts from '@/components/investors/InvestorPayouts';
import { type InvestorPayout } from '@/lib/investorPayouts';
import LegacyInvestments from '@/components/investors/LegacyInvestments';
import { useQuery } from '@tanstack/react-query';
import { fetchAllRows } from '@/lib/fetchAll';
import { type LegacyImport } from '@/lib/legacyInvestments';
import { summariseInvestor, investorBikeMetrics, type InvestorMetricBike } from '@/lib/investorMetrics';
import { purchaseVat } from '@/lib/purchaseVat';
import { additionalComponentPartsCost } from '@/lib/componentBuildCosts';
import { bikeVat } from '@/lib/bikeVat';
import { useVatRegistered } from '@/hooks/useVatRegistered';
import { useSearchParams } from 'react-router-dom';
import { useMyInvestorPortfolios } from '@/hooks/useMyInvestorPortfolios';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { isBikeInStock } from '@/lib/bikeStockFilter';
import BikeThumbnail from '@/components/bike/BikeThumbnail';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Bike, TrendingUp, Wallet, Package } from 'lucide-react';
import { PageHeader } from '@/components/velo/PageShell';

interface InvestorBike {
  id: string;
  make: string;
  model: string;
  year: number | null;
  status: string;
  reference: string | null;
  sold_at: string | null;
  purchase_cost: number | null;
  purchase_price: number | null;
  purchase_price_from_components?: boolean;
  component_parts_cost?: number | null;
  collection_cost: number | null;
  delivery_cost: number | null;
  sale_price: number | null;
  asking_price: number | null;
  profit_share_pct: number | null;
  finance_scheme: string | null;
  purchase_vat_treatment?: string | null;
  is_export?: boolean | null;
  intake_date: string | null;
  purchase_date?: string | null;
  photos: string[] | null;
  listing_photos: string[] | null;
}

const fmt = (n: number | null | undefined) => (n != null ? `£${Number(n).toFixed(2)}` : '-');

export default function InvestorDashboardPage() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const query = useMyInvestorPortfolios();
  const [params, setParams] = useSearchParams();
  const portfolios = query.data ?? [];
  const portfolio = portfolios.find(p => p.business_id === params.get('dealership')) ?? portfolios[0];
  const vatRegistered = portfolio?.vat_registered ?? true;
  const bikes = portfolio?.bikes ?? [];
  const openingBalance = portfolio?.opening_balance ?? null;
  const loading = query.isLoading;
  const error = query.error?.message;
  const costsByBike = Object.fromEntries(bikes.map(b => [b.id,
    b.jobs.reduce((sum, j) => sum + Number(j.actual_cost ?? j.estimated_cost ?? 0), 0) +
    b.parts.reduce((sum, p) => sum + purchaseVat(Number(p.cost_price ?? 0), p.purchase_vat_treatment, vatRegistered).netCost * Number(p.quantity ?? 1), 0)
  ]));
  const legacyQuery = { data: portfolio?.legacy ?? [], isLoading: loading, error: query.error, refetch: query.refetch };
  const payoutQuery = { data: portfolio?.payouts ?? [], isLoading: loading, error: query.error, refetch: query.refetch };

  const metricCosts = Object.fromEntries(Object.entries(costsByBike).map(([id, cost]) => [id, { partsCost: cost, jobsCost: 0 }]));
  const summary = summariseInvestor(bikes as InvestorMetricBike[], metricCosts, openingBalance, vatRegistered, legacyQuery.data ?? [], payoutQuery.data ?? []);
  const computeBike = (b: InvestorBike) => {
    const m = investorBikeMetrics(b as InvestorMetricBike, metricCosts[b.id], vatRegistered);
    return { acquisition: m.acquisition, totalCosts: m.totalCost, revenue: m.revenue, gross: m.grossProfit, vat: m.netVat, net: m.netProfit, myReturn: m.investorReturn, isSold: m.isSold };
  };
  const totalInvested = summary.bikeCost;
  const active = bikes.filter(isBikeInStock);
  const realisedReturn = summary.realisedReturn;
  const unrealisedReturn = summary.projectedReturn - summary.realisedReturn;
  const realisedRoi = summary.realisedRoi;
  const projectedRoi = summary.projectedRoi;
  const awaiting = loading || legacyQuery.isLoading || payoutQuery.isLoading || Boolean(legacyQuery.error) || Boolean(payoutQuery.error);

  return (
    <div className="space-y-6">
      <PageHeader title="My investments" description={portfolio ? `${portfolio.business_name} · Read-only investments` : "The bikes you've funded and what they've returned."} />
      {portfolios.length > 1 && <div className="flex flex-wrap gap-2" aria-label="Investment dealerships">{portfolios.map(p => <Button key={p.business_id} variant={p === portfolio ? 'default' : 'outline'} onClick={() => setParams(previous => { previous.set('dealership', p.business_id); return previous; })}>{p.business_name}</Button>)}</div>}

      {error && (
        <div className="rounded-md border border-destructive/50 bg-destructive/10 p-4 flex items-center justify-between gap-3 text-sm">
          <span>{error}</span>
          {userId ? (
            <button className="underline" onClick={() => query.refetch()}>Retry</button>
          ) : (
            <Link className="underline" to="/auth">Sign in</Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard icon={<Bike className="h-4 w-4" />} label="Bikes" value={awaiting ? '…' : bikes.length.toString()} />
        <StatCard icon={<Package className="h-4 w-4" />} label="Active" value={awaiting ? '…' : `${active.length}`} />
        <StatCard icon={<Wallet className="h-4 w-4" />} label="Bike purchase costs" value={awaiting ? '…' : fmt(totalInvested)} />
        <StatCard icon={<Wallet className="h-4 w-4" />} label="Opening balance" value={awaiting ? '…' : openingBalance == null ? 'Not recorded' : fmt(openingBalance)} sub="Original cash contribution" />
        <StatCard icon={<TrendingUp className="h-4 w-4" />} label="Returns (realised)" value={awaiting ? '…' : fmt(realisedReturn)} sub={`+ ${fmt(unrealisedReturn)} estimated`} />
        <StatCard icon={<TrendingUp className="h-4 w-4" />} label="Realised ROI" value={awaiting ? '…' : realisedRoi == null ? '—' : `${realisedRoi.toFixed(2)}%`} sub={projectedRoi == null ? 'Opening balance needed' : `${projectedRoi.toFixed(2)}% projected`} />
      </div>

      <StatCard icon={<Wallet className="h-4 w-4" />} label="Balance remaining" value={awaiting ? '…' : summary.remainingBalance == null ? 'Not recorded' : fmt(summary.remainingBalance)} sub="Capital + realised returns − payouts − unsold purchases" />

      <InvestorPerformance report={summary} loading={awaiting || Boolean(error)} />

      <Card>
        <CardHeader>
          <CardTitle>Your bikes</CardTitle>
          
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
          ) : bikes.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">You don't have any invested bikes yet.</p>
          ) : (
            <>
            <ul className="space-y-3 xl:hidden" aria-label="Your bike cards">
              {bikes.map((b) => {
                const c = computeBike(b);
                const partsJobs = (costsByBike[b.id] || 0) + additionalComponentPartsCost(b);
                return <li key={b.id} className="min-w-0 rounded-lg border p-4">
                  <div className="flex items-start gap-3">
                    <BikeThumbnail photos={b.photos} listingPhotos={b.listing_photos} alt={`${b.make} ${b.model}`} className="h-16 w-16 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <Link to={`/investor/bikes/${b.id}`} className="break-words font-semibold hover:underline">{b.make} {b.model}</Link>
                      {b.year && <p className="text-xs text-muted-foreground">{b.year}</p>}
                      <Badge variant="outline" className="mt-1 whitespace-normal">{b.status.replace(/_/g, ' ')}</Badge>
                      <p className="mt-1 text-xs text-muted-foreground">{investmentHolding(investorBikeMetrics(b as InvestorMetricBike)).label}</p>
                    </div>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div><dt className="text-xs text-muted-foreground">Total costs</dt><dd className="font-semibold tabular-nums">{fmt(c.totalCosts)}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">{c.isSold ? 'Sale price' : 'Asking price'}</dt><dd className="font-semibold tabular-nums">{fmt(c.revenue)}</dd></div>
                    <div className="col-span-2"><dt className="text-xs text-muted-foreground">Your share</dt><dd className="font-semibold tabular-nums">{fmt(c.myReturn)} <span className="font-normal text-xs text-muted-foreground">{b.profit_share_pct ?? 0}% · {c.isSold ? 'realised' : 'estimated'}</span></dd></div>
                  </dl>
                  <details className="mt-3 border-t pt-2">
                    <summary className="cursor-pointer py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">Cost breakdown<span className="sr-only"> for {b.make} {b.model}</span></summary>
                    <dl className="mt-2 space-y-2 text-sm">
                      {[['Acquisition', fmt(c.acquisition)], ['Collection', fmt(b.collection_cost)], ['Delivery', fmt(b.delivery_cost)], ['Parts + Jobs', fmt(partsJobs)], ['VAT (margin)', c.vat > 0 ? fmt(c.vat) : '-'], ['Net profit', fmt(c.net)]].map(([label, value]) => <div key={label} className="flex justify-between gap-3"><dt className="text-muted-foreground">{label}</dt><dd className={`shrink-0 tabular-nums ${label === 'Net profit' && c.net < 0 ? 'text-destructive' : ''}`}>{value}</dd></div>)}
                    </dl>
                  </details>
                  <Button asChild variant="outline" size="sm" className="mt-3 w-full"><Link to={`/investor/bikes/${b.id}`}>View bike<span className="sr-only">: {b.make} {b.model}</span></Link></Button>
                </li>;
              })}
            </ul>
            <div className="hidden rounded-md border overflow-x-auto xl:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Bike</TableHead>
                    <TableHead>Stage</TableHead>
                    <TableHead>Acquisition</TableHead>
                    <TableHead>Collection</TableHead>
                    <TableHead>Delivery</TableHead>
                    <TableHead>Parts + Jobs</TableHead>
                    <TableHead>Total costs</TableHead>
                    <TableHead>Sale / Listed</TableHead>
                    <TableHead>VAT (margin)</TableHead>
                    <TableHead>Net profit</TableHead>
                    <TableHead>Your share</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bikes.map((b) => {
                    const c = computeBike(b);
                    const partsJobs = (costsByBike[b.id] || 0) + additionalComponentPartsCost(b);
                    return (
                      <TableRow key={b.id}>
                        <TableCell>
                          <div className="flex items-center gap-3"><BikeThumbnail photos={b.photos} listingPhotos={b.listing_photos} alt={`${b.make} ${b.model}`} className="h-12 w-12" /><div><div className="font-medium">{b.make} {b.model}</div>
                          {b.year && <div className="text-xs text-muted-foreground">{b.year}</div>}</div></div>
                        </TableCell>
                        <TableCell><Badge variant="outline">{b.status.replace(/_/g, ' ')}</Badge><p className="mt-1 text-xs text-muted-foreground">{investmentHolding(investorBikeMetrics(b as InvestorMetricBike)).label}</p></TableCell>
                        <TableCell>{fmt(c.acquisition)}</TableCell>
                        <TableCell>{fmt(b.collection_cost)}</TableCell>
                        <TableCell>{fmt(b.delivery_cost)}</TableCell>
                        <TableCell>{fmt(partsJobs)}</TableCell>
                        <TableCell className="font-medium">{fmt(c.totalCosts)}</TableCell>
                        <TableCell>{fmt(c.revenue)}</TableCell>
                        <TableCell>{c.vat > 0 ? fmt(c.vat) : '-'}</TableCell>
                        <TableCell className={c.net < 0 ? 'text-destructive' : ''}>{fmt(c.net)}</TableCell>
                        <TableCell>
                          <div className="font-medium">{fmt(c.myReturn)}</div>
                          <div className="text-xs text-muted-foreground">{b.profit_share_pct ?? 0}% {c.isSold ? 'realised' : 'est.'}</div>
                        </TableCell>
                        <TableCell>
                          <Link to={`/investor/bikes/${b.id}`} className="text-sm text-primary hover:underline">View</Link>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            </>
          )}
        </CardContent>
      </Card>

      {payoutQuery.error && <div role="alert" className="text-sm text-destructive">Payouts could not be loaded. Balances are incomplete. <Button variant="outline" size="sm" onClick={() => payoutQuery.refetch()}>Retry payouts</Button></div>}
      {!payoutQuery.isLoading && !payoutQuery.error && userId && <InvestorPayouts investorId={userId} payouts={payoutQuery.data ?? []} remainingBalance={summary.remainingBalance} />}
      {legacyQuery.error && <div role="alert" className="text-sm text-destructive">Legacy investments could not be loaded. Balances are incomplete. <Button variant="outline" size="sm" onClick={() => legacyQuery.refetch()}>Retry</Button></div>}
      {!legacyQuery.isLoading && !legacyQuery.error && userId && <LegacyInvestments investorId={userId} imports={legacyQuery.data ?? []} openingBalance={openingBalance} />}

    </div>
  );
}

function StatCard({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-2 text-muted-foreground text-xs uppercase tracking-wide">{icon}{label}</div>
        <div className="text-2xl font-bold mt-1">{value}</div>
        {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
      </CardContent>
    </Card>
  );
}
