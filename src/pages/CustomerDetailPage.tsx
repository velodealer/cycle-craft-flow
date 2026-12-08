import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Pencil } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import OwnerForm from "@/components/management/OwnerForm";
import { gbp } from "./CustomersPage";

const BUILD_LABEL: Record<string, string> = { quote: "Quote", accepted: "Accepted", building: "In build", completed: "Completed", cancelled: "Not going ahead" };
const date = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-GB") : "—");

export default function CustomerDetailPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["customer", id],
    enabled: !!id,
    queryFn: async () => {
      const db = supabase as any;
      const [c, quotes, invoices, bikes] = await Promise.all([
        db.from("external_owners").select("*").eq("id", id).maybeSingle(),
        db.from("quotes").select("id, name, build_status, sale_price, created_at, bike_id, bikes:bike_id(id, make, model, reference)").eq("customer_id", id).order("created_at", { ascending: false }),
        db.from("invoices").select("id, invoice_number, type, status, gross, created_at, issued_at, paid_at, bikes:bike_id(id, make, model, reference)").eq("external_customer_id", id).order("created_at", { ascending: false }),
        db.from("bikes").select("id, make, model, reference, status").eq("external_owner_id", id).order("created_at", { ascending: false }),
      ]);
      for (const r of [c, quotes, invoices, bikes]) if (r.error) throw r.error;
      return { customer: c.data, quotes: quotes.data ?? [], invoices: invoices.data ?? [], bikes: bikes.data ?? [] };
    },
  });
  useEffect(() => { setNotes(data?.customer?.notes ?? ""); }, [data?.customer?.notes]);

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!data?.customer) return <p>Customer not found. <Link className="underline" to="/customers">Back to customers</Link></p>;
  const { customer, quotes, invoices, bikes } = data;
  const live = invoices.filter((i: any) => i.status !== "cancelled");
  const spent = live.filter((i: any) => i.status === "paid").reduce((s: number, i: any) => s + Number(i.gross || 0), 0);
  const owed = live.filter((i: any) => i.status !== "paid").reduce((s: number, i: any) => s + Number(i.gross || 0), 0);
  const saveNotes = async () => {
    const { error } = await (supabase as any).from("external_owners").update({ notes: notes || null }).eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Notes saved"); qc.invalidateQueries({ queryKey: ["customer", id] }); }
  };

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" asChild><Link to="/customers"><ArrowLeft className="h-4 w-4 mr-1" />Customers</Link></Button>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">{customer.name}</h1>
          <p className="text-sm text-muted-foreground">{[customer.email, customer.phone].filter(Boolean).join(" · ")}</p>
          {customer.address && <p className="text-sm text-muted-foreground whitespace-pre-line">{customer.address}</p>}
        </div>
        <Button variant="outline" onClick={() => setEditing(true)}><Pencil className="h-4 w-4 mr-1" />Edit details</Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[["Total paid", gbp(spent)], ["Outstanding", gbp(owed)], ["Builds", String(quotes.length)], ["Purchases", String(live.length)]].map(([l, v]) => (
          <Card key={l}><CardContent className="p-3"><p className="text-xs text-muted-foreground">{l}</p><p className="text-lg font-semibold tabular-nums">{v}</p></CardContent></Card>
        ))}
      </div>

      <Card><CardHeader><CardTitle className="text-base">Builds</CardTitle></CardHeader>
        <CardContent className="divide-y p-0">
          {!quotes.length && <p className="p-4 text-sm text-muted-foreground">No builds yet. Pick this customer on a quote's Build section to link it.</p>}
          {quotes.map((q: any) => (
            <div key={q.id} className="flex flex-wrap items-center gap-2 p-3">
              <Link className="flex-1 min-w-[160px] font-medium underline-offset-2 hover:underline" to={`/quote-builder/${q.id}`}>{q.name}</Link>
              <Badge variant="outline">{BUILD_LABEL[q.build_status ?? "quote"] ?? q.build_status}</Badge>
              {q.bikes && <Link className="text-sm text-primary underline" to={`/bikes/${q.bikes.id}`}>{q.bikes.reference ?? `${q.bikes.make} ${q.bikes.model}`}</Link>}
              <span className="text-sm tabular-nums">{gbp(q.sale_price)}</span>
              <span className="text-xs text-muted-foreground">{date(q.created_at)}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card><CardHeader><CardTitle className="text-base">Purchase history</CardTitle></CardHeader>
        <CardContent className="divide-y p-0">
          {!invoices.length && <p className="p-4 text-sm text-muted-foreground">No invoices yet.</p>}
          {invoices.map((i: any) => (
            <Link key={i.id} to={`/invoices/${i.id}`} className="flex flex-wrap items-center gap-2 p-3 hover:bg-muted/50">
              <span className="font-medium">{i.invoice_number}</span>
              <span className="flex-1 min-w-[140px] text-sm text-muted-foreground">{i.bikes ? `${i.bikes.reference ?? ""} ${i.bikes.make} ${i.bikes.model}` : i.type}</span>
              <Badge variant={i.status === "paid" ? "default" : "outline"}>{i.status}</Badge>
              <span className="w-24 text-right text-sm tabular-nums">{gbp(i.gross)}</span>
              <span className="text-xs text-muted-foreground">{date(i.issued_at ?? i.created_at)}</span>
            </Link>
          ))}
        </CardContent>
      </Card>

      {bikes.length > 0 && (
        <Card><CardHeader><CardTitle className="text-base">Bikes consigned with you</CardTitle></CardHeader>
          <CardContent className="divide-y p-0">
            {bikes.map((b: any) => (
              <Link key={b.id} to={`/bikes/${b.id}`} className="flex items-center gap-2 p-3 hover:bg-muted/50">
                <span className="flex-1">{b.reference} {b.make} {b.model}</span><Badge variant="outline">{b.status}</Badge>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}

      <Card><CardHeader><CardTitle className="text-base">Staff notes</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Sizing, preferences, anything useful — only staff see this." />
          <Button size="sm" onClick={saveNotes} disabled={notes === (customer.notes ?? "")}>Save notes</Button>
        </CardContent>
      </Card>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent><DialogHeader><DialogTitle>Edit customer</DialogTitle></DialogHeader>
          <OwnerForm compact owner={customer} onCancel={() => setEditing(false)} onSuccess={() => { setEditing(false); qc.invalidateQueries({ queryKey: ["customer", id] }); }} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
