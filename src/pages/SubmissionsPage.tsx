import { useCallback, useEffect, useState } from 'react';
import { useWalkthrough } from '@/hooks/useWalkthrough';
import ExampleSubmission from '@/components/walkthrough/ExampleSubmission';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader, Panel, EmptyState } from '@/components/velo/PageShell';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loader2, Bike, Ban, Eye, Pencil, ArrowLeftRight, CheckCircle2, AlertTriangle, ImageOff } from 'lucide-react';
import { cardSummary, formAnswers, isSectionedForm, submissionSections, websiteBikeHandle, type AnswerRow } from '../../supabase/functions/_shared/submission-answers';
import SpokesLookup from '@/components/management/SpokesLookup';
import { describeLinkResult, saveCatalogBike, upsertComponentsForBike } from '@/lib/spokes';
import { submissionBikeFields, submissionSpokesQuery, type SubmissionSpokesSelection } from '@/lib/partExchangeSpokes';
import { logActivity } from '@/lib/activity';
import { useAuth } from '@/hooks/useAuth';
import { hidesFinancials } from '@/lib/staffRoles';
import { toast } from 'sonner';
import BikeThumbnail from '@/components/bike/BikeThumbnail';
import EbayPriceCheck from '@/components/EbayPriceCheck';
import { defaultSearch } from '../../supabase/functions/_shared/ebay-price-check';
import {
  listSubmissions,
  updateSubmissionStatus,
  convertSubmissionToBike,
  convertSubmissionToPartEx,
  listStockBikesForPartEx,
  type StockBikeOption,
  type TypeformSubmission,
} from '@/services/typeform';

const STATUS_LABELS: Record<string, string> = {
  new: 'New',
  reviewed: 'Reviewed',
  converted: 'Converted',
  rejected: 'Rejected',
};

