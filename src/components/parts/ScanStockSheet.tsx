import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Loader2, PackagePlus, ScanBarcode, Scale, Search } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import BarcodeScanView from "@/components/scan/BarcodeScanView";
import { PartPicture } from "@/components/parts/SupplierPartDetails";
import { barcodeKey, gbp, scanCandidates, scanOutcome, type ScanCandidate, type ScanMode } from "@/lib/partsStock";
import { customerPrice, tradeIncVat, type SupplierPart } from "@/lib/supplierPricing";
import { adjustStock, lookupBarcode, receiveStock, searchSupplierParts, type ReceiveLine } from "@/services/supplierParts";

type Candidate = ScanCandidate<SupplierPart>;
type Pick = Candidate | { type: "new"; name: string };
type Step =
  | { at: "scan" }
  | { at: "pick"; code: string; list: Candidate[] }
  | { at: "find"; code: string | null }
  | { at: "confirm"; code: string | null; pick: Pick };

const big = "h-12 text-base";
const pickName = (p: Pick) => (p.type === "stock" ? p.product.lots[0].description : p.type === "supplier" ? p.part.name : p.name);
const when = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** One product a scan or a search turned up. */
function CandidateRow({ c, onChoose }: { c: Candidate; onChoose: () => void }) {
  const lot = c.type === "stock" ? c.product.lots[0] : null;
  return (
    <li>
      <button type="button" onClick={onChoose} className="flex min-h-12 w-full items-start gap-3 px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
        <PartPicture url={lot ? lot.image_url : c.type === "supplier" ? c.part.image_url : null} alt="" className="h-10 w-10" />
        <span className="min-w-0">
          <span className="block break-words font-medium">{lot ? lot.description : c.type === "supplier" ? c.part.name : ""}</span>
          <span className="block text-xs text-muted-foreground">
            {lot ? [lot.part_number, lot.brand].filter(Boolean).join(" · ") : c.type === "supplier" ? [c.part.product_code, c.part.supplier_name, c.part.brand].filter(Boolean).join(" · ") : ""}
            {c.type === "stock" ? <span className="font-semibold text-primary"> · {c.product.total} in stock</span> : " · Not in stock yet"}
          </span>
        </span>
      </button>
    </li>
  );
}

/** No barcode match (or no barcode on the packet): find the product in the supplier lists, or add it as a new part. */
function FindPart({ onChoose }: { onChoose: (p: Pick) => void }) {
  const [text, setText] = useState(""); const [query, setQuery] = useState(""); const [name, setName] = useState("");
  useEffect(() => { const t = setTimeout(() => setQuery(text.trim()), 250); return () => clearTimeout(t); }, [text]);
  const results = useQuery({
    queryKey: ["parts-supplier-search", query, "scan"], queryFn: ({ signal }) => searchSupplierParts({ query, limit: 10 }, signal),
    enabled: query.length >= 2, staleTime: 60_000, placeholderData: keepPreviousData, retry: 1,
  });
  const found = results.data?.rows ?? [];
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <Label htmlFor="scan-find">Find the product</Label>
        <div className="relative">
          <Input id="scan-find" className={big} type="search" autoComplete="off" placeholder="Name, part code or brand" value={text} onChange={(e) => setText(e.target.value)} aria-describedby="scan-find-status" />
          {results.isFetching && <Loader2 className="absolute right-9 top-4 h-4 w-4 animate-spin text-muted-foreground" aria-hidden />}
        </div>
        <p id="scan-find-status" role="status" className="text-xs text-muted-foreground">
          {query.length < 2 ? "Type at least 2 letters."
            : results.isError ? <>Search didn't load. <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" disabled={results.isFetching} onClick={() => results.refetch()}>{results.isFetching ? "Trying again…" : "Retry"}</Button></>
            : !results.data ? "Searching…"
            : found.length === 0 ? `Nothing in the supplier lists matches "${query}". Try fewer words, or add it as a new part below.`
            : results.data.fuzzy ? "No exact match. These are the closest products." : "Choose the product."}
        </p>
        {query.length >= 2 && found.length > 0 && (
          <ul className={`max-h-72 divide-y divide-border overflow-y-auto rounded-md border border-border transition-opacity ${results.isPlaceholderData ? "opacity-60" : ""}`}>
            {found.map((part) => <CandidateRow key={part.id} c={{ type: "supplier", part }} onChoose={() => onChoose({ type: "supplier", part })} />)}
          </ul>
        )}
      </div>
      <form className="space-y-1 border-t border-border pt-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onChoose({ type: "new", name: name.trim() }); else toast.error("Give the part a name"); }}>
        <Label htmlFor="scan-new">Not on any list? Add it as a new part</Label>
        <div className="flex gap-2">
          <Input id="scan-new" className={big} value={name} onChange={(e) => setName(e.target.value)} maxLength={200} placeholder="Part name" />
          <Button type="submit" variant="outline" className={big}>Add</Button>
        </div>
      </form>
    </div>
  );
}

