import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { extractFromFormResponse, flattenFormFields } from './typeform-extract.ts';

const ans = (ref: string, text: string) => ({ type: 'text', field: { id: `id-${ref}`, ref }, text });

Deno.test('old-style form: saved mapping and type question work as before', () => {
  const map = { submission_type: 'q-type', customer_name: 'q-name', customer_email: 'q-email', bike_make: 'q-make', bike_year: 'q-year', asking_price: 'q-price' };
  const out = extractFromFormResponse({
    form_id: 'OLDFORM1',
    answers: [
      { type: 'choice', field: { ref: 'q-type' }, choice: { label: 'Part exchange my bike' } },
      ans('q-name', 'Jeremy'), { type: 'email', field: { ref: 'q-email' }, email: 'j@example.com' },
      ans('q-make', 'Bianchi'), { type: 'number', field: { ref: 'q-year' }, number: 2021 }, ans('q-price', '£2,000'),
      { type: 'file_url', field: { ref: 'q-photo' }, file_url: 'https://api.typeform.com/x.jpg' },
    ],
  }, map);
  assertEquals(out, {
    submission_type: 'part_exchange', customer_name: 'Jeremy', customer_email: 'j@example.com', customer_phone: null, postcode: null,
    bike_make: 'Bianchi', bike_model: null, bike_year: 2021, frame_number: null, asking_price: 2000, photo_urls: ['https://api.typeform.com/x.jpg'],
  });
  // An unknown form with no type answer still has no type.
  assertEquals(extractFromFormResponse({ form_id: 'OLDFORM1', answers: [] }, map).submission_type, null);
});

Deno.test('new-style form: default refs, hidden type, form default, saved mapping wins', () => {
  const answers = [
    ans('full_name', 'Sam Rider'), { type: 'email', field: { ref: 'email_address' }, email: 's@example.com' },
    { type: 'phone_number', field: { ref: 'mobile' }, phone_number: '+447700900000' }, ans('postcode', 'B1 1AA'),
    ans('bike_brand', 'Trek'), ans('bike_model', 'Madone SL 6'), ans('bike_year', '2022'), ans('frame_number', 'WTU123'),
    { type: 'number', field: { ref: 'trade_value' }, number: 1500 }, ans('other_brand', 'Giant'),
  ];
  const out = extractFromFormResponse({ form_id: 'AYbAM1Qp', hidden: { submission_type: 'part_exchange' }, answers }, {});
  assertEquals(out, {
    submission_type: 'part_exchange', customer_name: 'Sam Rider', customer_email: 's@example.com', customer_phone: '+447700900000', postcode: 'B1 1AA',
    bike_make: 'Trek', bike_model: 'Madone SL 6', bike_year: 2022, frame_number: 'WTU123', asking_price: 1500, photo_urls: [],
  });
  assertEquals(extractFromFormResponse({ form_id: 'AYbAM1Qp', hidden: { submission_type: 'sell' }, answers }, {}).submission_type, 'sale');
  assertEquals(extractFromFormResponse({ form_id: 'AYbAM1Qp', answers }, {}).submission_type, 'sale');
  assertEquals(extractFromFormResponse({ form_id: 'KRTRjXU3', answers }, {}).submission_type, 'part_exchange');
  assertEquals(extractFromFormResponse({ form_id: 'KRTRjXU3', answers }, { bike_make: 'other_brand' }).bike_make, 'Giant');
  // asking_price is preferred over trade_value when both are answered.
  assertEquals(extractFromFormResponse({ answers: [...answers, ans('asking_price', '1800')] }, {}).asking_price, 1800);
});

Deno.test('form field list includes questions nested in multi-question pages', () => {
  const fields = flattenFormFields([
    { id: 'a', ref: 'intro', title: 'Intro', type: 'short_text' },
    { id: 'b', ref: 'page', title: 'Your bike', type: 'inline_group', properties: { fields: [
      { id: 'c', ref: 'bike_brand', title: 'Brand', type: 'short_text' }, { id: 'd', title: 'Year', type: 'number' },
    ] } },
  ]);
  assertEquals(fields.map((f) => f.ref), ['intro', 'page', 'bike_brand', 'd']);
});
