import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { bikeVat } from '@/lib/bikeVat';
import { useVatRegistered } from '@/hooks/useVatRegistered';
import { additionalComponentPartsCost } from '@/lib/componentBuildCosts';

interface Props {
  bike: any;
  partsCost: number;
  jobsCost: number;
  strippedInventoryValue?: number;
}

const formatCurrency = (amount: number | null) => (amount != null ? `£${amount.toFixed(2)}` : '-');
const costContribution = (amount: number) => `${amount < 0 ? '−' : '+'} ${formatCurrency(Math.abs(amount))}`;

const Row = ({ label, value, negative, bold, muted, sub }: { label: string; value: string; negative?: boolean; bold?: boolean; muted?: boolean; sub?: string }) => (
  <div className="flex justify-between items-baseline py-1.5 border-b last:border-b-0 text-sm">
    <span className={muted ? 'text-muted-foreground' : ''}>{label}{sub && <span className="block text-xs text-muted-foreground">{sub}</span>}</span>
    <span className={`${bold ? 'font-semibold text-base' : ''} ${negative ? 'text-destructive' : ''}`}>{value}</span>
  </div>
);

/** Shared cost & profit breakdown for a bike (bike page and repairs approval popup). */
export default function BikeCostBreakdown({ bike, partsCost, jobsCost, strippedInventoryValue = 0 }: Props) {
  const { vatRegistered } = useVatRegistered();
  const [isExport, setIsExport] = useState(Boolean(bike?.is_export));
  useEffect(() => {
    if (!bike?.id) return;
    supabase.from('invoices').select('is_export').eq('bike_id', bike.id).eq('is_export', true).limit(1)
      .then(({ data }) => setIsExport(Boolean(bike.is_export) || !!data?.length));
  }, [bike?.id, bike?.is_export]);
  const isSold = ['sold', 'collected', 'delivered'].includes(bike.status);
  const isSplit = bike.status === 'split_for_parts';
  const revenue = Number((isSold ? bike.sale_price : bike.asking_price) || 0);
  const acquisition = Number(bike.purchase_price ?? bike.purchase_cost ?? 0);
  const collectionCost = Number(bike.collection_cost ?? 0);
  const deliveryCost = Number(bike.delivery_cost ?? 0);
  const componentPartsCost = additionalComponentPartsCost(bike);
  const prep = collectionCost + deliveryCost + partsCost + componentPartsCost + jobsCost;
  const totalCost = acquisition + prep;
  const gross = revenue - totalCost;
  // Export sales are zero-rated: no VAT is charged and input VAT is reclaimed,
  // so profit is simply the full sale amount minus costs (ex VAT).
  const { isMargin, isStandardVat, outputVat: vat, inputVat, netVat } = bikeVat({ scheme: bike.finance_scheme, revenue, acquisition, vatRegistered, isExport, purchaseTreatment: bike.purchase_vat_treatment });
  const net = gross - netVat;
  const margin = revenue > 0 ? (net / revenue) * 100 : null;
  const markupRoi = totalCost > 0 ? (net / totalCost) * 100 : null;
  const pct = (v: number | null) => (v == null ? '-' : `${v.toFixed(1)}%`);
  const siv = totalCost;
  const headroom = revenue - siv;
  const investorShare = bike.source === 'investor' && bike.profit_share_pct != null
    ? Math.max(0, net) * (Number(bike.profit_share_pct) / 100)
    : null;

  if (isSplit) {
    const residual = acquisition - strippedInventoryValue;
    return (
      <div className="mt-6">
        <h4 className="text-sm font-semibold mb-3">Stripped for parts</h4>
        <div className="space-y-0">
          <Row
            label="Acquisition cost"
            value={formatCurrency(acquisition)}
            muted
            sub={bike.purchase_price_from_components ? 'Total of fitted component build costs' : undefined}
          />
          <Row label="Value moved to inventory" value={formatCurrency(strippedInventoryValue)} muted />
          <Row label="Residual (unrecovered)" value={formatCurrency(residual)} bold negative={residual > 0} />
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6">
      <h4 className="text-sm font-semibold mb-2">Cost & profit breakdown</h4>
      <p className="text-xs text-muted-foreground mb-3">{isSold ? 'Realised — based on sale price' : 'Estimated — based on listed asking price'}</p>
      <p className="text-xs text-muted-foreground mb-3">Costs marked + add to the bike's total cost. Credits marked − reduce it. Total costs are then deducted from the {isSold ? 'sale' : 'asking'} price to calculate profit.</p>
      <div className="space-y-0">
        <Row label={isSold ? 'Sale price' : 'Asking price'} value={formatCurrency(revenue)} bold />
        <Row
          label="Acquisition cost"
          value={costContribution(acquisition)}
          muted
          sub={bike.source === 'customer_consignment' ? 'Calculated from asking price less all bike costs and agreed commission; agreement deductions are not added again.' : bike.purchase_price_from_components ? 'Total of fitted component build costs' : undefined}
        />
        <Row label="Collection cost" value={costContribution(collectionCost)} muted />
        <Row label="Delivery cost" value={costContribution(deliveryCost)} muted />
        <Row label="Parts (after purchase VAT reclaim)" value={costContribution(partsCost)} muted />
        {componentPartsCost > 0 && <Row label="Additional component parts" value={costContribution(componentPartsCost)} muted sub="Added to costs; original purchase price unchanged" />}
        <Row label="Labour / jobs" value={costContribution(jobsCost)} muted />
        <Row label="Total costs" value={formatCurrency(totalCost)} bold />
        <Row label="Gross profit" value={formatCurrency(gross)} bold negative={gross < 0} />
        {isExport && <Row label="VAT (export — zero-rated)" value="£0.00" muted sub="No VAT charged to the customer; supplier costs above include VAT" />}
        {isMargin && <Row label="VAT (margin scheme)" value={`− ${formatCurrency(vat)}`} muted />}
        {isStandardVat && <Row label="VAT (20% on sale price)" value={`− ${formatCurrency(vat)}`} muted />}
        {(isStandardVat || (isExport && inputVat > 0)) && <Row label="VAT reclaimed on purchase" value={`+ ${formatCurrency(inputVat)}`} muted />}
        <Row label="Net profit" value={formatCurrency(net)} bold negative={net < 0} />
        {investorShare != null && (
          <Row label={`Investor share (${bike.profit_share_pct}%)`} value={formatCurrency(investorShare)} bold />
        )}
      </div>

      <div className="mt-4 p-3 rounded-md border bg-muted/30 space-y-1">
        <div className="flex justify-between items-baseline">
          <div className="text-sm font-semibold">Stand-In Value (break-even price)</div>
          <div className="text-lg font-semibold">{formatCurrency(siv)}</div>
        </div>
        {revenue > 0 && (
          <div className="flex justify-between items-baseline text-sm pt-2 border-t">
            <span className="text-muted-foreground">Headroom vs SIV ({isSold ? 'sale' : 'asking'})</span>
            <span className={`font-medium ${headroom < 0 ? 'text-destructive' : ''}`}>{headroom >= 0 ? '+' : ''}{formatCurrency(headroom)}</span>
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-4">
        <div>
          <label className="text-xs font-medium text-muted-foreground">Margin</label>
          <p className="text-base font-semibold">{pct(margin)}</p>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">Markup</label>
          <p className="text-base font-semibold">{pct(markupRoi)}</p>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">ROI</label>
          <p className="text-base font-semibold">{pct(markupRoi)}</p>
        </div>
      </div>
    </div>
  );
}
