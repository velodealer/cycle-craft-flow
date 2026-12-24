import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Cog, PackagePlus, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useAuth } from "@/hooks/useAuth";
import { hidesFinancials } from "@/lib/staffRoles";
import { gbp } from "@/lib/partsStock";
import { customerPrice, highlightParts, PRICE_PROBLEM_TEXT, priceProblem, stockLabel, tradeIncVat, type SupplierPart } from "@/lib/supplierPricing";
import { archiveSupplier, listImports, listSupplierFilters, listSuppliers, searchSupplierParts, suppliersKey, type PartsSupplier, type SupplierSort, type SupplierStockFilter } from "@/services/supplierParts";
import { SupplierDialog, UploadPriceListDialog } from "@/components/parts/SupplierDialogs";
import { PartPicture, SupplierPartDetailsDialog } from "@/components/parts/SupplierPartDetails";
import { ScanStockSheet } from "@/components/parts/ScanStockSheet";

const PAGE_SIZE = 50;
const MONEY_SORTS: { value: SupplierSort; label: string }[] = [
  { value: "trade_asc", label: "Trade price (low–high)" }, { value: "trade_desc", label: "Trade price (high–low)" },
  { value: "retail_asc", label: "Retail price (low–high)" }, { value: "retail_desc", label: "Retail price (high–low)" },
];
const SORTS: { value: SupplierSort; label: string }[] = [
  { value: "name_asc", label: "Name (A–Z)" }, { value: "name_desc", label: "Name (Z–A)" },
  { value: "code_asc", label: "Part code (A–Z)" }, { value: "code_desc", label: "Part code (Z–A)" },
];
const ALL = "__all__";

function Highlight({ text, query }: { text: string; query: string }) {
  return <>{highlightParts(text, query).map((piece, i) => (piece.hit ? <strong key={i} className="font-bold">{piece.text}</strong> : <span key={i}>{piece.text}</span>))}</>;
}

