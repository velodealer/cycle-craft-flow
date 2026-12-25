// Backup check: every 15 minutes, pull recent responses for every enabled
// Typeform form and file any the notification missed. Idempotent — responses
// already stored are skipped, so running it extra times is harmless.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { isScheduledCall } from '../_shared/scheduled.ts';
import { sendNotification, loadEmailSettings, appUrl } from '../_shared/email.ts';
import { submissionEmail } from '../_shared/email-templates.ts';
import { serviceClient, getTypeformAuth, typeformFetch } from '../_shared/typeform.ts';
import { extractFromFormResponse } from '../_shared/typeform-extract.ts';
import { rehostTypeformFiles } from '../_shared/typeform-files.ts';
import { withDefinition } from '../_shared/submission-answers.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const supabase = serviceClient();
  if (!(await isScheduledCall(req, supabase))) return json({ error: 'Unauthorized' }, 401);

  // Each dealership's forms are read with that dealership's own Typeform connection.
  const tokens = new Map<string, Promise<string | null>>();
  const tokenFor = (businessId: string) => {
    if (!tokens.has(businessId)) {
      tokens.set(businessId, getTypeformAuth(supabase, businessId).then((a) => a.accessToken).catch(() => null));
    }
    return tokens.get(businessId)!;
  };

  const { data: forms, error } = await supabase
    .from('typeform_forms')
    .select('form_id, field_map, business_id')
    .eq('enabled', true);
  if (error) return json({ error: error.message }, 500);

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 19);
  const results: Record<string, unknown> = {};

  for (const form of forms ?? []) {
    const formId = (form as any).form_id as string;
    const businessId = (form as any).business_id as string;
    const fieldMap = ((form as any).field_map ?? {}) as Record<string, string>;
    const accessToken = await tokenFor(businessId);
    if (!accessToken) { results[formId] = { skipped: 'not_connected' }; continue; }
    let imported = 0;
    // Fetched at most once per form per run, and only when there is something new to file.
    let definition: Promise<any> | null = null;
    const loadDefinition = () => (definition ??= typeformFetch(accessToken, `/forms/${formId}`));
    try {
      const data = await typeformFetch(
        accessToken,
        `/forms/${formId}/responses?page_size=50&since=${encodeURIComponent(since)}`,
      );
      for (const item of (data?.items ?? []) as any[]) {
        const responseId = item?.response_id || item?.token;
        if (!responseId) continue;
        const { data: existing } = await supabase
          .from('typeform_submissions')
          .select('id')
          .eq('response_id', responseId)
          .maybeSingle();
        if (existing) continue;

        const formResponse = await withDefinition({ ...item, form_id: formId }, loadDefinition);
        const extracted = extractFromFormResponse(formResponse, fieldMap);
        try {
          extracted.photo_urls = await rehostTypeformFiles(supabase, accessToken, responseId, extracted.photo_urls);
        } catch (err) {
          console.error('typeform-poll: photo copy failed', err);
        }
        const { error: insErr } = await supabase.from('typeform_submissions').insert({
          form_id: formId,
          response_id: responseId,
          submitted_at: item?.submitted_at ?? new Date().toISOString(),
          raw_payload: { event_type: 'polled', form_response: formResponse },
          ...extracted,
          status: 'new',
          business_id: businessId,
        });
        if (insErr) {
          // A webhook may have inserted the same response at the same moment.
          if (!insErr.message.includes('duplicate')) console.error('typeform-poll insert', insErr.message);
          continue;
        }
        imported++;
        try {
          const settings = await loadEmailSettings(supabase, businessId);
          const mail = submissionEmail(extracted, appUrl(settings), formResponse);
          await sendNotification(supabase, 'submission_received', mail.subject, mail.html, businessId);
        } catch (err) {
          console.error('typeform-poll: notification email failed', err);
        }
      }
      results[formId] = { imported };
      if (imported) console.log(`typeform-poll: ${formId} imported ${imported} missed response(s)`);
    } catch (e) {
      console.error(`typeform-poll: ${formId} failed`, (e as Error).message);
      results[formId] = { error: (e as Error).message.slice(0, 200) };
    }
  }

  // Photos whose copy failed keep a private Typeform link that no browser can open, so
  // retry them for two days. shortcut: retries every run in that window even when the file
  // can never be copied; add a failure counter if that becomes noisy.
  let photosRepaired = 0;
  const { data: broken } = await supabase
    .from('typeform_submissions')
    .select('id, response_id, photo_urls, business_id')
    .gte('submitted_at', new Date(Date.now() - 48 * 3600 * 1000).toISOString())
    .limit(200);
  for (const row of (broken ?? []) as any[]) {
    const urls = (row.photo_urls ?? []) as string[];
    if (!urls.some((u) => u?.includes('api.typeform.com'))) continue;
    const accessToken = row.business_id ? await tokenFor(row.business_id) : null;
    if (!accessToken) continue;
    const rehosted = await rehostTypeformFiles(supabase, accessToken, row.response_id, urls);
    if (rehosted.join('|') === urls.join('|')) continue;
    const { error: fixError } = await supabase.from('typeform_submissions').update({ photo_urls: rehosted }).eq('id', row.id);
    if (fixError) console.error('typeform-poll: photo repair save failed', fixError.message);
    else photosRepaired++;
  }
  if (photosRepaired) console.log(`typeform-poll: repaired photos on ${photosRepaired} submission(s)`);

  return json({ ok: true, forms: results, photos_repaired: photosRepaired });
});
