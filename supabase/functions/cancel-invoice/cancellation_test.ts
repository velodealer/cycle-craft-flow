import { assertEquals, assert } from 'https://deno.land/std@0.224.0/assert/mod.ts';
const originalServe = Deno.serve;
let handler: (r: Request) => Promise<Response>;
Deno.serve = ((fn: typeof handler) => { handler=fn; return {} as any; }) as any;
await import('./index.ts');
Deno.serve = originalServe;
const user='00000000-0000-4000-8000-000000000001', biz='00000000-0000-4000-8000-000000000002', id='00000000-0000-4000-8000-000000000003';
async function run(opts: { paid?: boolean; role?: boolean; providerPaid?: boolean; fail?: boolean; deposit?: boolean; confirm?: boolean; xero?: boolean }) {
  const prev=globalThis.fetch;
  const keys=['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','SUPABASE_ANON_KEY','QUICKBOOKS_ENVIRONMENT'];
  const saved=keys.map(k=>Deno.env.get(k));
  Deno.env.set(keys[0],'https://cancel-test.invalid'); Deno.env.set(keys[1],'test-service'); Deno.env.set(keys[2],'test-anon'); Deno.env.set(keys[3],'sandbox');
  const writes: string[]=[];
  globalThis.fetch=async (input, init) => {
    const url=new URL(input instanceof Request ? input.url : String(input));
    let data: any=[];
    if (url.pathname.endsWith('/auth/v1/user')) data={id:user};
    else if (url.pathname.endsWith('/rpc/has_any_role')) data=opts.role!==false;
    else if (url.pathname.endsWith('/profiles')) data={id:user,business_id:biz};
    else if (url.pathname.endsWith('/invoices')) data={id,business_id:biz,status:opts.paid?'paid':'issued',paid_at:null,deposit_received_at:opts.deposit?'2026-12-24':null,quickbooks_invoice_id:opts.xero?null:'42',xero_invoice_id:opts.xero?'x42':null,is_demo:false};
    else if (url.pathname.endsWith('/integrations')) data={id:'integ',is_active:true,settings:{refresh_token:'dummy-refresh',access_token:'dummy',access_token_expires_at:'2099-01-01',realm_id:'dummy',tenant_id:'dummy'}};
    else if (url.pathname.endsWith('/rpc/cancel_invoice_state')) { const body=JSON.parse(String(init?.body)); writes.push(body.p_finish?'finish':'start'); data={ok:true}; }
    else if (url.pathname.includes('/Invoices/x42')) data={Invoices:[{InvoiceID:'x42',Status:opts.providerPaid?'PAID':'AUTHORISED',Total:1000,AmountDue:opts.providerPaid?0:500}]};
    else if (url.pathname.endsWith('/Invoices')) {writes.push('xero-void');data={Invoices:[{Status:'VOIDED'}]};}
    else if (url.pathname.includes('/invoice/42')) data={Invoice:{Id:'42',SyncToken:'1',TotalAmt:1000,Balance:opts.providerPaid?0:500}};
    else if (url.pathname.endsWith('/invoice')) { writes.push('void'); if (opts.fail) return new Response('provider refused',{status:500}); data={Invoice:{Id:'42'}}; }
    return new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
  };
  try {
    const r=await handler(new Request('https://local.invalid',{method:'POST',headers:{Authorization:'Bearer dummy','Content-Type':'application/json'},body:JSON.stringify({invoice_id:id,confirm_deposit:!!opts.confirm})}));
    const body=await r.json(); return {status:r.status,body,writes};
  } finally { globalThis.fetch=prev; keys.forEach((k,i)=>saved[i]===undefined?Deno.env.delete(k):Deno.env.set(k,saved[i]!)); }
}
Deno.test('non-managers and fully paid local invoices never touch accounting', async()=>{
  for(const opts of [{role:false},{paid:true}]) {const r=await run(opts);assert(r.status>=400);assertEquals(r.writes,[]);}
});
Deno.test('fully paid QuickBooks invoices are blocked before cancellation starts', async()=>{
  const r=await run({providerPaid:true}); assertEquals(r.status,409); assertEquals(r.writes,[]);
});
Deno.test('a deposit needs explicit confirmation and is not refunded',async()=>{
  const no=await run({deposit:true});assertEquals(no.status,409);assertEquals(no.writes,[]);
  const yes=await run({deposit:true,confirm:true});assertEquals(yes.status,200);assertEquals(yes.writes,['start','void','finish']);
});
Deno.test('provider failure never finalizes stock cancellation',async()=>{
  const r=await run({fail:true});assert(r.status>=400);assertEquals(r.writes,['start','void']);
});

Deno.test('Xero fully paid invoices block cancellation and unpaid invoices void before stock is restored',async()=>{
 const paid=await run({xero:true,providerPaid:true});assertEquals(paid.status,409);assertEquals(paid.writes,[]);
 const unpaid=await run({xero:true});assertEquals(unpaid.status,200);assertEquals(unpaid.writes,['start','xero-void','finish']);
});