/** Scan a packet's barcode, check the product, then receive a delivery or record a count. Stays open for the next packet. */
export function ScanStockSheet({ open, startAt = "scan", initial = null, hidePrices, onOpenChange, onSaved }: {
  open: boolean; startAt?: "scan" | "search"; initial?: SupplierPart | null; hidePrices: boolean; onOpenChange: (o: boolean) => void; onSaved: () => void;
}) {
  const first = (): Step => initial ? { at: "confirm", code: null, pick: { type: "supplier", part: initial } } : startAt === "search" ? { at: "find", code: null } : { at: "scan" };
  const [step, setStep] = useState<Step>(first);
  const [cameraOff, setCameraOff] = useState(false);
  const [typed, setTyped] = useState("");
  const [looking, setLooking] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [mode, setMode] = useState<ScanMode>("receive");
  const [qty, setQty] = useState("");
  const [lotId, setLotId] = useState<string | null>(null);
  const [cost, setCost] = useState(""); const [vat, setVat] = useState("standard_20"); const [sale, setSale] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<{ key: number; name: string; text: string }[]>([]);
  const busy = useRef(false);
  // the camera is usually still pointing at the packet just dealt with: don't read it straight back in
  const recent = useRef<{ key: string | null; until: number }>({ key: null, until: 0 });
  const finePointer = typeof window !== "undefined" && window.matchMedia?.("(pointer: fine)").matches;

  const clear = () => { setQty(""); setTyped(""); setFailed(null); setLotId(null); setCost(""); setSale(""); setVat("standard_20"); setMode("receive"); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) { setStep(first()); clear(); setLooking(null); setDone([]); setCameraOff(false); busy.current = false; } }, [open, startAt, initial]);
  const back = () => {
    if (step.at !== "scan") recent.current = { key: barcodeKey(step.code), until: Date.now() + 4000 };
    setStep(startAt === "search" ? { at: "find", code: null } : { at: "scan" }); clear();
  };

  const lookUp = async (raw: string, fromCamera = false) => {
    const code = raw.trim();
    if (busy.current || !code) return;
    if (fromCamera && recent.current.key === barcodeKey(code) && Date.now() < recent.current.until) return;
    if ((barcodeKey(code)?.length ?? 0) < 4 || code.length > 60) { toast.error("That doesn't look like a barcode. Try again or type the number."); return; }
    busy.current = true; setLooking(code); setFailed(null);
    try {
      const r = await lookupBarcode(code);
      const list = scanCandidates(r.stock, r.supplier);
      clear();
      setStep(list.length === 1 ? { at: "confirm", code, pick: list[0] } : list.length > 1 ? { at: "pick", code, list } : { at: "find", code });
    } catch { setFailed(code); } finally { busy.current = false; setLooking(null); }
  };

  const pick = step.at === "confirm" ? step.pick : null;
  const code = step.at === "scan" ? null : step.code;
  const product = pick?.type === "stock" ? pick.product : null;
  // a count replaces the number on one stock line; each delivery is its own line
  const lot = product ? product.lots.find((l) => l.id === lotId) ?? product.lots[0] : null;
  const entered = qty.trim() === "" ? NaN : Number(qty);
  const outcome = scanOutcome(mode, mode === "count" ? lot?.quantity ?? 0 : product?.total ?? 0, entered);
  const num = (v: string) => (v.trim() === "" ? null : Number(v));

  const save = async () => {
    if (!pick || saving) return;
    if (outcome.error) { toast.error(outcome.error); return; }
    const manual = pick.type === "new" && !hidePrices;
    if (manual && [num(cost), num(sale)].some((v) => v != null && (!Number.isFinite(v) || v < 0))) { toast.error("Enter valid prices"); return; }
    setSaving(true);
    try {
      const name = pickName(pick);
      if (mode === "count" && lot) {
        await adjustStock(lot.id, entered, "Stock count by scan");
        setDone((d) => [{ key: Date.now(), name, text: `Counted ${outcome.after}` }, ...d]);
        toast.success(`Count saved — ${name}`);
      } else {
        const line: ReceiveLine = { qty: entered, barcode: code,
          ...(product ? { part_id: product.lots[0].id } : pick.type === "supplier" ? { supplier_price_id: pick.part.id }
            : { description: name, ...(manual ? { unit_cost: num(cost), sale_price: num(sale), purchase_vat_treatment: num(cost) != null ? vat : null } : {}) }) };
        const { accountingErrors } = await receiveStock([line]);
        setDone((d) => [{ key: Date.now(), name, text: `+${entered} · now ${outcome.after}` }, ...d]);
        toast.success(`${entered} added — ${name}`);
        if (accountingErrors.length) toast.error(`Stock saved, but ${accountingErrors.join(" and ")} could not post the purchase. Retry from the Dashboard.`);
      }
      onSaved(); back();
    } catch (e) { toast.error((e as Error).message); onSaved(); } finally { setSaving(false); }
  };

  const supplier = pick?.type === "supplier" ? pick.part : null;
  const price = supplier && !hidePrices ? customerPrice(supplier, supplier) : null;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!saving) onOpenChange(o); }}>
      <DialogContent className="max-h-[92vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{step.at === "scan" ? "Scan stock" : step.at === "pick" ? "Which product is it?" : step.at === "find" ? (step.code ? "No product has this barcode" : startAt === "search" ? "Add from supplier list" : "Find the product") : pickName(step.pick)}</DialogTitle>
          <DialogDescription>
            {step.at === "scan" ? "Point the camera at the barcode on the packet, or type the number."
              : step.at === "pick" ? `Barcode ${step.code} is on more than one product.`
              : step.at === "find" ? (step.code ? `Barcode ${step.code} isn't on a supplier list or in stock. Find the product and the barcode will be remembered on it.` : "Search by name, part code or brand, choose a product and enter how many arrived. No barcode needed.")
              : code ? `Barcode ${code}` : "Chosen from the supplier list"}
          </DialogDescription>
        </DialogHeader>

        {step.at === "scan" && (
          <div className="space-y-3">
            {looking ? (
              <div role="status" className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-md bg-muted text-sm text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin" aria-hidden />Looking up {looking}…
              </div>
            ) : failed ? (
              <div role="alert" className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 rounded-md bg-muted p-4 text-center text-sm">
                <p>Barcode {failed} didn't look up.</p>
                <div className="flex gap-2"><Button className={big} onClick={() => lookUp(failed)}>Retry</Button><Button className={big} variant="outline" onClick={() => setFailed(null)}>Scan again</Button></div>
              </div>
            ) : cameraOff ? (
              <p className="rounded-md bg-muted p-4 text-sm text-muted-foreground">The camera isn't available here. Type the barcode number, or use a handheld scanner.</p>
            ) : open && <BarcodeScanView onCode={(c) => lookUp(c, true)} onFail={() => setCameraOff(true)} />}
            <form className="space-y-1" onSubmit={(e) => { e.preventDefault(); lookUp(typed); }}>
              <Label htmlFor="scan-code">Barcode number</Label>
              <div className="flex gap-2">
                <Input id="scan-code" className={big} inputMode="numeric" autoComplete="off" autoFocus={finePointer || cameraOff} value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={60} placeholder="e.g. 4026495970945" />
                <Button type="submit" className={big} disabled={!!looking}>Look up</Button>
              </div>
            </form>
            <Button variant="outline" className={`${big} w-full`} disabled={!!looking} onClick={() => setStep({ at: "find", code: null })}><Search className="mr-2 h-4 w-4" aria-hidden />Search supplier list instead</Button>
            {done.length > 0 && (
              <section aria-label="Done this session" className="border-t border-border pt-3">
                <h3 className="text-sm font-semibold">Done this session ({done.length})</h3>
                <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto text-sm">
                  {done.map((d) => <li key={d.key} className="flex justify-between gap-3"><span className="min-w-0 truncate">{d.name}</span><span className="shrink-0 tabular-nums text-muted-foreground">{d.text}</span></li>)}
                </ul>
              </section>
            )}
          </div>
        )}

        {step.at === "pick" && (
          <div className="space-y-3">
            <ul className="max-h-[55vh] divide-y divide-border overflow-y-auto rounded-md border border-border">
              {step.list.map((c) => <CandidateRow key={c.type === "stock" ? c.product.key : c.part.id} c={c} onChoose={() => setStep({ at: "confirm", code: step.code, pick: c })} />)}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className={big} onClick={() => setStep({ at: "find", code: step.code })}>None of these</Button>
              <Button variant="outline" className={big} onClick={back}>Scan again</Button>
            </div>
          </div>
        )}

        {step.at === "find" && (
          <div className="space-y-3">
            <FindPart onChoose={(p) => { clear(); setStep({ at: "confirm", code: step.code, pick: p }); }} />
            <Button variant="outline" className={big} onClick={() => { setStep({ at: "scan" }); setFailed(null); }}>Scan a barcode instead</Button>
          </div>
        )}

        {step.at === "confirm" && pick && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <div className="flex items-start gap-3 rounded-md border border-border p-3">
              <PartPicture url={supplier?.image_url ?? product?.lots[0].image_url} alt="" className="h-16 w-16" />
              <div className="min-w-0 text-sm">
                <p className="text-xs text-muted-foreground">
                  {product ? [product.lots[0].part_number, product.lots[0].brand].filter(Boolean).join(" · ") || "In your stock"
                    : supplier ? [supplier.product_code, supplier.supplier_name, supplier.brand].filter(Boolean).join(" · ") : "New part"}
                </p>
                {supplier && !hidePrices && supplier.trade_price != null && <p className="text-xs text-muted-foreground">Costs you {gbp(tradeIncVat(supplier, supplier))} each inc VAT{price != null ? ` · selling price ${gbp(price)}` : " · set the selling price on the part"}</p>}
                <p className="mt-1 text-base font-semibold">{product ? `${product.total} in stock now` : "Not in stock yet"}</p>
              </div>
            </div>

            {product && (
              <div role="radiogroup" aria-label="What are you doing?" className="grid grid-cols-2 gap-2">
                <Button type="button" role="radio" aria-checked={mode === "receive"} variant={mode === "receive" ? "default" : "outline"} className={big} onClick={() => setMode("receive")}><PackagePlus className="mr-2 h-4 w-4" aria-hidden />Receive stock</Button>
                <Button type="button" role="radio" aria-checked={mode === "count"} variant={mode === "count" ? "default" : "outline"} className={big} onClick={() => setMode("count")}><Scale className="mr-2 h-4 w-4" aria-hidden />Stock count</Button>
              </div>
            )}
            {mode === "count" && product && product.lots.length > 1 && (
              <div className="space-y-1">
                <Label htmlFor="scan-lot">Which delivery are you counting</Label>
                <Select value={lot?.id} onValueChange={setLotId}>
                  <SelectTrigger id="scan-lot" className={big}><SelectValue /></SelectTrigger>
                  <SelectContent>{product.lots.map((l) => <SelectItem key={l.id} value={l.id}>Received {when(l.created_at)} · {l.quantity} in stock</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor="scan-qty">{mode === "receive" ? "How many arrived" : "How many are on the shelf"}</Label>
              <Input id="scan-qty" className="h-14 text-2xl font-semibold tabular-nums" type="number" inputMode="numeric" min="0" step="1" autoFocus value={qty} onChange={(e) => setQty(e.target.value)} aria-describedby="scan-qty-result" />
              <p id="scan-qty-result" role="status" className={`text-sm ${qty.trim() !== "" && outcome.error ? "text-destructive" : "text-muted-foreground"}`}>
                {qty.trim() === "" ? (mode === "receive" ? "Adds a delivery to what is in stock." : "Replaces the number in stock with what you counted.")
                  : outcome.error ?? <>{mode === "count" ? lot?.quantity ?? 0 : product?.total ?? 0} in stock → <span className="font-semibold text-foreground">{outcome.after}</span></>}
              </p>
            </div>
            {pick.type === "new" && !hidePrices && (
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1"><Label htmlFor="scan-cost">Cost each, inc VAT (£)</Label><Input id="scan-cost" type="number" inputMode="decimal" min="0" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} /></div>
                <div className="space-y-1"><Label htmlFor="scan-sale">Selling price (£)</Label><Input id="scan-sale" type="number" inputMode="decimal" min="0" step="0.01" value={sale} onChange={(e) => setSale(e.target.value)} /></div>
                <div className="col-span-2 space-y-1"><Label htmlFor="scan-vat">VAT on the purchase</Label>
                  <Select value={vat} onValueChange={setVat}><SelectTrigger id="scan-vat"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="standard_20">Standard 20%</SelectItem><SelectItem value="margin_scheme">Margin scheme</SelectItem><SelectItem value="no_vat">No VAT</SelectItem></SelectContent></Select></div>
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row-reverse">
              <Button type="submit" className={`${big} flex-1`} disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                {saving ? "Saving…" : mode === "receive" ? "Add to stock" : "Save count"}
              </Button>
              <Button type="button" variant="outline" className={big} disabled={saving} onClick={back}>{startAt === "search" ? <><Search className="mr-2 h-4 w-4" aria-hidden />Search another</> : <><ScanBarcode className="mr-2 h-4 w-4" aria-hidden />Scan another</>}</Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
