import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetchAll";
import { PageHeader } from "@/components/velo/PageShell";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import OwnerForm from "@/components/management/OwnerForm";
import { consignorContactIds, customerContactIds, showInCustomerDirectory } from "@/lib/contactDirectories";
import { useAuth } from "@/hooks/useAuth";

export const gbp = (n: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(n || 0);
const PAGE = 25;

export default function CustomersPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const tab = params.get("tab") ?? "all";
  const page = Number(params.get("page") ?? 0);
  const [adding, setAdding] = useState(false);
  const qc = useQueryClient();
  const { businessId } = useAuth();
  const set = (k: string, v: string) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); if (k !== "page") n.delete("page"); setParams(n, { replace: true }); };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["customers", businessId],
    enabled: !!businessId,
    queryFn: async () => {
      const [owners, invoices, quotes, bikes] = await Promise.all([
        fetchAllRows<any>((f, t) => supabase.from("external_owners").select("id, name, email, phone").eq("is_demo", false).order("name").range(f, t)),
        fetchAllRows<any>((f, t) => supabase.from("invoices").select("external_customer_id, gross, status, bike_id").not("external_customer_id", "is", null).range(f, t)),
        fetchAllRows<any>((f, t) => (supabase as any).from("quotes").select("customer_id, build_status").not("customer_id", "is", null).range(f, t)),
        fetchAllRows<any>((f, t) => supabase.from("bikes").select("external_owner_id, source").eq("source", "customer_consignment").not("external_owner_id", "is", null).range(f, t)),
      ]);
      const consignors = consignorContactIds(bikes);
      const customers = customerContactIds(invoices, quotes);
      return owners.filter((o) => showInCustomerDirectory(o.id, customers, consignors)).map((o) => {
        const inv = invoices.filter((i) => i.external_customer_id === o.id && i.status !== "cancelled");
        const qs = quotes.filter((x) => x.customer_id === o.id);
        return {
          ...o,
          spend: inv.filter((i) => i.status === "paid").reduce((s, i) => s + Number(i.gross || 0), 0),
          purchases: inv.length,
          bikesBought: new Set(inv.filter((i) => i.bike_id).map((i) => i.bike_id)).size,
          builds: qs.length,
          activeBuilds: qs.filter((x) => ["accepted", "building"].includes(x.build_status)).length,
          consigned: bikes.filter((b) => b.external_owner_id === o.id).length,
        };
      });
    },
  });

  const rows = useMemo(() => (data ?? []).filter((c) => {
    const t = q.toLowerCase();
    if (t && !`${c.name} ${c.email ?? ""} ${c.phone ?? ""}`.toLowerCase().includes(t)) return false;
    if (tab === "builds") return c.activeBuilds > 0;
    if (tab === "buyers") return c.purchases > 0;
    if (tab === "consignors") return c.consigned > 0;
    return true;
  }), [data, q, tab]);
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE);

  return (
    <div className="space-y-4">
      <PageHeader title="Customers" description="People you quote, build for or sell to. Consignors appear here only if they are also customers." />
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Search name, email or phone" value={q} onChange={(e) => set("q", e.target.value)} />
        </div>
        <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4 mr-1" />New customer</Button>
      </div>
      <Tabs value={tab} onValueChange={(v) => set("tab", v === "all" ? "" : v)}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="builds">Active builds</TabsTrigger>
          <TabsTrigger value="buyers">Purchasers</TabsTrigger>
          <TabsTrigger value="consignors">Consignors</TabsTrigger>
        </TabsList>
      </Tabs>
      <Card><CardContent className="p-0 divide-y">
        {isLoading && <p className="p-4 text-sm text-muted-foreground">Loading customers…</p>}
        {isError && <div role="alert" className="p-4 text-sm">Could not load customers. <Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button></div>}
        {!isLoading && !isError && !shown.length && <p className="p-4 text-sm text-muted-foreground">No customers found.</p>}
        {shown.map((c) => (
          <Link key={c.id} to={`/customers/${c.id}`} className="flex flex-wrap items-center gap-3 p-3 hover:bg-muted/50">
            <div className="flex-1 min-w-[180px]">
              <p className="font-medium">{c.name}</p>
              <p className="text-xs text-muted-foreground">{[c.email, c.phone].filter(Boolean).join(" · ") || "No contact details"}</p>
            </div>
            <div className="flex flex-wrap gap-1">
              {c.activeBuilds > 0 && <Badge>{c.activeBuilds} building</Badge>}
              {c.builds > 0 && <Badge variant="outline">{c.builds} builds</Badge>}
              {c.bikesBought > 0 && <Badge variant="outline">{c.bikesBought} bikes bought</Badge>}
              {c.consigned > 0 && <Badge variant="secondary">{c.consigned} consigned</Badge>}
            </div>
            <span className="w-24 text-right tabular-nums text-sm">{gbp(c.spend)}</span>
          </Link>
        ))}
      </CardContent></Card>
      {rows.length > PAGE && (
        <div className="flex justify-between items-center text-sm">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => set("page", String(page - 1))}>Previous</Button>
          <span>Page {page + 1} of {Math.ceil(rows.length / PAGE)}</span>
          <Button variant="outline" size="sm" disabled={(page + 1) * PAGE >= rows.length} onClick={() => set("page", String(page + 1))}>Next</Button>
        </div>
      )}
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent><DialogHeader><DialogTitle>New customer</DialogTitle></DialogHeader>
          <OwnerForm compact onCancel={() => setAdding(false)} onSuccess={() => { setAdding(false); qc.invalidateQueries({ queryKey: ["customers"] }); }} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
