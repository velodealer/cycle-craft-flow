import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  answerValue, cardSummary, fieldTitles, formAnswers, mergeBikeDetails, safeLink, submissionBikeExtras,
  submissionEmailDetails, submissionSections, websiteBikeHandle, withDefinition,
} from './submission-answers.ts';
import { submissionEmail } from './email-templates.ts';
import { allowedFileType } from './typeform-files.ts';
import { automaticSource } from './typeform-extract.ts';
import { submissionBikeFields } from '../../../src/lib/partExchangeSpokes.ts';

const text = (ref: string, value: string) => ({ type: 'text', field: { id: `id-${ref}`, ref }, text: value });
const choice = (ref: string, label: string) => ({ type: 'choice', field: { id: `id-${ref}`, ref }, choice: { label } });
const file = (ref: string) => ({ type: 'file_url', field: { id: `id-${ref}`, ref }, file_url: `https://api.typeform.com/forms/x/${ref}.jpg` });

// Shape of the two newer forms: grouped pages hold the real questions.
const definition = {
  id: 'KRTRjXU3', title: 'Part exchange your bike (2026)',
  fields: [
    { id: 'id-wanted_bike', ref: 'wanted_bike', title: 'Which of our bikes would you like?', type: 'short_text' },
    { id: 'g1', ref: 'frame_group', title: 'Tell us about the frame', type: 'inline_group', properties: { description: 'x', fields: [
      { id: 'id-frame_size', ref: 'frame_size', title: 'Size', type: 'short_text', properties: { fields: [
        { id: 'id-deep', ref: 'deep', title: 'Deeper question', type: 'short_text' },
      ] } },
    ] } },
    { id: 'id-faults', ref: 'faults', title: 'Do any of these apply?', type: 'multiple_choice' },
  ],
};

const sell = {
  form_id: 'AYbAM1Qp', hidden: { catalog_url: 'https://99spokes.com/bikes/trek/2022/madone', catalog_id: 'trek-madone-2022' },
  answers: [
    text('bike_brand', 'Trek'), text('bike_model', 'Madone SL 6'), text('bike_year', '2022'), choice('bike_type', 'Gravel or cyclocross'),
    text('frame_size', '54'), text('frame_colour', 'Green'), text('frame_material', 'carbon fibre'), text('groupset', 'Shimano Ultegra'),
    text('wheels', 'Hunt 50'), choice('power_meter', 'Yes'), text('upgrades', 'New saddle'),
    choice('condition', 'Good: normal wear and small scuffs'),
    { type: 'choices', field: { ref: 'faults' }, choices: { labels: ['Deep scratches or paint chips', 'Crashed or had a hard knock'] } },
    text('faults_detail', 'Dropped it once'), text('last_service', '6 to 12 months ago'), text('mileage', '2000'),
    choice('ownership', "It's on finance or a Cycle to Work scheme"),
    { type: 'choices', field: { ref: 'included' }, choices: { labels: ['Pedals'], other: 'Bottle cages' } },
    { type: 'number', field: { ref: 'asking_price' }, number: 1500 }, choice('photos_how', 'Send them on WhatsApp after this form'),
    text('postcode', 'B1 1AA'), choice('contact_by', 'WhatsApp'),
  ],
};

const partExchange = {
  form_id: 'KRTRjXU3', definition,
  hidden: { bike_url: 'https://broximo.co.uk/products/Pinarello-Dogma-F-2023?utm=x', bike_price: '4500' },
  answers: [
    text('wanted_bike', 'Pinarello Dogma F'), choice('top_up', 'Up to £500'), choice('pay_how', 'Card or PayPal'), choice('trade_type', 'One bike'),
    text('frame_size', '56'), choice('condition', 'Like new: hardly ridden, no marks'), choice('ownership', "I'm trading it in for someone else"),
    { type: 'number', field: { ref: 'trade_value' }, number: 2000 }, file('photo_side'), text('full_name', 'Sam Rider'),
  ],
};

const itemTrade = {
  form_id: 'KRTRjXU3', hidden: {},
  answers: [text('wanted_bike', 'Colnago C68'), choice('trade_type', 'A car, watch or precious metals'), text('item_detail', 'Rolex Submariner 2019\nBox and papers'), { type: 'number', field: { ref: 'item_value' }, number: 7000 }],
};

