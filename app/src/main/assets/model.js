/* Ledger schema v1: integer NZD cents, stable UUIDs; no destructive migration. */
(function(root){
'use strict';
const statuses=['Reserved','Ready','Posted','Delivered'];
const kinds=['Received','Restock ordered','Giveaway','Personal','Adjustment in','Adjustment out'];
const integer=(n,min=0)=>Number.isSafeInteger(n)&&n>=min;
const str=v=>typeof v==='string';
const date=v=>str(v)&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const id=()=>globalThis.crypto?.randomUUID?.()||'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const seed=()=>({schema:1,books:[
{id:'jokes',title:'The Big Little Book of Bad Jokes',price:0},
{id:'empty-before',title:'Empty Chair: The World Before',price:2500},
{id:'empty-war',title:'Empty Chair: The World at War',price:2500},
{id:'empty-after',title:'Empty Chair: The World After',price:2500}
],orders:[],movements:[],royalties:[]});
function stock(s,b){
 let onHand=0,incoming=0,reserved=0;
 for(const m of s.movements.filter(x=>x.book===b)){
  if(m.kind==='Restock ordered')incoming+=m.qty;
  else if(['Received','Adjustment in'].includes(m.kind))onHand+=m.qty;
  else onHand-=m.qty;
 }
 for(const o of s.orders.filter(x=>x.physical)){
  const qty=o.lines.filter(l=>l.book===b).reduce((n,l)=>n+l.qty,0);
  if(['Posted','Delivered'].includes(o.status))onHand-=qty;else reserved+=qty;
 }
 return {onHand,incoming,reserved,available:onHand-reserved};
}
const subtotal=o=>o.lines.reduce((n,l)=>n+l.qty*l.price,0);
const total=o=>subtotal(o)+o.shipping;
const balance=o=>total(o)-o.paid;
const net=o=>o.paid-o.postage;
function validate(s){
 const fail=m=>{throw new Error(m)};
 if(!s||s.schema!==1)fail('Unsupported backup schema. Existing records were not changed.');
 for(const key of ['books','orders','movements','royalties']){
  if(!Array.isArray(s[key]))fail('Missing '+key);
  const ids=new Set();for(const x of s[key]){if(!x||!str(x.id)||!x.id||ids.has(x.id))fail('Duplicate or invalid ID in '+key);ids.add(x.id);}
 }
 const books=new Set(s.books.map(b=>b.id));
 for(const b of s.books)if(!str(b.title)||!b.title.trim()||!integer(b.price))fail('Invalid book');
 for(const o of s.orders){
  if(!date(o.date)||!str(o.customer)||!str(o.source)||!o.source.trim()||typeof o.physical!=='boolean'||!statuses.includes(o.status)||!integer(o.shipping)||!integer(o.postage)||!integer(o.paid)||!str(o.notes)||!Array.isArray(o.lines)||!o.lines.length)fail('Invalid order');
  for(const l of o.lines)if(!books.has(l.book)||!integer(l.qty,1)||!integer(l.price)||!integer(l.qty*l.price))fail('Invalid order item');
  if(!integer(total(o)))fail('Invalid total');
 }
 for(const m of s.movements)if(!date(m.date)||!books.has(m.book)||!kinds.includes(m.kind)||!integer(m.qty,1)||!integer(m.cost)||!str(m.notes))fail('Invalid stock movement');
 for(const r of s.royalties)if(!date(r.date)||!str(r.platform)||!r.platform.trim()||!str(r.currency)||!['NZD','AUD','USD','GBP','EUR','CAD','JPY','Other'].includes(r.currency)||!integer(r.amount)||!str(r.notes))fail('Invalid royalty payout');
 // Negative stock is permitted to record historical sales before opening stock is reconciled; flagged in UI.
 return s;
}
function metrics(s){
 return {sales:s.orders.reduce((n,o)=>n+subtotal(o),0),paid:s.orders.reduce((n,o)=>n+o.paid,0),due:s.orders.reduce((n,o)=>n+Math.max(0,balance(o)),0),net:s.orders.reduce((n,o)=>n+net(o),0),stockCost:s.movements.reduce((n,m)=>n+(m.kind==='Received'?m.cost:0),0),pending:s.orders.filter(o=>o.physical&&!['Posted','Delivered'].includes(o.status)).length,royalties:s.royalties.reduce((n,r)=>{n[r.currency]=(n[r.currency]||0)+r.amount;return n;},{})};
}
function cents(v){const x=String(v).trim();if(!/^\d+(\.\d{1,2})?$/.test(x))throw Error('Enter a non-negative amount with at most two decimal places');const [whole,frac='']=x.split('.');const n=Number(whole)*100+Number(frac.padEnd(2,'0'));if(!integer(n))throw Error('Amount too large');return n;}
const api={seed,stock,subtotal,total,balance,net,validate,metrics,cents,id,statuses,kinds};
if(typeof module==='object')module.exports=api;else root.Ledger=api;
})(globalThis);
