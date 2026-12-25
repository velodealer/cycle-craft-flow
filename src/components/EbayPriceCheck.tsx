import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Loader2, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { functionErrorMessage } from '@/services/inspectabike';
import { canPriceCheck, MAX_QUERY, type PriceCheckCondition, type PriceCheckItem, type PriceSummary } from '../../supabase/functions/_shared/ebay-price-check';

interface Result { items: PriceCheckItem[]; summary: PriceSummary; cached: boolean; checked_at: string }

const money = (value: number | null, currency: string | null) =>
  value == null ? '—' : new Intl.NumberFormat('en-GB', { style: 'currency', currency: currency || 'GBP' }).format(value);

/** Button plus window showing live eBay asking prices for a search. Look-only; hidden from sign-ins that cannot see prices. */
export default function EbayPriceCheck({ query, bikeId, condition = 'any', className }: {
  query: string; bikeId?: string; condition?: PriceCheckCondition; className?: string;
}) {
  const { roles } = useAuth();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(query);
  const [cond, setCond] = useState<PriceCheckCondition>(condition);
  const [search, setSearch] = useState<{ q: string; condition: PriceCheckCondition } | null>(null);

  const result = useQuery<Result>({
    queryKey: ['ebay-price-check', search?.q, search?.condition, bikeId],
    enabled: open && !!search,
    retry: false,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('ebay-price-check', { body: { ...search, bike_id: bikeId } });
      if (error || data?.error) throw new Error(await functionErrorMessage(error, data));
      return data as Result;
    },
  });

  if (!canPriceCheck(roles)) return null;

  const run = (q = text, c = cond) => {
    const clean = q.trim();
    setSearch(clean.length >= 2 ? { q: clean, condition: c } : null);
  };
  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) { setText(query); setCond(condition); run(query, condition); }
  };
  const s = result.data?.summary;

  return (
    <>
      <Button type="button" variant="outline" size="sm" className={className} onClick={() => onOpenChange(true)}>
        <Search className="mr-2 h-4 w-4" />Check eBay prices
      </Button>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>eBay prices</DialogTitle>
            <DialogDescription>Live listings only. These are asking prices, not sold prices.</DialogDescription>
          </DialogHeader>

          {/* Not a <form>: a submit here would bubble to the form this button sits in. */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              aria-label="Search eBay"
              value={text}
              maxLength={MAX_QUERY}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); run(); } }}
              placeholder="Brand, model, year"
            />
            <Select value={cond} onValueChange={(v) => { setCond(v as PriceCheckCondition); run(text, v as PriceCheckCondition); }}>
              <SelectTrigger className="sm:w-32" aria-label="Condition"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="used">Used</SelectItem>
                <SelectItem value="new">New</SelectItem>
                <SelectItem value="any">Any</SelectItem>
              </SelectContent>
            </Select>
            <Button type="button" onClick={() => run()} disabled={text.trim().length < 2 || result.isFetching}>Search</Button>
          </div>

          <div aria-live="polite" className="space-y-3">
            {!search && <p className="text-sm text-muted-foreground">Type what to look for, then press Search.</p>}
            {search && result.isFetching && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Searching eBay…</p>
            )}
            {search && result.isError && !result.isFetching && (
              <p role="alert" className="text-sm text-destructive">{(result.error as Error).message}</p>
            )}
            {search && result.data && !result.isFetching && (
              s && s.count > 0 ? (
                <>
                  <dl className="grid grid-cols-3 gap-2 text-center">
                    {([['Lowest', s.low], ['Middle', s.median], ['Highest', s.high]] as const).map(([label, value]) => (
                      <div key={label} className="rounded-md border p-2">
                        <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
                        <dd className="text-lg font-medium tabular-nums">{money(value, s.currency)}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-xs text-muted-foreground">
                    {s.count} live {s.count === 1 ? 'listing' : 'listings'} · checked {new Date(result.data.checked_at).toLocaleString('en-GB')}
                    {result.data.cached ? ' · remembered result, refreshed every 24 hours' : ''}
                  </p>
                  <ul className="divide-y rounded-md border">
                    {result.data.items.map((item) => (
                      <li key={item.url}>
                        <a href={item.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 p-2 hover:bg-muted/50">
                          {item.image
                            ? <img src={item.image} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded object-cover" />
                            : <span className="h-14 w-14 shrink-0 rounded bg-muted" />}
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 text-sm">{item.title}</span>
                            <span className="text-xs text-muted-foreground">{[item.condition, item.country].filter(Boolean).join(' · ')}</span>
                          </span>
                          <span className="shrink-0 text-sm font-medium tabular-nums">{money(item.price, item.currency)}</span>
                          <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" aria-label="Opens on eBay" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </>
              ) : <p className="text-sm text-muted-foreground">No live eBay listings match. Try fewer words.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
