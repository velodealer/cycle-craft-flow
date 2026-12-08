import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fetchAllRows } from "@/lib/fetchAll";

export type PickedCustomer = { id: string | null; name: string; email: string; phone: string; save: boolean };
const MANUAL = "__manual";

export function CustomerPicker({ value, onChange }: { value: PickedCustomer; onChange: (c: PickedCustomer) => void }) {
  const { data: customers = [] } = useQuery({
    queryKey: ["customers-picker"],
    queryFn: () => fetchAllRows<any>((f, t) =>
      supabase.from("external_owners").select("id, name, email, phone").order("name").range(f, t)),
  });
  const pick = (id: string) => {
    if (id === MANUAL) return onChange({ id: null, name: "", email: "", phone: "", save: true });
    const c = customers.find((x) => x.id === id);
    if (c) onChange({ id: c.id, name: c.name, email: c.email ?? "", phone: c.phone ?? "", save: false });
  };
  return (
    <div className="space-y-3">
      <div>
        <Label>Customer</Label>
        <Select value={value.id ?? MANUAL} onValueChange={pick}>
          <SelectTrigger aria-label="Customer"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={MANUAL}>Enter details manually</SelectItem>
            {customers.map((c) => (
              <SelectItem key={c.id} value={c.id}>{c.name}{c.email ? ` — ${c.email}` : ""}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {value.id && <Link to={`/customers/${value.id}`} className="text-xs text-primary underline">View customer</Link>}
      </div>
      {!value.id && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div><Label>Customer name</Label><Input value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} /></div>
            <div><Label>Customer email</Label><Input type="email" value={value.email} onChange={(e) => onChange({ ...value, email: e.target.value })} /></div>
            <div><Label>Customer phone</Label><Input type="tel" value={value.phone} onChange={(e) => onChange({ ...value, phone: e.target.value })} /></div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={value.save} onCheckedChange={(v) => onChange({ ...value, save: v === true })} />
            Save to Customers so I can pick them for future builds
          </label>
        </>
      )}
    </div>
  );
}