Deno.test('old form: tick-all answers, Other text and titles show; file links do not', () => {
  const old = {
    form_id: 'umPdn7Ss', definition: { fields: [{ id: 'a1', ref: 'u-1', title: 'What is included?' }, { id: 'a2', ref: 'u-2', title: 'Your offer price' }, { id: 'a3', ref: 'u-3', title: 'Asking price' }] },
    answers: [
      { type: 'choices', field: { id: 'a1', ref: 'u-1' }, choices: { labels: ['Pedals', 'Charger'], other: 'Lights' } },
      { type: 'choice', field: { id: 'x' }, choice: { other: 'Recumbent trike' } },
      { type: 'number', field: { id: 'a2', ref: 'u-2' }, number: 900 }, { type: 'number', field: { id: 'a3', ref: 'u-3' }, number: 1200 },
      { type: 'file_url', field: { id: 'p' }, file_url: 'https://api.typeform.com/secret.jpg' },
      { type: 'boolean', field: { id: 'b' }, boolean: false },
    ],
  };
  assertEquals(formAnswers(old).map((a) => [a.title, a.value]), [
    ['What is included?', 'Pedals, Charger, Other: Lights'], ['Question', 'Other: Recumbent trike'], ['Your offer price', '900'], ['Asking price', '1200'], ['Question', 'No'],
  ]);
  // Staff who cannot see money: older forms are filtered by wording, and the asking price stays.
  assertEquals(formAnswers(old, true).map((a) => a.title), ['What is included?', 'Question', 'Asking price', 'Question']);
  assertEquals(submissionSections(old).length, 0);
  assertEquals(submissionBikeExtras(old), {});
});

Deno.test('question titles are found inside grouped pages at every level', () => {
  const titles = fieldTitles(definition);
  assertEquals(titles.get('frame_size'), 'Size');
  assertEquals(titles.get('id-deep'), 'Deeper question');
  assertEquals(formAnswers(partExchange).find((a) => a.ref === 'frame_size')?.title, 'Size');
});

Deno.test('sell response: sections, card badges and bike details', () => {
  const sections = submissionSections(sell);
  assertEquals(sections.map((s) => s.title), ['The deal', 'Their bike', 'Condition', 'Ownership and extras', 'Contact']);
  const bike = sections[1].rows;
  assertEquals(bike.at(-1), { ref: 'catalog_url', title: '99 Spokes', value: 'View on 99 Spokes', href: 'https://99spokes.com/bikes/trek/2022/madone' });
  assertEquals(sections[3].rows[1].value, 'Pedals, Other: Bottle cages');

  assertEquals(cardSummary(sell, 0), { size: '54', condition: 'Good', wants: null, priceIsMoneyAnswer: false, badges: ['On finance', 'Crash or frame damage', 'Photos coming on WhatsApp'], item: null });
  assertEquals(cardSummary(sell, 2).badges.includes('Photos coming on WhatsApp'), false);

  assertEquals(submissionBikeExtras(sell), {
    size: '54', colour: 'Green', frame_material: 'Carbon', bike_type: 'gravel', condition: 'good',
    condition_notes: "Customer's description (not inspected)\nFaults: Deep scratches or paint chips, Crashed or had a hard knock\nMore detail: Dropped it once\nLast service: 6 to 12 months ago\nMileage: 2000\nChanges or upgrades: New saddle",
    accessories_included: 'Pedals, Other: Bottle cages',
    spec_values: { drivetrain: { groupset: 'Shimano Ultegra', power_meter: 'Yes' }, wheels: { wheelset: 'Hunt 50' } },
  });
  // Electric sets both fields; "Needs repair" has no app condition so it stays in the notes.
  const electric = submissionBikeExtras({ answers: [choice('bike_type', 'Electric'), choice('condition', 'Needs repair: damaged or not rideable')] });
  assertEquals([electric.bike_type, electric.is_electric, electric.condition], ['electric', true, undefined]);
  assert(electric.condition_notes.includes('Condition: Needs repair'));
  assert(!('inspected_at' in electric) && !('inspection_status' in electric));
});

