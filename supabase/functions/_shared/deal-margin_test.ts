import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { filterDeals, sortDeals } from '../../../src/lib/dealMargin.ts';
import type { BikeRow } from '../../../src/lib/reportMetrics.ts';

const deal = (patch: Partial<BikeRow>): BikeRow => ({
  id: 'bike', reference: 'BPS-TEST-0001', isExport: false, outputVat: 0, inputVat: 0, netVat: 0,
  label: 'Test bike', brand: 'Test', model: 'Bike', status: 'sold', size: '56', bikeType: 'Road',
  frameMaterial: 'Carbon', isElectric: false, groupset: '', source: '', acquiredVia: '', scheme: '',
  bayId: null, intakeDate: '2026-01-01', saleDate: '2026-12-01', revenue: 1000, askingPrice: 1000,
  purchaseCost: 600, logisticsCost: 0, partsCost: 0, labourCost: 0, totalCost: 600, margin: 400,
  marginPct: 0.4, prepCost: 0, daysToSell: 10, ageDays: 0, isSold: true, isStock: false, priceBand: '',
  ...patch,
});

const rows = [
  deal({ id: 'dogma', reference: 'BPS-PIN-9FF7', label: 'Pinarello Dogma F', brand: 'Pinarello', model: 'Dogma F', isExport: true, margin: 2728.29, marginPct: 0.236, saleDate: '2026-12-11' }),
  deal({ id: 'loss', reference: 'BPS-BMC-0127', label: 'BMC Roadmachine', brand: 'BMC', model: 'Roadmachine', margin: -50, marginPct: -0.05, revenue: 800, saleDate: '2026-12-05' }),
  deal({ id: 'even', reference: 'BPS-FOC-8854', label: 'Focus Izalco', brand: 'Focus', model: 'Izalco', margin: 0, marginPct: 0, saleDate: null }),
];

Deno.test('Deal search matches bike reference case-insensitively', () => {
  assertEquals(filterDeals(rows, { query: 'bps-pin-9ff7', sale: 'all', outcome: 'all' }).map((row) => row.id), ['dogma']);
});

Deno.test('Export and UK deal filters are mutually exclusive', () => {
  assertEquals(filterDeals(rows, { query: '', sale: 'export', outcome: 'all' }).map((row) => row.id), ['dogma']);
  assertEquals(filterDeals(rows, { query: '', sale: 'uk', outcome: 'all' }).map((row) => row.id), ['loss', 'even']);
});

Deno.test('Profit and loss filters exclude break-even deals', () => {
  assertEquals(filterDeals(rows, { query: '', sale: 'all', outcome: 'profit' }).map((row) => row.id), ['dogma']);
  assertEquals(filterDeals(rows, { query: '', sale: 'all', outcome: 'loss' }).map((row) => row.id), ['loss']);
  assertEquals(filterDeals(rows, { query: '', sale: 'all', outcome: 'all' }).length, 3);
});

Deno.test('Deal filters combine rather than replacing each other', () => {
  assertEquals(filterDeals(rows, { query: 'dogma', sale: 'export', outcome: 'profit' }).map((row) => row.id), ['dogma']);
  assertEquals(filterDeals(rows, { query: 'dogma', sale: 'uk', outcome: 'profit' }), []);
});

Deno.test('Deal sorting supports newest sale, bike name and numeric margin', () => {
  assertEquals(sortDeals(rows, { key: 'saleDate', direction: 'desc' }).map((row) => row.id), ['dogma', 'loss', 'even']);
  assertEquals(sortDeals(rows, { key: 'label', direction: 'asc' }).map((row) => row.id), ['loss', 'even', 'dogma']);
  assertEquals(sortDeals(rows, { key: 'margin', direction: 'desc' }).map((row) => row.id), ['dogma', 'even', 'loss']);
});
