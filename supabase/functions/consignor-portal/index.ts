import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import { z } from 'npm:zod@3.25.76';
import { assertTenantRow, TenantError } from '../_shared/tenant.ts';
import { publicBike, publicFault, safePortalUrl } from '../_shared/consignment.ts';
import { applyFaultDecision } from '../_shared/fault-decision.ts';

const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' };
const reply = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers });
const Input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('view'), token: z.string().regex(/^[a-f0-9]{64}$/) }),
  z.object({ action: z.literal('owner'), owner_id: z.string().uuid() }),
  z.object({ action: z.literal('bike'), bike_id: z.string().uuid() }),
  z.object({ action: z.literal('share'), owner_id: z.string().uuid(), mode: z.enum(['enable', 'rotate', 'disable']) }),
  z.object({ action: z.literal('save'), bike_id: z.string().uuid(), agreement: z.object({
    reserve_price: z.number().finite().nonnegative().nullable(), commission_type: z.enum(['percentage', 'fixed']),
    commission_value: z.number().finite().nonnegative(), agreed_deductions: z.number().finite().nonnegative(),
    deduction_description: z.string().max(1000), public_update: z.string().max(4000),
  }) }),
  z.object({ action: z.literal('decide'), token: z.string().regex(/^[a-f0-9]{64}$/), fault_id: z.string().uuid(), decision: z.enum(['approved', 'declined']), note: z.string().trim().max(1000).optional() }),
  z.object({ action: z.literal('spec'), token: z.string().regex(/^[a-f0-9]{64}$/), bike_id: z.string().uuid(), items: z.array(z.object({ slot: z.string().regex(/^[a-z_]{2,40}$/), brand: z.string().trim().min(1).max(120), model: z.string().trim().min(1).max(200) })).max(60) }),
  z.object({ action: z.literal('spec_review'), bike_id: z.string().uuid(), mode: z.enum(['applied', 'dismissed']) }),
  z.object({ action: z.literal('pay'), bike_id: z.string().uuid(), reference: z.string().trim().min(1).max(200) }),
]);
const bikeFields = 'id,business_id,external_owner_id,source,reference,make,model,year,size,colour,condition,frame_number,serial_number,frame_material,status,intake_date,sold_at,asking_price,sale_price,consignor_part_exchange_value,consignor_sale_adjustment,listing_photos';
const agreementFields = 'reserve_price,commission_type,commission_value,agreed_deductions,deduction_description,public_update,paid_at,payout_reference,paid_amount';
function checked<T>(r: { data: T; error: any }): T { if (r.error) throw r.error; return r.data; }

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
  const input = Input.safeParse(await req.json().catch(() => null));
  if (!input.success) return reply({ error: 'Invalid request' }, 400);
  const url = Deno.env.get('SUPABASE_URL'); const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return reply({ error: 'Portal temporarily unavailable' }, 503);
  const db = createClient(url, key, { auth: { persistSession: false } });
  try {
    const p = input.data;
    let ownerId: string; let businessId: string;
    if (p.action === 'view' || p.action === 'decide' || p.action === 'spec') {
      const portal = checked(await db.from('consignment_portals').select('owner_id,business_id').eq('token', p.token).eq('enabled', true).maybeSingle());
      if (!portal) return reply({ error: 'Portal link unavailable' }, 404);
      ownerId = portal.owner_id; businessId = portal.business_id;
    } else {
      const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
      const { data: auth, error } = await db.auth.getUser(bearer);
      if (error || !auth.user) return reply({ error: 'Please sign in' }, 401);
      const profile = checked(await db.from('profiles').select('business_id,role').eq('user_id', auth.user.id).maybeSingle());
      if (!profile || !['admin', 'accountant'].includes(profile.role)) return reply({ error: 'Only admins and accountants can manage consignment agreements' }, 403);
      businessId = profile.business_id;
      if ('bike_id' in p) {
        await assertTenantRow(db, req, 'bikes', p.bike_id);
        const bike = checked(await db.from('bikes').select('external_owner_id,source,business_id').eq('id', p.bike_id).eq('business_id', businessId).maybeSingle());
        if (!bike || bike.source !== 'customer_consignment' || !bike.external_owner_id) return reply({ error: 'Assign a consignor to this bike first' }, 400);
        ownerId = bike.external_owner_id;
      } else { ownerId = p.owner_id; }
      await assertTenantRow(db, req, 'external_owners', ownerId);
    }
    const business = checked(await db.from('businesses').select('name,contact_email,status').eq('id', businessId).maybeSingle());
    const owner = checked(await db.from('external_owners').select('id,name').eq('id', ownerId).eq('business_id', businessId).maybeSingle());
    if (!business || business.status !== 'active' || !owner) return reply({ error: 'Portal link unavailable' }, 404);
    if (p.action === 'share') {
      const existing = checked(await db.from('consignment_portals').select('id,token,enabled').eq('owner_id', ownerId).eq('business_id', businessId).maybeSingle());
      if (p.mode === 'disable') {
        checked(await db.from('consignment_portals').update({ enabled: false }).eq('owner_id', ownerId).eq('business_id', businessId));
        return reply({ portal: null });
      }
      const token = existing && p.mode === 'enable' ? existing.token : Array.from(crypto.getRandomValues(new Uint8Array(32)), x => x.toString(16).padStart(2, '0')).join('');
      const portal = checked(await db.from('consignment_portals').upsert({ owner_id: ownerId, business_id: businessId, token, enabled: true }, { onConflict: 'owner_id' }).select('token,enabled').single());
      return reply({ portal });
    }
    if (p.action === 'save') {
      if (p.agreement.commission_type === 'percentage' && p.agreement.commission_value > 100) return reply({ error: 'Commission cannot exceed 100%' }, 400);
      checked(await db.from('consignment_agreements').upsert({ ...p.agreement, bike_id: p.bike_id, owner_id: ownerId, business_id: businessId }, { onConflict: 'bike_id' }));
    }
    if (p.action === 'decide') {
      const fault = checked(await db.from('inspection_faults').select('*').eq('id', p.fault_id).eq('business_id', businessId).maybeSingle());
      const bike = fault && checked(await db.from('bikes').select('external_owner_id,source').eq('id', fault.bike_id).eq('business_id', businessId).maybeSingle());
      if (!fault || !bike || bike.external_owner_id !== ownerId || bike.source !== 'customer_consignment') return reply({ error: 'Repair not found' }, 404);
      if (fault.status !== 'reported') return reply({ error: 'This repair has already been decided' }, 409);
      await applyFaultDecision(db, fault, p.decision, p.note || undefined, `${owner.name} (consignor)`, null);
    }
    if (p.action === 'spec') {
      const bike = checked(await db.from('bikes').select('external_owner_id,source,status').eq('id', p.bike_id).eq('business_id', businessId).maybeSingle());
      if (!bike || bike.external_owner_id !== ownerId || bike.source !== 'customer_consignment') return reply({ error: 'Bike not found' }, 404);
      if (['sold', 'collected', 'delivered'].includes(bike.status)) return reply({ error: 'This bike has been sold, so its spec can no longer be changed' }, 409);
      const slots = new Set((checked(await db.from('slot_categories').select('slot')) as any[]).map(r => r.slot));
      const items = p.items.filter(i => slots.has(i.slot));
      checked(await db.from('consignor_spec_submissions').upsert({ bike_id: p.bike_id, owner_id: ownerId, business_id: businessId, items, status: 'pending', submitted_at: new Date().toISOString(), reviewed_at: null }, { onConflict: 'bike_id' }));
    }
    if (p.action === 'spec_review') {
      checked(await db.from('consignor_spec_submissions').update({ status: p.mode, reviewed_at: new Date().toISOString() }).eq('bike_id', p.bike_id).eq('business_id', businessId));
    }
    if (p.action === 'pay') {
      const result = checked(await db.from('consignment_agreements').update({ paid_at: new Date().toISOString(), payout_reference: p.reference }).eq('bike_id', p.bike_id).eq('owner_id', ownerId).eq('business_id', businessId).is('paid_at', null).select('id'));
      if (!result.length) return reply({ error: 'Save the agreement first, or this payout is already recorded' }, 409);
    }
    const bikes: any[] = [];
    for (let from = 0; ; from += 500) {
      const rows = checked(await db.from('bikes').select(bikeFields).eq('business_id', businessId).eq('external_owner_id', ownerId).eq('source', 'customer_consignment').order('created_at').order('id').range(from, from + 499));
      bikes.push(...rows); if (rows.length < 500) break;
    }
    const output = await Promise.all(bikes.map(async bike => {
      const [a, ebay, shopify, squarespace, parts, faults, sub] = await Promise.all([
        db.from('consignment_agreements').select(agreementFields).eq('bike_id', bike.id).eq('owner_id', ownerId).eq('business_id', businessId).maybeSingle(),
        db.from('ebay_listings').select('listing_url').eq('bike_id', bike.id).eq('business_id', businessId).eq('status', 'listed').maybeSingle(),
        db.from('shopify_listings').select('product_url').eq('bike_id', bike.id).eq('business_id', businessId).eq('status', 'listed').maybeSingle(),
        db.from('squarespace_listings').select('url').eq('bike_id', bike.id).eq('business_id', businessId).eq('status', 'listed').maybeSingle(),
        db.from('bike_components').select('slot,brand,model,description,spec_frozen,component:components(description)').eq('bike_id', bike.id).eq('business_id', businessId),
        db.from('inspection_faults').select('id,title,description,component,severity,parts_cost,labour_cost,status,decision_note,decided_at,created_at').eq('bike_id', bike.id).eq('business_id', businessId).order('created_at'),
        db.from('consignor_spec_submissions').select('items,status,submitted_at').eq('bike_id', bike.id).eq('business_id', businessId).maybeSingle(),
      ]);
      const links = [ { label: 'eBay', url: checked(ebay)?.listing_url }, { label: 'Shopify', url: checked(shopify)?.product_url }, { label: 'Website', url: checked(squarespace)?.url } ].flatMap(l => { const url = safePortalUrl(l.url); return url ? [{ label: l.label, url }] : []; });
      const specs = checked(parts).map((x: any) => ({ category: x.slot, description: (x.spec_frozen ? x.description : x.component?.description) ?? '' })).filter((x: any) => x.description);
      return { ...publicBike(bike, checked(a), links, specs), faults: checked(faults).map(publicFault), spec_parts: checked(parts).map((x: any) => ({ slot: x.slot, brand: x.brand ?? '', model: x.model ?? '' })), spec_submission: checked(sub) };
    }));
    const slotList = checked(await db.from('slot_categories').select('slot,label,category_slug').order('sort_order'));
    const portal = ['view', 'decide', 'spec'].includes(p.action) ? undefined : checked(await db.from('consignment_portals').select('token,enabled').eq('owner_id', ownerId).eq('business_id', businessId).maybeSingle());
    return reply({ owner: { name: owner.name }, dealer: { name: business.name, email: business.contact_email }, bikes: output, portal, slots: slotList });
  } catch (error) {
    if (error instanceof TenantError) return reply({ error: error.message }, error.status);
    // No tokens, customer data or raw request bodies in logs.
    const code = (error as { code?: string }).code;
    if (code === 'P0001') return reply({ error: (error as Error).message }, 400);
    console.error('Consignor portal request failed', code ?? 'unknown');
    return reply({ error: 'Unable to load or save the portal. Please try again.' }, 500);
  }
});