function SubmissionJourney({ status }: { status: string }) {
  const last = status === 'rejected' ? 'Rejected' : 'Bike created';
  const steps = ['Received', 'Reviewed', last];
  const reached = status === 'new' ? 0 : status === 'reviewed' ? 1 : 2;
  return (
    <ol className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-2 text-xs" aria-label="Submission progress">
      {steps.map((label, i) => {
        const done = i <= reached;
        const tone = done
          ? i === 2 && status === 'rejected'
            ? 'bg-destructive text-destructive-foreground'
            : 'bg-primary text-primary-foreground'
          : 'bg-muted text-muted-foreground';
        return (
          <li key={label} className="flex items-center gap-1">
            <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold ${tone}`}>
              {i + 1}
            </span>
            <span className={done ? 'font-medium' : 'text-muted-foreground'}>{label}</span>
            {i < steps.length - 1 && <span className={`mx-1 h-px w-4 sm:w-8 ${i < reached ? 'bg-primary' : 'bg-border'}`} />}
          </li>
        );
      })}
    </ol>
  );
}

const REJECT_REASONS = [
  'Asking price too high',
  'Not a brand/model we stock',
  'Condition too poor',
  'Too old',
  'Wrong size / low demand',
  'Customer unresponsive',
  'Customer declined our offer',
  'Duplicate submission',
  'Spam / test',
  'Other',
];

function statusVariant(status: string) {
  if (status === 'converted') return 'default';
  if (status === 'rejected') return 'destructive';
  if (status === 'reviewed') return 'outline';
  return 'secondary';
}

function formatPrice(price: number | null) {
  return price != null ? `£${price.toLocaleString('en-GB')}` : '—';
}

/** A customer's photo, or a plain notice when the browser cannot load it. */
function SubmissionPhoto({ url, index }: { url: string; index: number }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-md border bg-muted p-1 text-center text-[11px] leading-tight text-muted-foreground">
        <ImageOff className="h-4 w-4" aria-hidden="true" />
        Photo could not be loaded
      </div>
    );
  }
  return <img src={url} alt={`Submission photo ${index + 1}`} className="h-24 w-24 rounded-md border object-cover" loading="lazy" onError={() => setFailed(true)} />;
}

function AnswerList({ rows }: { rows: AnswerRow[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
      {rows.map((row, i) => (
        <div key={`${row.ref}-${i}`}>
          <dt className="text-xs text-muted-foreground">{row.title}</dt>
          <dd className="whitespace-pre-wrap break-words">
            {row.href ? (
              <a href={row.href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">{row.value}</a>
            ) : row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const catalogIdOf = (sub: TypeformSubmission | null) => {
  const id = sub?.raw_payload?.form_response?.hidden?.catalog_id;
  return typeof id === 'string' && /^[\w.-]{1,120}$/.test(id) ? id : undefined;
};

export default function SubmissionsPage() {
  const { roles } = useAuth();
  const financialsHidden = hidesFinancials(roles);
  const navigate = useNavigate();
  const [submissions, setSubmissions] = useState<TypeformSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('new');
  const [textFilter, setTextFilter] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TypeformSubmission | null>(null);
  const [rejectTarget, setRejectTarget] = useState<TypeformSubmission | null>(null);
  const walkthrough = useWalkthrough();
  // Look-only tour: show an example enquiry when the dealership has none yet.
  const showExample = walkthrough.state.active && walkthrough.state.stage === 'submissions_tour';
  const [pxTarget, setPxTarget] = useState<TypeformSubmission | null>(null);
  const [pxStock, setPxStock] = useState<StockBikeOption[]>([]);
  const [pxStockLoading, setPxStockLoading] = useState(false);
  const [pxBikeId, setPxBikeId] = useState('');
  const [pxValue, setPxValue] = useState('');
  const [pxSpokes, setPxSpokes] = useState<SubmissionSpokesSelection | null>(null);
  const [showPxSpokes, setShowPxSpokes] = useState(false);

  const openPartEx = async (sub: TypeformSubmission) => {
    setPxTarget(sub);
    setPxBikeId('');
    setPxSpokes(null);
    setPxValue(sub.asking_price ? String(sub.asking_price) : '');
    // The customer's own 99 Spokes pick opens as the suggestion; staff still confirm it.
    setShowPxSpokes(Boolean(catalogIdOf(sub)));
    setPxStockLoading(true);
    try {
      const stock = await listStockBikesForPartEx();
      setPxStock(stock);
      // Preselect the bike the customer was looking at on the website; staff can change it.
      const handle = websiteBikeHandle(sub.raw_payload?.form_response?.hidden?.bike_url);
      const wanted = handle ? stock.find((b) => b.shopify_handle?.toLowerCase() === handle) : undefined;
      if (wanted) setPxBikeId(wanted.id);
    } catch (e) {
      toast.error(`Could not load stock bikes: ${(e as Error).message}`);
    } finally {
      setPxStockLoading(false);
    }
  };

  const handlePartEx = async () => {
    if (!pxTarget) return;
    const stock = pxStock.find((b) => b.id === pxBikeId);
    const allowance = Number(pxValue);
    if (!stock || !(allowance > 0)) return;
    const sub = pxTarget;
    const selectedSpokes = pxSpokes;
    const details = submissionBikeFields(sub, selectedSpokes);
    setBusyId(sub.id);
    try {
      const { bikeId: newId, customerId } = await convertSubmissionToPartEx(sub, stock, allowance, selectedSpokes);
      if (selectedSpokes) {
        try {
          await saveCatalogBike(selectedSpokes.raw, selectedSpokes.mapped);
          const link = await upsertComponentsForBike(newId, selectedSpokes.mapped.components);
          if (link.failed.length) {
            toast.warning(`Bike created, but some parts were not added: ${describeLinkResult(link)}`);
          } else {
            toast.success(`Full 99 Spokes specification saved — ${link.linked} parts linked`);
          }
        } catch (error) {
          toast.warning(`Bike created, but its 99 Spokes parts were not added: ${(error as Error).message}`);
        }
      }
      const label = `${stock.reference ? stock.reference + ' · ' : ''}${stock.make} ${stock.model}`;
      logActivity(stock.id, {
        kind: 'sale',
        action: 'part_exchange_agreed',
        summary: `Part exchange agreed: ${details.make ?? ''} ${details.model ?? ''} at £${allowance.toFixed(2)}`.trim(),
        detail: { part_exchange_bike_id: newId, submission_id: sub.id },
      });
      logActivity(newId, {
        kind: 'bike',
        action: 'part_exchange_in',
        summary: `Taken in part exchange against ${label} at £${allowance.toFixed(2)}`,
        detail: { against_bike_id: stock.id, submission_id: sub.id },
      });
      toast.success('Part exchange bike created — now raise the invoice for the stock bike');
      setSubmissions((prev) => prev.map((s) => (s.id === sub.id ? { ...s, status: 'converted', bike_id: newId } : s)));
      setPxTarget(null);
      const qs = new URLSearchParams({
        pxBike: newId,
        pxMake: details.make ?? '',
        pxModel: details.model ?? '',
        pxValue: String(allowance),
        ...(customerId ? { customer: customerId } : {}),
      });
      navigate(`/bikes/${stock.id}?${qs.toString()}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };
  const [rejectReason, setRejectReason] = useState('');
  const [rejectCategory, setRejectCategory] = useState('');

  const load = useCallback(async () => {
    try {
      const rows = await listSubmissions(statusFilter, textFilter);
      setSubmissions(rows);
    } catch (e) {
      toast.error(`Could not load submissions: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, textFilter]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  const handleCreateBike = async (sub: TypeformSubmission) => {
    setBusyId(sub.id);
    try {
      const bikeId = await convertSubmissionToBike(sub);
      toast.success('Bike created and waiting for intake');
      setSubmissions((prev) => prev.map((s) => (s.id === sub.id ? { ...s, status: 'converted', bike_id: bikeId } : s)));
      navigate(`/bikes/${bikeId}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkReviewed = async (sub: TypeformSubmission) => {
    setBusyId(sub.id);
    try {
      await updateSubmissionStatus(sub.id, 'reviewed');
      setSubmissions((prev) => prev.map((s) => (s.id === sub.id ? { ...s, status: 'reviewed' } : s)));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    setBusyId(rejectTarget.id);
    try {
      const detail = rejectReason.trim();
      const note = rejectCategory === 'Other' ? `Other: ${detail}` : detail ? `${rejectCategory}: ${detail}` : rejectCategory;
      await updateSubmissionStatus(rejectTarget.id, 'rejected', note);
      setSubmissions((prev) => prev.map((s) => (s.id === rejectTarget.id ? { ...s, status: 'rejected', notes: note } : s)));
      const wasRejected = rejectTarget.status === 'rejected';
      setRejectTarget(null);
      setRejectReason('');
      setRejectCategory('');
      toast.success(wasRejected ? 'Rejection reason updated' : 'Submission rejected');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const openReject = (sub: TypeformSubmission) => {
    const saved = sub.status === 'rejected' ? sub.notes ?? '' : '';
    let category = '';
    let detail = '';
    if (saved.startsWith('Other: ')) {
      category = 'Other';
      detail = saved.slice('Other: '.length);
    } else {
      const idx = saved.indexOf(': ');
      const head = idx > 0 ? saved.slice(0, idx) : saved;
      if (REJECT_REASONS.includes(head) && head !== 'Other') {
        category = head;
        detail = idx > 0 ? saved.slice(idx + 2) : '';
      } else if (saved) {
        category = saved;
      }
    }
    setRejectCategory(category);
    setRejectReason(detail);
    setRejectTarget(sub);
  };

  const openDetail = (sub: TypeformSubmission) => {
    setDetail(sub);
  };

  const closeDetail = () => setDetail(null);

  const detailResponse = detail?.raw_payload?.form_response;
  const detailCard = detail ? cardSummary(detailResponse, detail.photo_urls?.length ?? 0) : null;
  const detailSections = detail ? submissionSections(detailResponse, financialsHidden) : [];
  const detailAnswers = detail ? formAnswers(detailResponse, financialsHidden) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Submissions"
        density="bench"
        description="Bike sale and part-exchange enquiries received from your forms."
        actions={
          <>
          <Input
            placeholder="Search customer, bike, frame…"
            value={textFilter}
            onChange={(e) => setTextFilter(e.target.value)}
            className="w-56"
          />
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="new">New</SelectItem>
              <SelectItem value="reviewed">Reviewed</SelectItem>
              <SelectItem value="converted">Converted</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="all">All</SelectItem>
            </SelectContent>
          </Select>
          </>
        }
      />

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading submissions…
        </div>
      ) : submissions.length === 0 && showExample ? (
        <ExampleSubmission />
      ) : submissions.length === 0 ? (
        <Panel bodyClassName="p-0">
          <EmptyState
            fact="No submissions here yet."
            fix="Connect a form in Settings → Integrations and responses land in this queue."
          />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2" data-tour="submissions-list">
          {submissions.map((sub, subIndex) => {
            const card = cardSummary(sub.raw_payload?.form_response, sub.photo_urls?.length ?? 0);
            // An item's value and a part exchange figure are money answers; a bike's asking price is not.
            const askingShown = !(financialsHidden && (card.item || card.priceIsMoneyAnswer));
            return (
            <Card key={sub.id}>
              <CardContent className="p-4">
                <div className="flex gap-4">
                  <BikeThumbnail photos={sub.photo_urls} alt={sub.bike_make ?? 'Bike photo'} className="h-20 w-20" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">
                        {card.item ? card.item.title : [sub.bike_make, sub.bike_model].filter(Boolean).join(' ') || 'Unknown bike'}
                      </span>
                      {sub.bike_year && <Badge variant="outline">{sub.bike_year}</Badge>}
                      {sub.submission_type && (
                        <Badge variant={sub.submission_type === 'part_exchange' ? 'default' : 'secondary'}>
                          {sub.submission_type === 'part_exchange' ? 'Part exchange' : 'Sale'}
                        </Badge>
                      )}
                      <Badge variant={statusVariant(sub.status)}>{STATUS_LABELS[sub.status] ?? sub.status}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {sub.customer_name || 'Unknown customer'}
                      {sub.customer_email ? ` · ${sub.customer_email}` : ''}
                      {sub.customer_phone ? ` · ${sub.customer_phone}` : ''}
                    </p>
                    <p className="text-sm">
                      {askingShown && <>Asking <span className="font-medium">{formatPrice(card.item ? card.item.value : sub.asking_price)}</span></>}
                      {sub.frame_number ? `${askingShown ? ' · ' : ''}Frame ${sub.frame_number}` : ''}
                      {sub.postcode ? `${askingShown || sub.frame_number ? ' · ' : ''}${sub.postcode}` : ''}
                    </p>
                    {!card.item && (card.size || card.condition) && (
                      <p className="text-sm">
                        {[card.size && `Size ${card.size}`, card.condition && `Condition: ${card.condition}`].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {card.wants && <p className="text-sm">Wants: <span className="font-medium">{card.wants}</span></p>}
                    {card.badges.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {card.badges.map((badge) => (
                          <Badge key={badge} variant="outline" className="border-amber-500 bg-amber-50 text-amber-900">
                            <AlertTriangle className="mr-1 h-3 w-3" aria-hidden="true" />{badge}
                          </Badge>
                        ))}
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {new Date(sub.submitted_at).toLocaleString('en-GB')}
                      {sub.bike_id ? ` · Bike created` : ''}
                    </p>

                    <SubmissionJourney status={sub.status} />
                    {sub.status === 'rejected' && sub.notes && (
                      <p className="mt-1 text-xs text-muted-foreground">Reason: {sub.notes}</p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={() => openDetail(sub)}>
                        <Eye className="mr-2 h-4 w-4" /> View
                      </Button>
                      {sub.status === 'new' && (
                        <Button size="sm" onClick={() => handleMarkReviewed(sub)} disabled={busyId === sub.id}>
                          Mark reviewed
                        </Button>
                      )}
                      {!card.item && sub.status !== 'converted' && sub.status !== 'rejected' && (
                        <Button
                          size="sm"
                          variant={sub.status === 'new' ? 'outline' : 'default'}
                          onClick={() => handleCreateBike(sub)}
                          data-tour={subIndex === 0 ? 'submission-create-bike' : undefined}
                          disabled={busyId === sub.id || sub.status === 'new'}
                          title={sub.status === 'new' ? 'Mark reviewed first' : undefined}
                        >
                          {busyId === sub.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Bike className="mr-2 h-4 w-4" />}
                          Create bike
                        </Button>
                      )}
                      {!financialsHidden && !card.item && sub.status !== 'converted' && sub.status !== 'rejected' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openPartEx(sub)}
                          data-tour={subIndex === 0 ? 'submission-part-ex' : undefined}
                          disabled={busyId === sub.id || sub.status === 'new'}
                          title={sub.status === 'new' ? 'Mark reviewed first' : undefined}
                        >
                          <ArrowLeftRight className="mr-2 h-4 w-4" /> Part ex
                        </Button>
                      )}
                      {sub.status !== 'converted' && sub.status !== 'rejected' && (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => openReject(sub)}
                          data-tour={subIndex === 0 ? 'submission-reject' : undefined}
                          disabled={sub.status === 'new'}
                          title={sub.status === 'new' ? 'Mark reviewed first' : undefined}
                        >
                          <Ban className="mr-2 h-4 w-4" /> Reject
                        </Button>
                      )}
                      {sub.status === 'rejected' && (
                        <Button variant="outline" size="sm" onClick={() => openReject(sub)} disabled={busyId === sub.id}>
                          {busyId === sub.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Pencil className="mr-2 h-4 w-4" />}
                          Edit reason
                        </Button>
                      )}
                      {sub.status === 'new' && (
                        <span className="self-center text-xs text-muted-foreground">Review first to create or reject</span>
                      )}
                      {sub.bike_id && (
                        <Button variant="outline" size="sm" onClick={() => navigate(`/bikes/${sub.bike_id}`)}>
                          Open bike
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
            );
          })}
        </div>
      )}

      <Dialog open={Boolean(detail)} onOpenChange={(open) => !open && closeDetail()}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {detailCard?.item?.title || [detail.bike_make, detail.bike_model].filter(Boolean).join(' ') || 'Submission'}
                </DialogTitle>
                <DialogDescription>
                  {detail.customer_name || 'Unknown customer'} ·{' '}
                  {new Date(detail.submitted_at).toLocaleString('en-GB')}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <EbayPriceCheck
                  query={defaultSearch([detail.bike_year, detail.bike_make, detail.bike_model]) || defaultSearch([detailCard?.item?.title])}
                  condition="used"
                />
                {detail.photo_urls?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {detail.photo_urls.map((url, i) => <SubmissionPhoto key={url + i} url={url} index={i} />)}
                  </div>
                )}

                {isSectionedForm(detail.form_id) ? (
                  <>
                    <p className="text-sm text-muted-foreground">
                      {detail.submission_type === 'part_exchange' ? 'Part exchange enquiry' : 'Bike to buy'}
                      {!financialsHidden && detail.notes ? ` · ${detail.notes}` : ''}
                    </p>
                    {detailSections.map((section) => (
                      <section key={section.title} className="rounded-md border p-3">
                        <h3 className="mb-2 text-sm font-medium">{section.title}</h3>
                        <AnswerList rows={section.rows} />
                      </section>
                    ))}
                    {detailAnswers.length > 0 && (
                      <details className="rounded-md border p-3">
                        <summary className="cursor-pointer text-sm font-medium">All form answers</summary>
                        <div className="mt-3"><AnswerList rows={detailAnswers} /></div>
                      </details>
                    )}
                  </>
                ) : (
                  <>
                <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                  {[
                    ['Type', detail.submission_type === 'part_exchange' ? 'Part exchange' : detail.submission_type === 'sale' ? 'Sale' : '—'],
                    ['Asking price', formatPrice(detail.asking_price)],
                    ['Make', detail.bike_make ?? '—'],
                    ['Model', detail.bike_model ?? '—'],
                    ['Year', detail.bike_year ? String(detail.bike_year) : '—'],
                    ['Frame number', detail.frame_number ?? '—'],
                    ['Email', detail.customer_email ?? '—'],
                    ['Phone', detail.customer_phone ?? '—'],
                    ['Postcode', detail.postcode ?? '—'],
                    ...(!financialsHidden ? [['Notes', detail.notes ?? '—']] : []),
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
                      <dd className="break-words">{value}</dd>
                    </div>
                  ))}
                </dl>

                {detailAnswers.length > 0 && (
                  <div className="rounded-md border p-3">
                    <p className="mb-2 text-sm font-medium">All form answers</p>
                    <dl className="space-y-1.5 text-sm">
                      {detailAnswers.map((a, i) => (
                        <div key={i}>
                          <dt className="text-xs text-muted-foreground">{a.title}</dt>
                          <dd className="whitespace-pre-wrap break-words">{a.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
                  </>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(rejectTarget)} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{rejectTarget?.status === 'rejected' ? 'Edit rejection reason' : 'Reject submission'}</DialogTitle>
            <DialogDescription>
              {rejectTarget?.status === 'rejected'
                ? 'Change the reason — the update is saved straight away.'
                : "Pick why you're turning this down so you can see trends later."}
            </DialogDescription>
          </DialogHeader>
          <Select value={rejectCategory} onValueChange={setRejectCategory}>
            <SelectTrigger><SelectValue placeholder="Choose a reason" /></SelectTrigger>
            <SelectContent>
              {REJECT_REASONS.map((r) => (
                <SelectItem key={r} value={r}>{r}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Textarea
            placeholder={rejectCategory === 'Other' ? 'Describe the reason (required)' : 'Extra detail (optional)'}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={handleReject}
              disabled={busyId === rejectTarget?.id || !rejectCategory || (rejectCategory === 'Other' && !rejectReason.trim())}
            >
              {busyId === rejectTarget?.id && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {rejectTarget?.status === 'rejected' ? 'Save reason' : 'Reject'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {!financialsHidden && <Dialog open={!!pxTarget} onOpenChange={(o) => !o && setPxTarget(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Part exchange</DialogTitle>
            <DialogDescription>
              Take in {pxTarget ? submissionSpokesQuery(pxTarget) : ''} against one of your bikes in stock.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2 rounded-md border p-3">
              <div>
                <p className="text-sm font-medium">Full specification from 99 Spokes (optional)</p>
                <p className="text-xs text-muted-foreground">Choosing a match replaces the submitted bike details. The original form response stays unchanged.</p>
                {catalogIdOf(pxTarget) && !pxSpokes && <p className="mt-1 text-xs text-muted-foreground">The customer picked the bike below on the form. Check it is right before using it.</p>}
              </div>
              {pxSpokes ? (
                <div className="flex items-start justify-between gap-3 rounded-md bg-muted/50 p-3">
                  <div className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div>
                      <p className="text-sm font-medium">{[pxSpokes.raw.maker, pxSpokes.raw.model, pxSpokes.raw.year].filter(Boolean).join(' ')}</p>
                      <p className="text-xs text-muted-foreground">Full specification selected · {pxSpokes.mapped.components.length} components will be linked.</p>
                    </div>
                  </div>
                  <Button type="button" variant="ghost" size="sm" onClick={() => { setPxSpokes(null); setShowPxSpokes(true); }}>Change</Button>
                </div>
              ) : showPxSpokes && pxTarget ? (
                <SpokesLookup
                  key={pxTarget.id}
                  initialBikeId={catalogIdOf(pxTarget)}
                  initialQuery={submissionSpokesQuery(pxTarget)}
                  confirmLabel="Use this full specification"
                  onSelect={(payload) => {
                    setPxSpokes(payload);
                    setShowPxSpokes(false);
                  }}
                />
              ) : (
                <Button type="button" variant="outline" size="sm" onClick={() => setShowPxSpokes(true)}>Find the submission bike on 99 Spokes</Button>
              )}
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Against bike</label>
              <Select value={pxBikeId} onValueChange={setPxBikeId} disabled={pxStockLoading}>
                <SelectTrigger>
                  <SelectValue placeholder={pxStockLoading ? 'Loading stock…' : 'Choose a bike in stock'} />
                </SelectTrigger>
                <SelectContent>
                  {pxStock.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.reference ? `${b.reference} · ` : ''}{b.make} {b.model}
                      {b.asking_price ? ` — £${Number(b.asking_price).toLocaleString()}` : ''}
                    </SelectItem>
                  ))}
                  {!pxStockLoading && pxStock.length === 0 && (
                    <div className="px-2 py-1.5 text-sm text-muted-foreground">No bikes in stock</div>
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Part exchange allowance (£)</label>
              <Input type="number" inputMode="decimal" min="0" step="0.01" value={pxValue} onChange={(e) => setPxValue(e.target.value)} />
            </div>
            <p className="rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">Next, review the outgoing bike's sale details and record the sale to raise its invoice. The full sale price is invoiced, this allowance is deducted, and the customer pays the remaining top-up.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPxTarget(null)}>Cancel</Button>
            <Button onClick={handlePartEx} disabled={busyId === pxTarget?.id || !pxBikeId || !(Number(pxValue) > 0)}>
              {busyId === pxTarget?.id && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create part exchange
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>}
    </div>
  );
}
