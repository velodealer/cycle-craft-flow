import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWalkthrough } from '@/hooks/useWalkthrough';
import { DEMO_SAMPLE } from '@/lib/walkthroughContent';
import { samplePhoto, type SampleKind } from '@/lib/samplePhotos';
import type React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Camera, ChevronDown, ChevronLeft, Loader2, RotateCw, Upload, CheckCircle2, Plus, Trash2, ImagePlus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from '@/hooks/use-toast';
import { bikeRef } from '@/lib/bikeReference';
import GuidedCamera from '@/components/photos/GuidedCamera';
import {
  assetUrl, cropFileToSquare, deletePhotoRow, isMiscRow, nextMiscShot, nextSectionExtraShot, loadPhotoGuide, publicPhotoUrl, saveShot, skipShot,
  type BikePhotoRow, type GuideSection, type GuideShot, type PhotoGuide,
} from '@/lib/photoGuide';
import { canContinueToListing, firstMissingIndex, isSectionExtraShot, isSkippable, orderedCaptured, uploadBlocksListing } from '@/lib/photoGuideRules';
import { isPostCleaningListingStage } from '@/lib/listingEligibility';
import { syncShopifyQuietly } from '@/services/shopify';
import { syncEbayQuietly } from '@/services/ebay';

type UploadState = 'uploading' | 'saved' | 'failed';
interface Pending { blob: Blob; width: number; height: number; url: string }
const HOWTO_KEY = 'vd-photo-howto-seen';