Deno.test('part exchange response: wanted bike, safe links, money hidden by ref, not-the-owner badge', () => {
  const sections = submissionSections(partExchange);
  assertEquals(sections[0], { title: 'Bike they want', rows: [
    { ref: 'wanted_bike', title: 'Bike they want', value: 'Pinarello Dogma F' },
    { ref: 'bike_url', title: 'Bike on our website', value: 'View the bike on the website', href: 'https://broximo.co.uk/products/Pinarello-Dogma-F-2023?utm=x' },
    { ref: 'bike_price', title: 'Our price', value: '4500' },
  ] });
  const hiddenMoney = submissionSections(partExchange, true).flatMap((s) => s.rows.map((r) => r.ref));
  for (const ref of ['bike_price', 'trade_value', 'top_up', 'pay_how']) assertEquals(hiddenMoney.includes(ref), false);
  assertEquals(formAnswers(partExchange, true).some((a) => ['trade_value', 'top_up', 'pay_how'].includes(a.ref)), false);
  // asking_price stays visible on these forms even though its question says "price".
  assertEquals(formAnswers({ ...sell, definition: { fields: [{ ref: 'asking_price', title: "Price you'd like, in pounds" }] } }, true).some((a) => a.ref === 'asking_price'), true);

  assertEquals(cardSummary(partExchange, 1), { size: '56', condition: 'Like new', wants: 'Pinarello Dogma F', priceIsMoneyAnswer: true, badges: ['Not the owner'], item: null });
  assertEquals(websiteBikeHandle(partExchange.hidden.bike_url), 'pinarello-dogma-f-2023');

  // Links to anywhere else, or not https, are never shown or matched.
  for (const bad of ['http://broximo.co.uk/products/x', 'https://broximo.co.uk.evil.com/products/x', 'javascript:alert(1)', 'https://user@broximo.co.uk/products/x', '']) {
    assertEquals(safeLink(bad, 'broximo.co.uk'), null);
    assertEquals(websiteBikeHandle(bad), null);
    assertEquals(submissionSections({ ...partExchange, hidden: { bike_url: bad } })[0].rows.some((r) => r.ref === 'bike_url'), false);
  }
  assertEquals(safeLink('https://www.broximo.co.uk/products/x', 'broximo.co.uk'), 'https://www.broximo.co.uk/products/x');
});

Deno.test('car or watch trade: card is titled with the item and carries its value', () => {
  assertEquals(cardSummary(itemTrade, 0).item, { title: 'Rolex Submariner 2019', value: 7000 });
  assertEquals(submissionSections(itemTrade).find((s) => s.title === 'Other items being traded')?.rows.map((r) => r.ref), ['trade_type', 'item_detail', 'item_value']);
  assertEquals(submissionSections(itemTrade, true).flatMap((s) => s.rows).some((r) => r.ref === 'item_value'), false);
  assertEquals(cardSummary({ answers: [choice('trade_type', 'A car, watch or precious metals')] }, 0).item, { title: 'Car, watch or precious metals', value: null });
});

Deno.test('response imported by polling: gets the form definition once, and is still saved when that fails', async () => {
  const polled = { form_id: 'KRTRjXU3', answers: [text('frame_size', '56')] }; // the responses API sends no definition
  let calls = 0;
  const saved = await withDefinition(polled, () => { calls++; return Promise.resolve({ ...definition, workspace: { href: 'private' }, settings: {} }); });
  assertEquals(calls, 1);
  assertEquals(Object.keys(saved.definition), ['id', 'title', 'fields']);
  assertEquals(formAnswers(saved)[0].title, 'Size');

  // A webhook payload that already has its questions is left alone.
  assertEquals(await withDefinition(partExchange, () => { calls++; return Promise.resolve({}); }), partExchange);
  assertEquals(calls, 1);

  // Typeform down: the submission is unchanged and still usable (built-in label, not "Question").
  const failed = await withDefinition(polled, () => Promise.reject(new Error('Typeform request failed [500]')));
  assertEquals(failed, polled);
  assertEquals(formAnswers(failed)[0].title, 'Size');
});

