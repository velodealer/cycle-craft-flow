import { assertEquals, assert } from 'jsr:@std/assert';
import { pushBikeToShopify } from './shopify-listing.ts';

Deno.test('live Shopify uses shared standards, cost, existing handle/variant and preserves store tags', async () => {
  const bike: any = { id:'b1',business_id:'biz',reference:'SKU1',make:'TREK',model:'Domane',bike_type:'gravel',condition:'as_new',frame_material:'carbon',purchase_price:1000,asking_price:2000,shopify_handle:'saved-handle',listing_photos:[],spec_values:{groupset:'SRAM Force AXS'} };
  const writes: any[] = [], payloads: any[] = [];
  const client: any = { from(table: string) {
    const filters: Record<string, unknown> = {}; let patch: any = null;
    const chain: any = new Proxy({}, { get(_t, prop) {
      if (prop==='then') return (resolve: any, reject: any) => {
        let data: any;
        if (table==='integrations') data={is_active:true,settings:{shop_domain:'test.myshopify.com',access_token:'test',product_type:'Old Type',vendor:'Old vendor'}};
        else if (table==='bikes') data=bike;
        else if (table==='shopify_listings') data={product_id:'gid://shopify/Product/1',variant_id:'gid://shopify/ProductVariant/2',managed_tags:['road','TREK']};
        else if (table==='app_settings') data={value: String(filters.key).startsWith('shopify_standards')?{enabled:true,cost_basis:'total'}:String(filters.key).startsWith('vat_registered')?false:null};
        else if (table==='parts') data=[{bike_id:'b1',cost_price:100,quantity:1}];
        else if (table==='jobs') data=[{bike_id:'b1',actual_cost:null,estimated_cost:50}];
        else data=[];
        if (patch) writes.push({table,patch});
        return Promise.resolve({data,error:null}).then(resolve,reject);
      };
      return (...args: any[]) => { if (prop==='eq') filters[args[0]]=args[1]; if (prop==='upsert'||prop==='update') patch=args[0]; return chain; };
    }}); return chain;
  }};
  const original=globalThis.fetch;
  globalThis.fetch = (async (_url: any, init: any) => {
    const request=JSON.parse(init.body); let data: any;
    if (request.query.includes('productSet(')) { payloads.push(request.variables); data={productSet:{product:{id:'gid://shopify/Product/1',handle:'saved-handle',variants:{nodes:[{id:'gid://shopify/ProductVariant/2',inventoryItem:{id:'gid://shopify/InventoryItem/3'}}]}},userErrors:[]}}; }
    else if (request.query.includes('taxonomy')) data={taxonomy:{categories:{nodes:[{id:'gid://shopify/TaxonomyCategory/gravel',fullName:'Sporting Goods > Outdoor Recreation > Cycling > Bicycles > Gravel Bikes'}]}}};
    else if (request.query.includes('metafieldDefinitionCreate')) data={metafieldDefinitionCreate:{userErrors:[]}};
    else data={product:{id:'gid://shopify/Product/1',handle:'saved-handle',tags:['road','TREK','Shopify-added'],variants:{nodes:[{id:'gid://shopify/ProductVariant/2'}]}}};
    return new Response(JSON.stringify({data}),{status:200});
  }) as typeof fetch;
  try {
    await pushBikeToShopify(client,bike,1);
    const {input,identifier}=payloads[0];
    assertEquals(input.vendor,'Trek');assertEquals(input.productType,'Gravel Bike');assertEquals(input.handle,'saved-handle');
    assertEquals(identifier,{id:'gid://shopify/Product/1'});assertEquals(input.variants[0].id,'gid://shopify/ProductVariant/2');
    assertEquals(input.variants[0].inventoryItem.cost,'1150.00');assert(input.tags.includes('Shopify-added'));assert(!input.tags.includes('road'));
    assertEquals(input.metafields.find((m: any)=>m.key==='condition').value,'As new');
    assertEquals(input.metafields.find((m: any)=>m.key==='brand_new_bike_').value,'false');
    assertEquals(input.category,'gid://shopify/TaxonomyCategory/gravel');
    assert(!JSON.stringify({title:input.title,body:input.descriptionHtml,tags:input.tags,metafields:input.metafields}).includes('1150'));
    assert(writes.some(w=>w.table==='shopify_listings'&&w.patch.managed_tags.includes('brand_trek')));
  } finally { globalThis.fetch=original; }
});