export default function BikePhotosPage() {
  const { mark } = useWalkthrough();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [bike, setBike] = useState<any>(null);
  const [guide, setGuide] = useState<PhotoGuide | null>(null);
  const [rows, setRows] = useState<BikePhotoRow[]>([]);
  const [uploads, setUploads] = useState<Record<string, UploadState>>({});
  const [pending, setPending] = useState<Record<string, Pending>>({});
  const [cameraAt, setCameraAt] = useState<number | null>(null);
  const [howtoOpen, setHowtoOpen] = useState(() => !localStorage.getItem(HOWTO_KEY));
  const [drops, setDrops] = useState<{ file: File; shotId: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const slotInput = useRef<HTMLInputElement>(null);
  const miscInput = useRef<HTMLInputElement>(null);
  const sectionInput = useRef<HTMLInputElement>(null);
  const [slotTarget, setSlotTarget] = useState<GuideShot | null>(null);
  const [sectionTarget, setSectionTarget] = useState<GuideSection | null>(null);
  const [sectionCameraShot, setSectionCameraShot] = useState<GuideShot | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const [{ data: b }, { data: r }, g] = await Promise.all([
      supabase.from('bikes').select('id, business_id, reference, make, model, year, status, listing_photos, is_demo').eq('id', id).maybeSingle(),
      supabase.from('bike_photos' as any).select('*').eq('bike_id', id),
      loadPhotoGuide(),
    ]);
    setBike(b); setRows(((r as any[]) ?? []) as BikePhotoRow[]); setGuide(g);
  }, [id]);
  useEffect(() => { load().catch((e) => toast({ title: 'Could not load', description: e.message, variant: 'destructive' })); }, [load]);
  useEffect(() => { if (!howtoOpen) localStorage.setItem(HOWTO_KEY, '1'); }, [howtoOpen]);

  const shots = guide?.shots ?? [];
  // A shot counts as done once captured locally, even while it is still uploading.
  const records = useMemo(() => {
    const m = new Map(rows.filter((r) => !isMiscRow(r)).map((r) => [r.shot_id, { shot_id: r.shot_id, status: r.status }]));
    for (const k of Object.keys(pending)) if (!k.startsWith('misc-') && !isSectionExtraShot(k) && uploads[k] !== 'failed') m.set(k, { shot_id: k, status: 'captured' });
    return [...m.values()];
  }, [rows, pending, uploads]);
  const doneCount = records.length;
  const anyUploading = Object.entries(uploads).some(([shotId, state]) => uploadBlocksListing(shotId, state));
  const ready = canContinueToListing(shots, records) && !anyUploading;
  const stageCanList = !!bike && (isPostCleaningListingStage(bike.status) || bike.status === 'listed');
  const canList = ready && stageCanList;

  const upload = useCallback(async (shot: GuideShot, p: Pending) => {
    if (!bike) return;
    setUploads((u) => ({ ...u, [shot.id]: 'uploading' }));
    try {
      const row = await saveShot(bike, shot, p.blob, p.width, p.height);
      setRows((rs) => [...rs.filter((x) => x.shot_id !== shot.id), row]);
      setUploads((u) => ({ ...u, [shot.id]: 'saved' }));
    } catch {
      setUploads((u) => ({ ...u, [shot.id]: 'failed' }));
    }
  }, [bike]);

  const capture = useCallback((shot: GuideShot, blob: Blob, width: number, height: number) => {
    const p = { blob, width, height, url: URL.createObjectURL(blob) };
    setPending((ps) => ({ ...ps, [shot.id]: p }));
    void upload(shot, p);
  }, [upload]);

  const skip = useCallback(async (shot: GuideShot, reason: string) => {
    if (!bike) return;
    try {
      const row = await skipShot(bike.id, shot, reason);
      setRows((rs) => [...rs.filter((x) => x.shot_id !== shot.id), row]);
      setPending((ps) => { const n = { ...ps }; delete n[shot.id]; return n; });
    } catch (e: any) { toast({ title: 'Could not skip', description: e.message, variant: 'destructive' }); }
  }, [bike]);

  const nextIndex = useCallback((after: number, justDone: string) => {
    const recs = [...records.filter((r) => r.shot_id !== justDone), { shot_id: justDone, status: 'captured' as const }];
    return firstMissingIndex(shots, recs, after + 1);
  }, [records, shots]);

  const thumbFor = (shotId: string) => {
    if (pending[shotId]) return pending[shotId].url;
    const r = rows.find((x) => x.shot_id === shotId);
    return r?.status === 'captured' ? publicPhotoUrl(r) : null;
  };
  const lastThumb = useMemo(() => {
    const keys = Object.keys(pending);
    return keys.length ? pending[keys[keys.length - 1]].url : null;
  }, [pending]);

  const start = () => {
    const i = firstMissingIndex(shots, records);
    setCameraAt(i < 0 ? 0 : i);
  };

  // Desktop uploads: each file goes to the next missing slot by default.
  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const taken = new Set([...records.map((r) => r.shot_id), ...drops.map((d) => d.shotId)]);
    const free = shots.filter((s) => !taken.has(s.id)).map((s) => s.id);
    setDrops((d) => [...d, ...Array.from(files).filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name))
      .map((file, i) => ({ file, shotId: free[i] ?? shots[0]?.id }))]);
  };
  const saveDrops = async () => {
    setBusy(true);
    try {
      for (const d of drops) {
        const shot = shots.find((s) => s.id === d.shotId);
        if (!shot) continue;
        try {
          const r = await cropFileToSquare(d.file);
          capture(shot, r.blob, r.width, r.height);
        } catch { toast({ title: `Could not read ${d.file.name}`, description: 'Try a JPG or PNG file.', variant: 'destructive' }); }
      }
      setDrops([]);
    } finally { setBusy(false); }
  };

  // Upload a file straight into one guided slot (works on phones too).
  const pickForSlot = (shot: GuideShot) => { setSlotTarget(shot); slotInput.current?.click(); };
  const onSlotFile = async (file?: File) => {
    if (!file || !slotTarget) return;
    try { const r = await cropFileToSquare(file); capture(slotTarget, r.blob, r.width, r.height); }
    catch { toast({ title: 'Could not read that photo', description: 'Try a JPG or PNG file.', variant: 'destructive' }); }
  };
  const [dragOver, setDragOver] = useState<string | null>(null);
  const isImage = (f: File) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name);
  const dropProps = (key: string, onFiles: (files: File[]) => void) => ({
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragOver(key); } },
    onDragLeave: () => setDragOver((k) => (k === key ? null : k)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault(); setDragOver(null);
      const files = Array.from(e.dataTransfer.files).filter(isImage);
      if (files.length) onFiles(files);
      else toast({ title: 'No photo found', description: 'Drop a JPG, PNG or HEIC image.', variant: 'destructive' });
    },
  });
  const dropIntoSlot = async (shot: GuideShot, file: File) => {
    try { const r = await cropFileToSquare(file); capture(shot, r.blob, r.width, r.height); }
    catch { toast({ title: `Could not read ${file.name}`, description: 'Try a JPG or PNG file.', variant: 'destructive' }); }
  };
  const extraRowsForNumbering = () => [
    ...rows,
    ...Object.keys(pending).map((k) => ({
      shot_number: k.startsWith('misc-') ? Number(k.split('-')[1]) : isSectionExtraShot(k) ? Number(k.split('.')[2]) : 0,
    })).filter((r) => r.shot_number > 100),
  ];
  const miscRows = rows.filter((r) => isMiscRow(r) && !isSectionExtraShot(r.shot_id)).sort((a, b) => a.shot_number - b.shot_number);
  const miscPending = Object.keys(pending).filter((k) => k.startsWith('misc-') && !rows.some((r) => r.shot_id === k));
  const addMisc = async (files: FileList | File[] | null) => {
    if (!files?.length) return;
    let base = extraRowsForNumbering();
    for (const file of Array.from(files)) {
      const shot = nextMiscShot(base);
      base = [...base, { shot_number: shot.n } as BikePhotoRow];
      try { const r = await cropFileToSquare(file); capture(shot, r.blob, r.width, r.height); }
      catch { toast({ title: `Could not read ${file.name}`, variant: 'destructive' }); }
    }
  };
  const addSectionExtras = async (section: GuideSection, files: FileList | File[] | null) => {
    if (!files?.length) return;
    let base = extraRowsForNumbering();
    for (const file of Array.from(files)) {
      const shot = nextSectionExtraShot(section, base);
      base = [...base, { shot_number: shot.n } as BikePhotoRow];
      try { const r = await cropFileToSquare(file); capture(shot, r.blob, r.width, r.height); }
      catch { toast({ title: `Could not read ${file.name}`, variant: 'destructive' }); }
    }
  };
  const openSectionCamera = (section: GuideSection) => {
    setSectionCameraShot(nextSectionExtraShot(section, extraRowsForNumbering()));
  };
  const pickSectionFiles = (section: GuideSection) => {
    setSectionTarget(section);
    sectionInput.current?.click();
  };
  const removeExtra = async (row: BikePhotoRow) => {
    try {
      await deletePhotoRow(row);
      setRows((rs) => rs.filter((x) => x.shot_id !== row.shot_id));
      setPending((ps) => {
        const next = { ...ps };
        if (next[row.shot_id]) URL.revokeObjectURL(next[row.shot_id].url);
        delete next[row.shot_id];
        return next;
      });
      setUploads((us) => { const next = { ...us }; delete next[row.shot_id]; return next; });
    } catch (e: any) { toast({ title: 'Could not remove', description: e.message, variant: 'destructive' }); }
  };

  // Walkthrough only: sample photos for the three required shots; the rest are skipped.
  const [sampling, setSampling] = useState(false);
  const useSamplePhotos = async () => {
    if (!bike) return;
    setSampling(true);
    try {
      const kinds: SampleKind[] = ['side', 'front', 'rear'];
      const have = new Set(records.map((r) => r.shot_id));
      for (const [i, shot] of shots.entries()) {
        if (have.has(shot.id)) continue;
        if (i < kinds.length) {
          const sample = await samplePhoto(kinds[i], DEMO_SAMPLE.frameNumber);
          capture(shot, sample.blob, sample.width, sample.height);
        } else if (isSkippable(shot)) {
          await skip(shot, 'Other');
        }
      }
    } catch (e: any) {
      toast({ title: 'Could not add the sample photos', description: e.message, variant: 'destructive' });
    } finally { setSampling(false); }
  };

  const continueToListing = async () => {
    if (!bike || !canList) return;
    setBusy(true);
    try {
      const urls = orderedCaptured(rows, guide?.shots).map((r) => publicPhotoUrl(r)).filter(Boolean) as string[];
      const { error } = await supabase.from('bikes').update({ listing_photos: urls } as any).eq('id', bike.id);
      if (error) throw error;
      if (isPostCleaningListingStage(bike.status) && bike.status !== 'ready') {
        const { error: e2 } = await supabase.rpc('change_bike_stage' as any, {
          _bike_id: bike.id, _status: 'ready', _summary: 'Moved to Ready for Sale',
          _fulfilment_note: `${urls.length} guided photo(s) set as listing images.`,
        });
        if (e2) throw e2;
      }
      // The demo bike is never listed anywhere (the server refuses it as well).
      if (!(bike as any).is_demo) {
        void syncShopifyQuietly(bike.id, 'list');
        void syncEbayQuietly(bike.id, 'list');
      }
      toast({ title: 'Listing photos set', description: `${urls.length} photos, shot 1 as the main image.` });
      navigate(`/bikes/${bike.id}`);
    } catch (e: any) {
      toast({ title: 'Could not continue', description: e.message, variant: 'destructive' });
    } finally { setBusy(false); }
  };

  if (!bike || !guide) {
    return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="container mx-auto max-w-5xl space-y-5 py-4 pb-28">
      <div className="flex flex-wrap items-start gap-3">
        <Button variant="ghost" size="sm" asChild><Link to={`/bikes/${bike.id}`}><ChevronLeft className="mr-1 h-4 w-4" />Bike</Link></Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-semibold">{[bike.year, bike.make, bike.model].filter(Boolean).join(' ')}</h1>
          <p className="text-sm text-muted-foreground">{bikeRef(bike)} · Photos · <span className="tabular-nums">{doneCount} of {shots.length}</span></p>
        </div>
      </div>

      {(bike as any).is_demo && !ready && (
        <div className="flex flex-col gap-2 rounded-md border border-primary bg-secondary p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <span><span className="font-semibold">Demo bike.</span> Add sample photos for the three required shots and skip the rest in one press.</span>
          <Button variant="outline" disabled={sampling} onClick={useSamplePhotos} data-tour="use-sample-photos">{sampling ? 'Adding…' : 'Use sample photos'}</Button>
        </div>
      )}

      <Collapsible open={howtoOpen} onOpenChange={setHowtoOpen}>
        <Card>
          <CollapsibleTrigger className="flex w-full items-center justify-between p-4 text-left font-medium">
            How to take the photos <ChevronDown className={`h-4 w-4 transition-transform ${howtoOpen ? 'rotate-180' : ''}`} />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <CardContent className="space-y-3 pt-0 text-sm text-muted-foreground">
              <p>Take {guide.shots.length} square photos in order. Line the bike up with the white outline on screen; dashed lines are rough guides, and the amber corners mark what must be sharp and readable.</p>
              <p>Shots 1–3 are required. Shots {guide.shots.filter((s) => /non-drive/i.test(s.side)).map((s) => s.n).join(' and ')} are taken from the non-drive (left) side; everything else is drive side or from above.</p>
              <ul className="grid gap-1 sm:grid-cols-2">
                {guide.sections.map((s) => <li key={s.id}><span className="font-medium text-foreground">{s.title}</span> — {s.hint}</li>)}
              </ul>
            </CardContent>
          </CollapsibleContent>
        </Card>
      </Collapsible>

      {guide.sections.map((sec) => {
        const list = shots.filter((s) => s.section === sec.id);
        const extras = rows.filter((r) => isSectionExtraShot(r.shot_id, sec.id)).sort((a, b) => a.shot_number - b.shot_number);
        const extrasPending = Object.keys(pending).filter((k) => isSectionExtraShot(k, sec.id) && !rows.some((r) => r.shot_id === k));
        if (!list.length) return null;
        return (
          <section key={sec.id} className="space-y-2">
            <h2 className="label-text">{sec.title}</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {list.map((s) => {
                const idx = shots.indexOf(s);
                const row = rows.find((r) => r.shot_id === s.id);
                const thumb = thumbFor(s.id);
                const up = uploads[s.id];
                const skipped = !pending[s.id] && row?.status === 'skipped';
                return (
                  <div key={s.id} className="space-y-1">
                    <button {...dropProps(s.id, (fs) => void dropIntoSlot(s, fs[0]))} onClick={() => (up === 'failed' && pending[s.id] ? upload(s, pending[s.id]) : setCameraAt(idx))}
                      className={`camera-surface relative block aspect-square w-full overflow-hidden rounded-md border ${dragOver === s.id ? 'border-primary ring-2 ring-primary' : 'border-border'}`}>
                      {thumb ? <img src={thumb} alt={s.title} className="h-full w-full object-cover" loading="lazy" />
                        : skipped ? <span className="absolute inset-0 flex items-center justify-center text-sm opacity-80">Skipped{row?.skip_reason ? ` · ${row.skip_reason}` : ''}</span>
                        : <img src={assetUrl(s.overlay)} alt="" className="h-full w-full p-2 opacity-80" loading="lazy" />}
                      <span className="absolute left-1.5 top-1.5 rounded bg-background/90 px-1.5 text-xs font-medium text-foreground">{s.n}</span>
                      {dragOver === s.id && <span className="absolute inset-0 flex items-center justify-center bg-primary/70 text-sm font-medium text-primary-foreground">Drop to use as shot {s.n}</span>}
                      {up === 'uploading' && <span className="absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded bg-background/90 px-1.5 text-xs text-foreground"><Loader2 className="h-3 w-3 animate-spin" />Uploading</span>}
                      {up === 'saved' && <span className="absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded bg-background/90 px-1.5 text-xs text-foreground"><CheckCircle2 className="h-3 w-3" />Saved</span>}
                      {up === 'failed' && <span className="absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded bg-destructive px-1.5 text-xs text-destructive-foreground"><RotateCw className="h-3 w-3" />Failed — tap to retry</span>}
                    </button>
                    <div className="flex flex-wrap items-center gap-1 text-sm">
                      <span className="truncate">{s.title}</span>
                      {/non-drive/i.test(s.side) && <Badge variant="secondary" className="text-[10px]">Non-drive side</Badge>}
                      {!isSkippable(s) && <span className="text-xs text-muted-foreground">required</span>}
                      <button type="button" onClick={() => pickForSlot(s)} className="ml-auto flex items-center gap-1 text-xs text-primary underline-offset-2 hover:underline">
                        <ImagePlus className="h-3.5 w-3.5" />Upload
                      </button>
                    </div>
                  </div>
                );
              })}
              {extras.map((r) => (
                <div key={r.shot_id} className="space-y-1">
                  <div className="relative aspect-square overflow-hidden rounded-md border border-border">
                    <img src={pending[r.shot_id]?.url ?? publicPhotoUrl(r) ?? ''} alt={`${sec.title} extra photo`} className="h-full w-full object-cover" loading="lazy" />
                    <Button size="icon" variant="secondary" className="absolute right-1.5 top-1.5 h-7 w-7" onClick={() => removeExtra(r)} aria-label={`Remove ${sec.title} extra photo`}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                  <p className="text-xs text-muted-foreground">Optional extra</p>
                </div>
              ))}
              {extrasPending.map((k) => (
                <div key={k} className="space-y-1">
                  <div className="relative aspect-square overflow-hidden rounded-md border border-border">
                    <img src={pending[k].url} alt={`${sec.title} extra photo`} className="h-full w-full object-cover" />
                    <span className="absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded bg-background/90 px-1.5 text-xs text-foreground">
                      {uploads[k] === 'failed' ? 'Failed' : <><Loader2 className="h-3 w-3 animate-spin" />Uploading</>}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">Optional extra</p>
                </div>
              ))}
              <div {...dropProps(`section-${sec.id}`, (fs) => void addSectionExtras(sec, fs))}
                className={`flex aspect-square flex-col items-center justify-center gap-2 rounded-md border border-dashed p-2 text-center text-xs text-muted-foreground ${dragOver === `section-${sec.id}` ? 'border-primary bg-primary/10' : 'border-border'}`}>
                <Plus className="h-5 w-5" />
                <span>{dragOver === `section-${sec.id}` ? 'Drop to add' : 'Add extra photos'}<br />Optional</span>
                <div className="flex flex-wrap justify-center gap-1">
                  <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => openSectionCamera(sec)} aria-label={`Take extra ${sec.title} photo`}><Camera className="mr-1 h-3.5 w-3.5" />Take</Button>
                  <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => pickSectionFiles(sec)} aria-label={`Upload extra ${sec.title} photos`}><ImagePlus className="mr-1 h-3.5 w-3.5" />Upload</Button>
                </div>
              </div>
            </div>
          </section>
        );
      })}

      <section className="space-y-2">
        <h2 className="label-text">Extras</h2>
        <p className="text-sm text-muted-foreground">Optional general photos — accessories, chips, scratches, receipts. Added after the guided and section photos on listings.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {miscRows.map((r) => (
            <div key={r.shot_id} className="relative aspect-square overflow-hidden rounded-md border border-border">
              <img src={pending[r.shot_id]?.url ?? publicPhotoUrl(r) ?? ''} alt="Extra photo" className="h-full w-full object-cover" loading="lazy" />
              <Button size="icon" variant="secondary" className="absolute right-1.5 top-1.5 h-7 w-7" onClick={() => removeExtra(r)} aria-label="Remove photo"><Trash2 className="h-3.5 w-3.5" /></Button>
            </div>
          ))}
          {miscPending.map((k) => (
            <div key={k} className="relative aspect-square overflow-hidden rounded-md border border-border">
              <img src={pending[k].url} alt="Extra photo" className="h-full w-full object-cover" />
              <span className="absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded bg-background/90 px-1.5 text-xs text-foreground">
                {uploads[k] === 'failed' ? 'Failed' : <><Loader2 className="h-3 w-3 animate-spin" />Uploading</>}
              </span>
            </div>
          ))}
          <button type="button" onClick={() => miscInput.current?.click()} {...dropProps('misc', (fs) => void addMisc(fs))}
            className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-md border border-dashed text-sm text-muted-foreground ${dragOver === 'misc' ? 'border-primary bg-primary/10' : 'border-border'}`}>
            <Plus className="h-5 w-5" />{dragOver === 'misc' ? 'Drop to add' : 'Add or drop extra photos'}
          </button>
        </div>
        <input ref={miscInput} type="file" accept="image/*,.heic,.heif" multiple className="hidden" onChange={(e) => { void addMisc(e.target.files); e.target.value = ''; }} />
        <input ref={sectionInput} type="file" accept="image/*,.heic,.heif" multiple className="hidden" onChange={(e) => { if (sectionTarget) void addSectionExtras(sectionTarget, e.target.files); e.target.value = ''; }} />
        <input ref={slotInput} type="file" accept="image/*,.heic,.heif" className="hidden" onChange={(e) => { void onSlotFile(e.target.files?.[0]); e.target.value = ''; }} />
      </section>

      {/* Desktop upload */}
      <Card className="hidden md:block">
        <CardContent className="space-y-3 p-4">
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
            className="flex cursor-pointer flex-col items-center gap-2 rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
            <Upload className="h-5 w-5" />Upload photos — drop images here or click to choose. Each is cropped to a centred square.
            <input type="file" accept="image/*,.heic,.heif" multiple className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
          </label>
          {drops.length > 0 && (
            <div className="space-y-2">
              {drops.map((d, i) => (
                <div key={i} className="flex items-center gap-3 text-sm">
                  <span className="min-w-0 flex-1 truncate">{d.file.name}</span>
                  <Select value={d.shotId} onValueChange={(v) => setDrops((ds) => ds.map((x, j) => (j === i ? { ...x, shotId: v } : x)))}>
                    <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
                    <SelectContent>{shots.map((s) => <SelectItem key={s.id} value={s.id}>{s.n}. {s.title}</SelectItem>)}</SelectContent>
                  </Select>
                  <Button variant="ghost" size="sm" onClick={() => setDrops((ds) => ds.filter((_, j) => j !== i))}>Remove</Button>
                </div>
              ))}
              <Button onClick={saveDrops} disabled={busy}>Save {drops.length} photo{drops.length === 1 ? '' : 's'}</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 p-3 backdrop-blur">
        <div className="container mx-auto flex max-w-5xl gap-2">
          <Button className="flex-1" size="lg" onClick={start}>{doneCount > 0 ? 'Continue photos' : 'Start photos'}</Button>
          <Button className="flex-1" size="lg" variant="outline" disabled={!canList || busy} onClick={continueToListing} data-tour={canList ? mark(bike.id, 'continue-to-listing') : undefined}>
            {bike.status === 'photos' ? 'Continue to listing' : 'Use as listing photos'}
          </Button>
        </div>
      </div>

      {cameraAt !== null && (
        <GuidedCamera shots={shots} index={cameraAt} lastThumb={lastThumb}
          onUse={capture} onSkip={skip} nextIndex={nextIndex} onClose={() => setCameraAt(null)} />
      )}
      {sectionCameraShot && (
        <GuidedCamera extra shots={[sectionCameraShot]} index={0} lastThumb={lastThumb}
          onUse={capture} onSkip={() => undefined} nextIndex={() => -1} onClose={() => setSectionCameraShot(null)} />
      )}
    </div>
  );
}