Deno.test('creating a bike: customer answers fill it, a staff-chosen 99 Spokes match wins', () => {
  const sub = { bike_make: 'Trek', bike_model: 'Madone SL 6', bike_year: 2022, raw_payload: { form_response: sell } };
  const plain = submissionBikeFields(sub);
  assertEquals([plain.make, plain.size, plain.colour, plain.bike_type, plain.condition], ['Trek', '54', 'Green', 'gravel', 'good']);

  const chosen = submissionBikeFields(sub, {
    raw: { id: 'madone-2022' },
    mapped: { bikeFields: { make: 'Trek', model: 'Madone SL 6 Gen 7', year: 2023, colour: '', bike_type: 'road' }, specValues: { drivetrain: { groupset: 'Shimano 105 Di2', speed: 12 } }, components: [], sizes: [] },
    size: null,
  });
  assertEquals([chosen.model, chosen.year, chosen.bike_type], ['Madone SL 6 Gen 7', 2023, 'road']);
  assertEquals([chosen.size, chosen.colour, chosen.condition], ['54', 'Green', 'good']); // the match had none of these
  assertEquals(chosen.spec_values, { drivetrain: { groupset: 'Shimano 105 Di2', power_meter: 'Yes', speed: 12 }, wheels: { wheelset: 'Hunt 50' } });
  assertEquals(mergeBikeDetails({ size: '54' }, { size: null, weight_kg: null }), { size: '54', weight_kg: null });
});

Deno.test('notification email: wording per form, new details, every answer escaped', () => {
  const px = submissionEmail({ submission_type: 'part_exchange', customer_name: '<b>Sam</b>', asking_price: 2000, photo_urls: [] }, 'https://app.example', {
    ...partExchange, answers: [...partExchange.answers, text('postcode', 'B1 <script>x</script>'), choice('contact_by', 'Phone call'), { type: 'choices', field: { ref: 'faults' }, choices: { labels: ['None of these'] } }],
  });
  assertEquals(px.subject, 'New part exchange enquiry from <b>Sam</b>');
  assert(px.html.includes('New part exchange enquiry') && px.html.includes('Pinarello Dogma F') && px.html.includes('Phone call') && px.html.includes('None of these'));
  assert(px.html.includes('&lt;b&gt;Sam&lt;/b&gt;') && px.html.includes('B1 &lt;script&gt;'));
  assert(!px.html.includes('<script>') && !px.html.includes('<b>Sam'));

  const buy = submissionEmail({ submission_type: 'sale', customer_name: 'Jo', photo_urls: ['a'] }, 'https://app.example', sell);
  assertEquals(buy.subject, 'New bike to buy from Jo');
  assertEquals(submissionEmailDetails(sell).rows.map((r) => r[0]), ['Size', 'Condition', 'Faults', 'Ownership', 'Postcode', 'Contact by']);
  // Older forms and callers without the response still get an email.
  assertEquals(submissionEmail({ customer_name: 'Al' }, 'https://app.example').subject, 'New bike to buy from Al');
});

Deno.test('photos: AVIF and HEIC are accepted, by name when Typeform only says "a file"', () => {
  assertEquals(allowedFileType('image/avif', 'x.avif'), 'image/avif');
  assertEquals(allowedFileType('application/octet-stream', 'https://api.typeform.com/files/IMG_2291.HEIC'), 'image/heic');
  assertEquals(allowedFileType(null, 'https://api.typeform.com/files/a.JPG?x=1'), 'image/jpeg');
  assertEquals(allowedFileType('text/html', 'x.jpg'), null);
  assertEquals(allowedFileType('application/octet-stream', 'x.exe'), null);
});

Deno.test('Map fields: shows what each field uses automatically', () => {
  const fields = [{ ref: 'bike_brand', title: 'Brand' }, { ref: 'trade_value', title: 'How much would you like?' }];
  assertEquals(automaticSource('bike_make', 'KRTRjXU3', fields), 'Brand');
  assertEquals(automaticSource('asking_price', 'KRTRjXU3', fields), 'How much would you like?');
  assertEquals(automaticSource('submission_type', 'KRTRjXU3', fields), 'always Part exchange for this form');
  assertEquals(automaticSource('submission_type', 'OLD', fields), null);
  assertEquals(automaticSource('postcode', 'OLD', fields), null);
});