/** Save a supplier part into the component library so it can be picked on a bike's specification. */
function AddToComponentsDialog({ part, onOpenChange }: { part: SupplierPart | null; onOpenChange: (o: boolean) => void }) {
  const cats = useQuery({ queryKey: ["component-categories"], queryFn: async () => { const { data, error } = await supabase.from("component_categories").select("id, name").order("sort_order"); if (error) throw error; return data ?? []; }, enabled: !!part, staleTime: 5 * 60_000 });
  const [categoryId, setCategoryId] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { setCategoryId(""); }, [part?.id]);
  const save = async () => {
    if (!part || !categoryId) return void toast.error("Choose what kind of component it is");
    setSaving(true);
    const { error } = await supabase.from("components").insert({ category_id: categoryId, brand: part.brand?.trim() || "Unbranded", model: part.name.slice(0, 300), mpn: part.product_code, source: "manual" } as any);
    setSaving(false);
    if (error?.code === "23505") return void toast.error("That part is already in your components.");
    if (error) return void toast.error(error.message);
    toast.success(`${part.name} added to components`); onOpenChange(false);
  };
  return (
    <Dialog open={!!part} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Add to components</DialogTitle><DialogDescription className="break-words">{part?.name}</DialogDescription></DialogHeader>
        <div className="space-y-1">
          <Label htmlFor="sup-comp-cat">Kind of component</Label>
          <Select value={categoryId} onValueChange={setCategoryId}>
            <SelectTrigger id="sup-comp-cat"><SelectValue placeholder={cats.isLoading ? "Loading…" : "Choose"} /></SelectTrigger>
            <SelectContent>{(cats.data ?? []).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
          </Select>
          {cats.isError && <p className="text-sm text-destructive">Kinds didn't load. <Button variant="link" size="sm" className="h-auto p-0" onClick={() => cats.refetch()}>Retry</Button></p>}
        </div>
        <DialogFooter><Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>Cancel</Button><Button disabled={saving || !categoryId} onClick={save}>{saving ? "Adding…" : "Add to components"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Supplier price lists: add suppliers, upload their files, search every part, and send one to stock or to components. */
export default function SupplierPartsTab() {
  const { roles, hasRole } = useAuth();
  const hidePrices = hidesFinancials(roles);
  const canManage = hasRole("admin", "owner", "accountant");
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const setParam = (patch: Record<string, string | null>) => setParams((p) => {
    const n = new URLSearchParams(p);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    return n;
  }, { replace: true });

  const suppliersQ = useQuery({ queryKey: suppliersKey, queryFn: listSuppliers });
  const suppliers = suppliersQ.data ?? [];
  const supplier = suppliers.find((s) => s.id === params.get("s")) ?? null;
  const search = params.get("q") ?? "";
  const page = Math.max(1, Number(params.get("p")) || 1);
  const delisted = params.get("old") === "1";
  const brand = params.get("b") ?? "", category = params.get("cat") ?? "";
  const stockFilter = (params.get("st") === "in" || params.get("st") === "out" ? params.get("st") : null) as SupplierStockFilter | null;
  const sorts = hidePrices ? SORTS : [...SORTS, ...MONEY_SORTS];
  const sort: SupplierSort = sorts.find((o) => o.value === params.get("sort"))?.value ?? "name_asc";
  const hasFilters = !!(search || brand || category || stockFilter || delisted);
  const [text, setText] = useState(search);
  useEffect(() => { setText(search); }, [search]);
  useEffect(() => {
    const t = setTimeout(() => { if (text.trim() !== search) setParam({ q: text.trim() || null, p: null }); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const filtersQ = useQuery({ queryKey: ["parts-supplier-filters", supplier?.id ?? "all", delisted], queryFn: () => listSupplierFilters({ supplierId: supplier?.id ?? null, includeDelisted: delisted }), enabled: suppliers.length > 0, staleTime: 60_000 });
  const partsQ = useQuery({
    queryKey: ["parts-supplier-list", supplier?.id ?? "all", search, page, delisted, brand, category, stockFilter, sort],
    queryFn: ({ signal }) => searchSupplierParts({ query: search, supplierId: supplier?.id ?? null, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE, includeDelisted: delisted, brand: brand || null, category: category || null, stock: stockFilter, sort }, signal),
    enabled: suppliers.length > 0, placeholderData: keepPreviousData,
  });
  const closest = !!partsQ.data?.fuzzy;
  const total = closest ? partsQ.data!.rows.length : partsQ.data?.total ?? 0, pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const historyQ = useQuery({ queryKey: ["supplier-imports", supplier?.id], queryFn: () => listImports(supplier!.id), enabled: !!supplier });

  const [dialog, setDialog] = useState<{ type: "supplier" | "upload" | "remove"; supplier: PartsSupplier | null } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [viewing, setViewing] = useState<SupplierPart | null>(null);
  const [toStock, setToStock] = useState<SupplierPart | null>(null);
  const [toComponent, setToComponent] = useState<SupplierPart | null>(null);
  const refresh = () => ["parts-suppliers", "parts-supplier-list", "parts-supplier-filters", "parts-supplier-search", "supplier-imports"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const remove = async () => {
    if (!dialog?.supplier) return;
    setRemoving(true);
    try { await archiveSupplier(dialog.supplier.id); toast.success(`${dialog.supplier.name} removed`); setDialog(null); setParam({ s: null, p: null }); refresh(); }
    catch (e) { toast.error((e as Error).message); } finally { setRemoving(false); }
  };
  const when = (d: string) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
  const clearFilters = () => { setText(""); setParam({ q: null, b: null, cat: null, st: null, old: null, p: null }); };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[70ch] text-sm text-muted-foreground">Your suppliers' price lists. Press a part's name to see its pictures and everything the supplier's file says about it, then add it to stock or to your components.</p>
        {canManage && <Button onClick={() => setDialog({ type: "supplier", supplier: null })}><Plus className="mr-1 h-4 w-4" />Add supplier</Button>}
      </div>

      {suppliersQ.isLoading ? <div className="space-y-2" role="status" aria-label="Loading suppliers">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        : suppliersQ.isError ? <Card className="p-4 text-sm text-destructive">Suppliers didn't load. <Button variant="outline" size="sm" className="ml-2" disabled={suppliersQ.isFetching} onClick={() => suppliersQ.refetch()}>Retry</Button></Card>
        : suppliers.length === 0 ? (
          <Card className="p-6 text-sm text-muted-foreground">{canManage ? "No suppliers yet. Add a supplier, then upload the price list they send you (CSV or Excel)." : "No supplier price lists have been added yet. An owner, admin or accountant can add them."}</Card>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by supplier">
              <Button variant={!supplier ? "default" : "outline"} size="sm" aria-pressed={!supplier} onClick={() => setParam({ s: null, b: null, cat: null, p: null })}>All suppliers</Button>
              {suppliers.map((s) => (
                <Button key={s.id} variant={supplier?.id === s.id ? "default" : "outline"} size="sm" aria-pressed={supplier?.id === s.id} onClick={() => setParam({ s: s.id, b: null, cat: null, p: null })}>
                  {s.name}{s.last_import_rows != null ? ` (${s.last_import_rows.toLocaleString("en-GB")})` : ""}
                </Button>
              ))}
            </div>

            {supplier && (
              <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <h2 className="font-semibold">{supplier.name}{supplier.account_code ? ` (${supplier.account_code})` : ""}</h2>
                  <p className="text-sm text-muted-foreground">
                    {supplier.last_import_at ? `Updated ${when(supplier.last_import_at)} from ${supplier.last_import_file ?? "a file"} · ${(supplier.last_import_rows ?? 0).toLocaleString("en-GB")} parts` : "No price list uploaded yet."}
                  </p>
                </div>
                {canManage && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button onClick={() => setDialog({ type: "upload", supplier })}><Upload className="mr-1 h-4 w-4" />Upload price list</Button>
                    <Button variant="outline" size="icon" aria-label={`Edit ${supplier.name}`} onClick={() => setDialog({ type: "supplier", supplier })}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="outline" size="icon" aria-label={`Remove ${supplier.name}`} onClick={() => setDialog({ type: "remove", supplier })}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                )}
              </Card>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Input className="min-w-[220px] flex-1 sm:max-w-xs" type="search" placeholder="Search name, code, barcode, brand…" aria-label="Search supplier parts" value={text} onChange={(e) => setText(e.target.value)} />
                <Select value={brand || ALL} onValueChange={(v) => setParam({ b: v === ALL ? null : v, p: null })}>
                  <SelectTrigger className="w-[165px]" aria-label="Filter by brand"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value={ALL}>All brands</SelectItem>{(filtersQ.data?.brands ?? []).map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={category || ALL} onValueChange={(v) => setParam({ cat: v === ALL ? null : v, p: null })}>
                  <SelectTrigger className="w-[180px]" aria-label="Filter by category"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value={ALL}>All categories</SelectItem>{(filtersQ.data?.categories ?? []).map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={stockFilter ?? ALL} onValueChange={(v) => setParam({ st: v === ALL ? null : v, p: null })}>
                  <SelectTrigger className="w-[170px]" aria-label="Filter by supplier's stock"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value={ALL}>Any supplier stock</SelectItem><SelectItem value="in">In stock at supplier</SelectItem><SelectItem value="out">Out at supplier</SelectItem></SelectContent>
                </Select>
                <Select value={sort} onValueChange={(v) => setParam({ sort: v === "name_asc" ? null : v, p: null })}>
                  <SelectTrigger className="w-[190px]" aria-label="Sort parts"><SelectValue /></SelectTrigger>
                  <SelectContent>{sorts.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant={delisted ? "default" : "outline"} aria-pressed={delisted} onClick={() => setParam({ old: delisted ? null : "1", p: null })}>Include no longer listed</Button>
                  {hasFilters && <Button size="sm" variant="ghost" onClick={clearFilters}><X className="mr-1 h-3.5 w-3.5" />Clear filters</Button>}
                </div>
                {partsQ.data && <p className="text-sm text-muted-foreground" role="status">{total === 0 ? "0 parts" : closest ? `No exact match for "${search}". These are the ${total} closest parts.` : `Showing ${((page - 1) * PAGE_SIZE + 1).toLocaleString("en-GB")}–${Math.min(total, page * PAGE_SIZE).toLocaleString("en-GB")} of ${total.toLocaleString("en-GB")} parts`}</p>}
              </div>
            </div>

            {partsQ.isLoading ? <div className="space-y-2" role="status" aria-label="Loading supplier parts">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
              : partsQ.isError ? <Card className="p-4 text-sm text-destructive">Supplier parts didn't load. <Button variant="outline" size="sm" className="ml-2" disabled={partsQ.isFetching} onClick={() => partsQ.refetch()}>Retry</Button></Card>
              : (partsQ.data?.rows.length ?? 0) === 0 ? (
                <Card className="p-6 text-sm text-muted-foreground">{supplier && !supplier.last_import_at ? "No price list uploaded for this supplier yet." : hasFilters ? "No parts match the current filters." : !supplier ? "No supplier parts uploaded yet. Pick a supplier above to upload their price list." : "This price list is empty."}</Card>
              ) : (
                <ul className={`divide-y divide-border rounded-md border border-border transition-opacity ${partsQ.isPlaceholderData ? "opacity-60" : ""}`} aria-busy={partsQ.isFetching}>
                  {partsQ.data!.rows.map((p) => {
                    const price = hidePrices ? null : customerPrice(p, p), problem = hidePrices ? null : priceProblem(p, p), stock = stockLabel(p.stock);
                    return (
                      <li key={p.id} className="flex flex-col gap-3 p-3 md:flex-row md:items-center">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <PartPicture url={p.image_url} alt="" className="h-12 w-12" />
                          <div className="min-w-0">
                            <button type="button" className="block text-left font-medium break-words hover:underline focus-visible:underline focus-visible:outline-none" onClick={() => setViewing(p)}><Highlight text={p.name} query={search} /></button>
                            <span className="block text-xs text-muted-foreground break-words">{[p.product_code, !supplier && p.supplier_name, p.brand, p.category, p.barcode, p.vat_exempt && "No VAT", stock && !stock.out && stock.text].filter(Boolean).join(" · ")}</span>
                            {p.delisted_at && <Badge variant="secondary" className="mt-1 mr-1">No longer listed</Badge>}
                            {stock?.out && <Badge variant="outline" className="mt-1">{stock.text}</Badge>}
                          </div>
                        </div>
                        {!hidePrices && (
                          <dl className="grid grid-cols-3 gap-3 text-sm tabular-nums md:w-72 md:shrink-0 md:text-right">
                            <div><dt className="text-xs text-muted-foreground">Trade</dt><dd>{gbp(p.trade_price)}{!p.vat_exempt && !p.trade_includes_vat && <span className="block text-xs text-muted-foreground">{gbp(tradeIncVat(p, p))} inc VAT</span>}</dd></div>
                            <div><dt className="text-xs text-muted-foreground">Retail</dt><dd>{gbp(p.srp)}</dd></div>
                            <div><dt className="text-xs text-muted-foreground">Selling</dt><dd className="font-semibold">{price != null ? gbp(price) : <span className="text-xs font-normal text-muted-foreground" title={PRICE_PROBLEM_TEXT[problem!]}>By hand</span>}</dd></div>
                          </dl>
                        )}
                        <div className="flex gap-2 md:shrink-0">
                          <Button size="sm" variant="outline" disabled={!!p.delisted_at} onClick={() => setToStock(p)}><PackagePlus className="mr-1 h-4 w-4" />Add to stock</Button>
                          <Button size="sm" variant="outline" onClick={() => setToComponent(p)}><Cog className="mr-1 h-4 w-4" />Add to components</Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

            {total > PAGE_SIZE && !closest && (
              <nav aria-label="Pagination" className="flex items-center justify-end gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setParam({ p: page - 1 <= 1 ? null : String(page - 1) })}><ChevronLeft className="mr-1 h-4 w-4" />Previous</Button>
                <span className="text-sm tabular-nums">Page {page.toLocaleString("en-GB")} of {pages.toLocaleString("en-GB")}</span>
                <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setParam({ p: String(page + 1) })}>Next<ChevronRight className="ml-1 h-4 w-4" /></Button>
              </nav>
            )}

            {supplier && (
              <details className="rounded-md border border-border p-3 text-sm">
                <summary className="cursor-pointer font-medium">Upload history</summary>
                {historyQ.isError ? <p className="mt-2 text-destructive">Upload history didn't load. <Button variant="outline" size="sm" className="ml-2" onClick={() => historyQ.refetch()}>Retry</Button></p>
                  : <ul className="mt-2 divide-y divide-border text-muted-foreground">
                      {historyQ.data?.length ? historyQ.data.map((i) => <li key={i.id} className="py-2">
                        <span className="font-medium text-foreground">{i.file_name}</span>{i.finished_at && ` · ${when(i.finished_at)}`}
                        <span className="block text-xs">{i.price_only
                          ? `Prices only · ${i.row_count?.toLocaleString("en-GB")} parts matched · ${i.changed_count} prices changed`
                          : `${i.row_count?.toLocaleString("en-GB")} parts · ${i.new_count} new · ${i.changed_count} prices changed · ${i.delisted_count} no longer listed`}{i.created_by_name && ` · ${i.created_by_name}`}</span>
                      </li>) : <li className="py-2">{historyQ.isLoading ? "Loading…" : "No files uploaded yet."}</li>}
                    </ul>}
              </details>
            )}
          </>
        )}

      <SupplierDialog supplier={dialog?.type === "supplier" ? dialog.supplier : null} open={dialog?.type === "supplier"} onOpenChange={(o) => !o && setDialog(null)}
        onSaved={(s) => { refresh(); setParam({ s: s.id, p: null }); }} />
      <UploadPriceListDialog supplier={dialog?.type === "upload" ? dialog.supplier : null} open={dialog?.type === "upload"} onOpenChange={(o) => !o && setDialog(null)} onSaved={refresh} />
      <SupplierPartDetailsDialog part={viewing} hidePrices={hidePrices} pictureBase={suppliers.find((s) => s.id === viewing?.supplier_id)?.image_base_url} onOpenChange={(o) => !o && setViewing(null)} />
      <ScanStockSheet open={!!toStock} initial={toStock} startAt="search" hidePrices={hidePrices} onOpenChange={(o) => !o && setToStock(null)} onSaved={() => qc.invalidateQueries({ queryKey: ["parts"] })} />
      <AddToComponentsDialog part={toComponent} onOpenChange={(o) => !o && setToComponent(null)} />
      <AlertDialog open={dialog?.type === "remove"} onOpenChange={(o) => !o && setDialog(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Remove {dialog?.supplier?.name}?</AlertDialogTitle>
            <AlertDialogDescription>Their parts will no longer come up in searches or when scanning. Stock already received from them keeps its details.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={removing}>Keep supplier</AlertDialogCancel>
            <AlertDialogAction disabled={removing} onClick={(e) => { e.preventDefault(); remove(); }}>Remove {dialog?.supplier?.name}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
