/* Ledger schema v3: integer NZD cents, stable UUIDs; no destructive migration. */
(function(root){
'use strict';
const statuses=['Reserved','Ready','Posted','Delivered'];
const kinds=['Received','Restock ordered','Giveaway','Personal','Adjustment in','Adjustment out'];
const integer=(n,min=0)=>Number.isSafeInteger(n)&&n>=min;
const str=v=>typeof v==='string';
const date=v=>str(v)&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const id=()=>globalThis.crypto?.randomUUID?.()||'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const seed=()=>({schema:3,products:[],orders:[],movements:[],royalties:[],settings:{seller:'',contact:'',royalties:false,gstRegistered:false,gstNumber:'',gstStart:'',priceMode:'inclusive'}});
function upgradeV1(s){
 if(s?.schema!==1)return s;
 const {books,...rest}=s;
 if(!Array.isArray(books)||!Array.isArray(s.orders)||!Array.isArray(s.movements)||!Array.isArray(s.royalties))throw Error('Invalid legacy ledger');
 return {...rest,schema:2,products:books.map(b=>({...b,category:'Books',sku:'',tracked:true})),settings:{seller:'',contact:'',royalties:s.royalties.length>0},orders:s.orders.map(o=>({...o,paymentMethod:'',lines:o.lines.map(({book,...l})=>({...l,product:book,description:books.find(b=>b.id===book)?.title,tracked:true}))})),movements:s.movements.map(({book,...x})=>({...x,product:book}))};
}
function upgrade(s){
 s=upgradeV1(s);
 if(s?.schema!==2)return s;
 return {...s,schema:3,settings:{...s.settings,gstRegistered:false,gstNumber:'',gstStart:'',priceMode:'inclusive'},orders:s.orders.map(o=>({...o,buyerDetails:'',tax:{registered:false,number:'',mode:'none',seller:'',contact:''}}))};
}
const gstNumber=v=>typeof v==='string'&&/^\d{8,9}$/.test(v);
function taxFor(settings,supplyDate){
 const registered=settings.gstRegistered&&supplyDate>=settings.gstStart;
 return {registered,number:registered?settings.gstNumber:'',mode:registered?settings.priceMode:'none',seller:settings.seller,contact:settings.contact};
}
function stock(s,b){
 let onHand=0,incoming=0,reserved=0;
 for(const m of s.movements.filter(x=>x.product===b)){
  if(m.kind==='Restock ordered')incoming+=m.qty;
  else if(['Received','Adjustment in'].includes(m.kind))onHand+=m.qty;
  else onHand-=m.qty;
 }
 for(const o of s.orders.filter(x=>x.physical)){
  const qty=o.lines.filter(l=>l.product===b&&l.tracked).reduce((n,l)=>n+l.qty,0);
  if(['Posted','Delivered'].includes(o.status))onHand-=qty;else reserved+=qty;
 }
 return {onHand,incoming,reserved,available:onHand-reserved};
}
const subtotal=o=>o.lines.reduce((n,l)=>n+l.qty*l.price,0);
const base=o=>subtotal(o)+o.shipping;
function taxAmounts(o){
 const n=base(o);if(!integer(n))throw Error('Invalid order amount');
 if(!o.tax?.registered)return {exclusive:n,gst:0,inclusive:n};
 const raw=BigInt(n), divisor=o.tax.mode==='inclusive'?23n:100n, multiplier=o.tax.mode==='inclusive'?3n:15n;
 const gst=Number((raw*multiplier+divisor/2n)/divisor);
 const result=o.tax.mode==='inclusive'?{exclusive:n-gst,gst,inclusive:n}:{exclusive:n,gst,inclusive:n+gst};
 if(!integer(result.inclusive))throw Error('Order total too large');
 return result;
}
const total=o=>taxAmounts(o).inclusive;
const balance=o=>total(o)-o.paid;
const net=o=>o.paid-o.postage;
function validate(s){
 s=upgrade(s);
 const fail=m=>{throw new Error(m)};
 if(!s||s.schema!==3)fail('Unsupported backup schema. Existing records were not changed.');
 for(const key of ['products','orders','movements','royalties']){
  if(!Array.isArray(s[key]))fail('Missing '+key);
  const ids=new Set();for(const x of s[key]){if(!x||!str(x.id)||!x.id||ids.has(x.id))fail('Duplicate or invalid ID in '+key);ids.add(x.id);}
 }
 const products=new Set(s.products.map(b=>b.id));
 for(const b of s.products)if(!str(b.title)||!b.title.trim()||!integer(b.price)||!str(b.category)||!str(b.sku)||typeof b.tracked!=='boolean')fail('Invalid product');
 if(!s.settings||!str(s.settings.seller)||!str(s.settings.contact)||typeof s.settings.royalties!=='boolean'||typeof s.settings.gstRegistered!=='boolean'||!str(s.settings.gstNumber)||!str(s.settings.gstStart)||!['inclusive','exclusive'].includes(s.settings.priceMode))fail('Invalid settings');
 if(s.settings.gstRegistered&&(!gstNumber(s.settings.gstNumber)||!date(s.settings.gstStart)||!s.settings.seller.trim()))fail('Registered GST mode requires seller, valid-format GST number and effective date');
 for(const o of s.orders){
  if(!date(o.date)||!str(o.customer)||!str(o.source)||!o.source.trim()||typeof o.physical!=='boolean'||!statuses.includes(o.status)||!integer(o.shipping)||!integer(o.postage)||!integer(o.paid)||!str(o.notes)||!str(o.paymentMethod)||!str(o.buyerDetails)||!Array.isArray(o.lines)||!o.lines.length)fail('Invalid order');
  for(const l of o.lines)if(!products.has(l.product)||!str(l.description)||!l.description.trim()||typeof l.tracked!=='boolean'||!integer(l.qty,1)||!integer(l.price)||!integer(l.qty*l.price))fail('Invalid order item');
  const t=o.tax;if(!t||typeof t.registered!=='boolean'||!str(t.number)||!str(t.seller)||!str(t.contact)||!['none','inclusive','exclusive'].includes(t.mode))fail('Invalid tax snapshot');
  if(t.registered&&(!gstNumber(t.number)||!t.seller.trim()||t.mode==='none'))fail('Missing registered seller details');
  if(!t.registered&&(t.mode!=='none'||t.number!==''))fail('Unregistered order cannot charge GST');
  if(!integer(total(o)))fail('Invalid total');
  if(t.registered&&total(o)>100000&&(!o.customer.trim()||!o.buyerDetails.trim()))fail('For GST supplies over NZD 1000 enter buyer name and identifying contact details');
 }
 for(const m of s.movements)if(!date(m.date)||!products.has(m.product)||!kinds.includes(m.kind)||!integer(m.qty,1)||!integer(m.cost)||!str(m.notes))fail('Invalid stock movement');
 for(const r of s.royalties)if(!date(r.date)||!str(r.platform)||!r.platform.trim()||!str(r.currency)||!['NZD','AUD','USD','GBP','EUR','CAD','JPY','Other'].includes(r.currency)||!integer(r.amount)||!str(r.notes))fail('Invalid royalty payout');
 // Negative stock is permitted to record historical sales before opening stock is reconciled; flagged in UI.
 return s;
}
function metrics(s){
 return {sales:s.orders.reduce((n,o)=>n+taxAmounts(o).exclusive,0),outputGst:s.orders.reduce((n,o)=>n+taxAmounts(o).gst,0),paid:s.orders.reduce((n,o)=>n+o.paid,0),due:s.orders.reduce((n,o)=>n+Math.max(0,balance(o)),0),net:s.orders.reduce((n,o)=>n+net(o),0),stockCost:s.movements.reduce((n,m)=>n+(m.kind==='Received'?m.cost:0),0),pending:s.orders.filter(o=>o.physical&&!['Posted','Delivered'].includes(o.status)&&o.lines.some(l=>l.tracked)).length,royalties:s.royalties.reduce((n,r)=>{n[r.currency]=(n[r.currency]||0)+r.amount;return n;},{})};
}
function cents(v){const x=String(v).trim();if(!/^\d+(\.\d{1,2})?$/.test(x))throw Error('Enter a non-negative amount with at most two decimal places');const [whole,frac='']=x.split('.');const n=Number(whole)*100+Number(frac.padEnd(2,'0'));if(!integer(n))throw Error('Amount too large');return n;}
const api={seed,upgrade,taxFor,taxAmounts,gstNumber,stock,subtotal,total,balance,net,validate,metrics,cents,id,statuses,kinds};
if(typeof module==='object')module.exports=api;else root.Ledger=api;
})(globalThis);
