import { assertEquals, assert, assertThrows } from 'jsr:@std/assert';
import { shopifyPreview, shopifyType, standardMetafields, standardTags, groupsetText, costPerItem, costHeaders, inventoryHeaders, handleFor, mergeTags, parseHandleExport, canExportCost, isNewCondition, conditionText, productCategory, brandName, materialText, standardsSettings } from './shopify-standards.ts';
import { preparationCosts, bikeTotalCost } from './bike-total-cost.ts';
import { ebayConditionId } from './ebay-condition.ts';
const settings = { enabled: true, cost_basis: 'total' as const };
const bike = { id: 'bike', reference: 'TEST-1', make: 'TREK', model: 'Domane', condition: 'as_new', bike_type: 'road', purchase_price: 1000, size: '54', year: 2026 };
Deno.test('as_new road: As new, FALSE, Google used, Road Bike', () => {
  const p = shopifyPreview(bike, [], '', settings);
  assertEquals(p.condition, 'As new'); assertEquals(standardMetafields(p, bike)['custom.brand_new_bike_'], 'FALSE');
  assertEquals(isNewCondition(bike.condition), false); assertEquals(p.type, 'Road Bike'); assertEquals(ebayConditionId(null), '3000');
});
Deno.test('only exact new is new; condition aliases normalise case and spaces', () => {
  assertEquals(isNewCondition(' New '), true);
  for (const value of ['as_new', 'like new', 'New (Other)', 'brand new', 'ex_demo']) assertEquals(isNewCondition(value), false);
  for (const v of ['as_new', ' LIKE NEW ', 'New (Other)']) assertEquals(conditionText(v), 'As new');
  for (const v of ['ex_demo','Ex-demo']) assertEquals(conditionText(v), 'Ex-demo');
  for (const [a,b] of [['excellent','Used - Excellent'],['good','Used - Good'],['fair','Used - Fair'],['used','Used']]) assertEquals(conditionText(a),b);
});
Deno.test('TREK gravel SRAM Force AXS carbon: exact brand type and all tags', () => {
  const b = { ...bike, bike_type: 'gravel', frame_material: 'carbon', spec_values: { drivetrain: { groupset: 'SRAM Force AXS' } } };
  const p = shopifyPreview(b, [], '', settings);
  assertEquals(p.brand, 'Trek'); assertEquals(p.type, 'Gravel Bike');
  assertEquals(p.tags, ['brand_trek','type_gravel_bike','material_carbon','groupset_sram','shifting_electronic','condition_as_new','Size 54','2026']);
});
Deno.test('electric types and exact non-electric labels', () => {
  assertEquals(shopifyType({ bike_type: 'gravel', is_electric: true }), 'Electric Road Bike');
  assertEquals(shopifyType({ bike_type: 'hybrid', is_electric: true }), 'Electric Bike');
  assertEquals(shopifyType({ bike_type: 'electric' }), 'Electric Road Bike');
  const types = { touring:'Road Bike', cyclocross:'Cyclocross bike', mtb_hardtail:'Mountain Bike', mtb_full_sus:'Mountain Bike', tt:'Time Trial Bike', track:'Track Bike', city:'Hybrid Bike', kids:'Kids Bike' };
  for (const [a,b] of Object.entries(types)) assertEquals(shopifyType({bike_type:a}),b);
  assertEquals(shopifyType({bike_type:''}), '');
});
Deno.test('total cost uses the same sum, purchase only, genuine zero and unknown', () => {
  const costs = preparationCosts([{bike_id:'bike',cost_price:100,quantity:1}], [{bike_id:'bike',estimated_cost:50,actual_cost:null}], false);
  assertEquals(costPerItem(bike, costs.bike, 'total'), '1150.00'); assertEquals(bikeTotalCost(bike, costs.bike),1150);
  assertEquals(costPerItem(bike, costs.bike, 'purchase'),'1000.00');
  assertEquals(costPerItem({purchase_price:0}, undefined, 'total'),'0.00');
  const p = shopifyPreview({...bike,purchase_price:null}, [], '', settings);
  assertEquals(p.cost,''); assert(p.warnings.includes('Cost is unknown; left blank'));
});
Deno.test('customer service has no cost column, owner/accountant do', () => {
  assertEquals(canExportCost(['customer_service']),false); assertEquals(canExportCost(['accountant']),true);
  assertEquals(costHeaders(['Handle','Variant Price','Cost per item'],false),['Handle','Variant Price']);
  assertEquals(costHeaders(['Handle','Variant Price','Image Src'],true),['Handle','Variant Price','Cost per item','Image Src']);
  assertEquals(shopifyPreview(bike,[],'',settings,undefined,false).cost,undefined);
});
Deno.test('saved handle survives title changes', () => {
  const first = handleFor(bike,'First title');
  assertEquals(handleFor({...bike,shopify_handle:first},'Changed title'),first);
});
Deno.test('Shopify-added tags survive replacement', () => {
  assertEquals(mergeTags(['road','Summer sale','brand_trek'],['road','brand_trek'],['type_road_bike','brand_trek']),['Summer sale','type_road_bike','brand_trek']);
});
Deno.test('handle import parses quoted multiline fields and skips duplicate SKU', () => {
  const p = parseHandleExport('\uFEFFHandle,Variant SKU,Title\r\nx,ABC,"Multi\nline"\r\ny,DUP,One\r\nz,DUP,Two\r\nx,,Image\r\n');
  assertEquals(p.handles,[{sku:'ABC',handle:'x'}]); assertEquals(p.warnings,['SKU DUP appears twice or more; skipped']);
  assertThrows(()=>parseHandleExport('Handle,Title\nx,Test'));
  assertThrows(()=>parseHandleExport('Handle,Variant SKU\nx,"broken'));
});
Deno.test('blank fields, unsupported collection, contradictory condition and groupset warn', () => {
  const empty = shopifyPreview({...bike,make:'',bike_type:'',condition:''},[],'',settings);
  assert(empty.warnings.includes('Condition is blank')); assert(empty.warnings.includes('Bike type is blank')); assert(empty.warnings.includes('Make is blank'));
  assert(shopifyPreview({...bike,bike_type:'cargo'},[],'',settings).warnings.some(w=>w.includes('no collection')));
  assert(shopifyPreview({...bike,condition:'new',condition_notes:'This was used'},[],'',settings).warnings.some(w=>w.includes('notes say used')));
  assert(shopifyPreview({...bike,spec_values:{groupset:'SRAM Force'}},[],'Trek Shimano',settings).warnings.some(w=>w.includes('disagrees')));
});
Deno.test('brand material category and fitted groupset win', () => {
  assertEquals(brandName(' s-WORKS '),'Specialized'); assertEquals(brandName(' bmc '),'BMC'); assertEquals(brandName('DI LUCA'),'Di Luca');
  assertEquals(materialText(' Carbon Fibre '),'Carbon');
  assert(productCategory('Electric Road Bike').endsWith(' > Electric Bikes'));
  const b = {...bike,spec_values:{groupset:'Shimano 105'}};
  assertEquals(groupsetText(b,[{slot:'groupset',component:{brand:'SRAM',model:'Force AXS'}}]),'SRAM Force AXS');
  assert(!standardTags({...bike,condition:'',size:null,year:null},'').some(t=>t.startsWith('groupset_')||t.startsWith('material_')||t.startsWith('condition_')));
});
Deno.test('standards off retains existing CSV text and settings default off', () => {
  const p = shopifyPreview(bike, [], '', {enabled:false,cost_basis:'total'});
  assertEquals(p.brand,'TREK'); assertEquals(p.type,'road'); assertEquals(p.tags,['road','TREK','Size 54','2026']);
  assertEquals(standardsSettings(null),{enabled:false,cost_basis:'total',stock_quantity:1,inventory_location:''});
});
Deno.test('CSV stock defaults to one, preserves dealer settings and adds missing stock columns', () => {
  assertEquals(standardsSettings({enabled:true,cost_basis:'purchase',stock_quantity:2,inventory_location:' Main Shop '}), {enabled:true,cost_basis:'purchase',stock_quantity:2,inventory_location:'Main Shop'});
  for (const stock_quantity of [-1, 1.5, 1000, '2', null]) assertEquals(standardsSettings({stock_quantity}).stock_quantity, 1);
  assertEquals(standardsSettings({stock_quantity:0}).stock_quantity, 0);
  const headers = inventoryHeaders(['Handle','Variant Price']);
  assertEquals(headers, ['Handle','Variant Price','Variant Inventory Tracker','Variant Inventory Qty','Variant Inventory Policy','Variant Fulfillment Service']);
  assertEquals(inventoryHeaders(headers), headers);
});
Deno.test('eBay CSV respects the live selected/default condition', () => {
  assertEquals(ebayConditionId('NEW_OTHER','NEW'),'1500');
  assertEquals(ebayConditionId(null,'NEW'),'1000');
  assertEquals(ebayConditionId(null,null),'3000');
});
