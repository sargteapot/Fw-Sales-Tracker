'use strict';
const L=Ledger,main=document.getElementById('main'),nav=document.getElementById('nav');
const native=typeof Native!=='undefined'?Native:null;
const $=id=>document.getElementById(id), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('en-NZ',{style:'currency',currency:'NZD'}).format(n/100);
const amount=n=>(n/100).toFixed(2);
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
let state,tab='Home',blocked=false;
function load(){
 try{const raw=native?native.load():localStorage.getItem('fw-sales-ledger');if(raw){state=L.validate(JSON.parse(raw));}else{state=L.seed();persist(state);}}
 catch(e){blocked=true;state=L.seed();main.innerHTML='<div class="error">Ledger could not be opened. Existing data has not been overwritten. '+esc(e.message)+'</div><button id="recover">Import backup</button><button id="previous">Previous copy</button>';$('recover').onclick=importBackup;$('previous').onclick=()=>native?.previousBackup();}
}
function persist(next){L.validate(next);const raw=JSON.stringify(next);if(native){const result=native.save(raw);if(result!=='OK')throw Error(result);}else localStorage.setItem('fw-sales-ledger',raw);state=next;}
function change(fn){const next=JSON.parse(JSON.stringify(state));fn(next);persist(next);render();}
function attempt(fn){try{fn();}catch(e){alert(e.message);}}
const book=id=>state.books.find(b=>b.id===id)?.title||'Unknown book';
const sorted=a=>[...a].sort((x,y)=>y.date.localeCompare(x.date));
const metric=(title,value)=>'<div class="metric"><small>'+esc(title)+'</small><strong>'+esc(value)+'</strong></div>';
const btn=(label,id,cls='')=>'<button type="button" id="'+esc(id)+'" class="'+cls+'">'+esc(label)+'</button>';
const field=(label,id,value='',type='text',extra='')=>'<label for="'+id+'">'+esc(label)+'</label><input id="'+id+'" type="'+type+'" value="'+esc(value)+'" '+extra+'>';
const select=(label,id,options,value)=>'<label for="'+id+'">'+esc(label)+'</label><select id="'+id+'">'+options.map(x=>{const [v,t]=Array.isArray(x)?x:[x,x];return '<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(t)+'</option>'}).join('')+'</select>';
const notes=(v='')=>'<label for="notes">Notes / reference</label><textarea id="notes">'+esc(v)+'</textarea>';
const bookOptions=()=>state.books.map(b=>[b.id,b.title]);
const number=id=>L.cents($(id).value), val=id=>$(id).value.trim();
function qty(id){const n=Number(val(id));if(!Number.isSafeInteger(n)||n<1)throw Error('Quantity must be a positive whole number');return n;}
function navRender(){nav.innerHTML=['Home','Orders','Stock','Royalties','More'].map(t=>btn(t,'nav-'+t,t===tab?'active':'')).join('');for(const t of ['Home','Orders','Stock','Royalties','More']){const b=$('nav-'+t);if(t===tab)b.setAttribute('aria-current','page');b.onclick=()=>{tab=t;render()};}}
function render(){if(blocked)return;navRender();({Home:home,Orders:orders,Stock:stock,Royalties:royalties,More:more}[tab])();window.scrollTo(0,0);}
function home(){
 const m=L.metrics(state);
 main.innerHTML='<h1>Overview</h1><div class="metrics">'+metric('Book sales (excl. postage)',money(m.sales))+metric('Payments received',money(m.paid))+metric('Outstanding payments',money(m.due))+metric('To dispatch',String(m.pending))+metric('Cash after actual postage',money(m.net))+metric('Received stock cost',money(m.stockCost))+'</div><div class="actions">'+btn('＋ New order','add')+btn('＋ Stock movement','move','secondary')+'</div><h2>Stock by title</h2>'+state.books.map(b=>stockCard(b,false)).join('')+'<h2>Paid royalties</h2>'+Object.entries(m.royalties).map(([c,n])=>'<div class="panel">'+esc(c)+' <strong>'+amount(n)+'</strong></div>').join('')+(state.royalties.length?'':'<p class="muted">No payouts recorded.</p>')+'<p class="muted">Cash after postage excludes stock costs and royalties. Royalty currencies are never added together.</p>';
 $('add').onclick=()=>orderForm();$('move').onclick=()=>movementForm();
}
function stockCard(b,edit){const s=L.stock(state,b.id);return '<div class="panel"><div class="between"><h3>'+esc(b.title)+'</h3>'+(edit?btn('Edit','book-'+b.id,'secondary'):'')+'</div><div class="flex"><span class="tag '+(s.available<0?'warn':'')+'">Available '+s.available+'</span><span class="tag">On hand '+s.onHand+'</span><span class="tag">Reserved '+s.reserved+'</span><span class="tag">Incoming '+s.incoming+'</span></div>'+(s.available<0?'<p class="muted">Opening stock needs reconciliation.</p>':'')+'</div>';}
function orders(){
 main.innerHTML='<div class="between"><h1>Orders</h1>'+btn('＋ New','add')+'</div><input class="search" id="filter" placeholder="Search customer, book, source or notes"><div id="records"></div>';
 const draw=()=>{const q=val('filter').toLowerCase();const a=sorted(state.orders).filter(o=>[o.customer,o.source,o.notes,o.status,...o.lines.map(l=>book(l.book))].join(' ').toLowerCase().includes(q));$('records').innerHTML=a.map(o=>'<div class="panel"><div class="between"><h3>'+esc(o.customer||'Direct sale')+'</h3><span class="money">'+money(L.total(o))+'</span></div><small>'+esc(o.date+' · '+o.source)+'</small><p>'+o.lines.map(l=>esc(l.qty+' × '+book(l.book))).join('<br>')+'</p><div class="flex"><span class="tag">'+esc(o.physical?o.status:'External fulfilment')+'</span><span class="tag '+(L.balance(o)>0?'warn':'')+'">'+(L.balance(o)>0?'Due '+money(L.balance(o)):L.balance(o)<0?'Overpaid '+money(-L.balance(o)):'Paid')+'</span></div><p class="muted note">'+esc(o.notes)+'</p>'+btn('Edit order','order-'+o.id,'secondary')+'</div>').join('')||'<div class="empty">No matching orders.</div>';for(const o of a)$('order-'+o.id).onclick=()=>orderForm(o);};
 $('filter').oninput=draw;$('add').onclick=()=>orderForm();draw();
}
function orderForm(original){
 const o=original||{id:L.id(),date:today(),customer:'',source:'Facebook Marketplace',physical:true,status:'Reserved',shipping:0,postage:0,paid:0,notes:'',lines:[{book:state.books[0]?.id,qty:1,price:state.books[0]?.price||0}]};
 if(!state.books.length){alert('Add a book first');return;}
 main.innerHTML='<h1>'+(original?'Edit order':'New order')+'</h1><div class="panel">'+field('Date','date',o.date,'date')+field('Customer / order reference','customer',o.customer)+field('Sales source','source',o.source)+select('Fulfilment','physical',[['yes','From my stock'],['no','External / Amazon fulfilment']],o.physical?'yes':'no')+select('Dispatch status','status',L.statuses,o.status)+'<h2>Order items</h2><div id="lines"></div>'+btn('＋ Add another book','add-line','secondary')+'<div class="two">'+field('Postage charged','shipping',amount(o.shipping),'text','inputmode="decimal"')+field('Actual postage cost','postage',amount(o.postage),'text','inputmode="decimal"')+'</div>'+field('Payment received (total so far)','paid',amount(o.paid),'text','inputmode="decimal"')+notes(o.notes)+'<div class="actions">'+btn('Save order','save')+btn('Cancel','cancel','secondary')+(original?btn('Delete','delete','danger'):'')+'</div></div>';
 let counter=0;const addLine=l=>{const i=counter++, el=document.createElement('div');el.className='line';el.innerHTML=select('Book','b'+i,bookOptions(),l.book)+'<div class="two">'+field('Quantity','q'+i,l.qty,'number','min="1" step="1"')+field('Unit price (NZD)','p'+i,amount(l.price),'text','inputmode="decimal"')+'</div>'+btn('Remove item','r'+i,'secondary');el.dataset.i=i;$('lines').append(el);$('b'+i).onchange=()=>{$('p'+i).value=amount(state.books.find(b=>b.id===val('b'+i)).price);};$('r'+i).onclick=()=>{if($('lines').children.length>1)el.remove();};};
 o.lines.forEach(addLine);$('add-line').onclick=()=>addLine({book:state.books[0].id,qty:1,price:state.books[0].price});
 $('save').onclick=()=>attempt(()=>{const next={id:o.id,date:val('date'),customer:val('customer'),source:val('source'),physical:val('physical')==='yes',status:val('status'),shipping:number('shipping'),postage:number('postage'),paid:number('paid'),notes:val('notes'),lines:[...$('lines').children].map(e=>{const i=e.dataset.i;return {book:val('b'+i),qty:qty('q'+i),price:number('p'+i)}})};change(s=>{s.orders=s.orders.filter(x=>x.id!==o.id);s.orders.push(next);});tab='Orders';render();});
 $('cancel').onclick=render;if(original)$('delete').onclick=()=>{if(confirm('Delete this order and reverse its stock effect?'))attempt(()=>change(s=>s.orders=s.orders.filter(x=>x.id!==o.id)));};
}
function stock(){
 main.innerHTML='<div class="between"><h1>Stock</h1>'+btn('＋ Movement','move')+'</div><div class="actions">'+btn('＋ Book','add-book','secondary')+'</div>'+state.books.map(b=>stockCard(b,true)).join('')+'<h2>Stock history</h2>'+sorted(state.movements).map(m=>'<div class="panel"><div class="between"><h3>'+esc(m.kind+' · '+m.qty)+'</h3>'+btn('Edit','movement-'+m.id,'secondary')+'</div><p>'+esc(book(m.book))+'</p><small>'+esc(m.date)+' · '+money(m.cost)+'</small><p class="muted note">'+esc(m.notes)+'</p>'+(m.kind==='Restock ordered'?btn('Receive order','receive-'+m.id):'')+'</div>').join('');
 $('move').onclick=()=>movementForm();$('add-book').onclick=()=>bookForm();for(const b of state.books)$('book-'+b.id).onclick=()=>bookForm(b);for(const m of state.movements){$('movement-'+m.id).onclick=()=>movementForm(m);if(m.kind==='Restock ordered')$('receive-'+m.id).onclick=()=>movementForm(m,true);}
}
function bookForm(b){
 const v=b||{id:L.id(),title:'',price:0};main.innerHTML='<h1>Book details</h1><div class="panel">'+field('Title','title',v.title)+field('Default sale price (NZD)','price',amount(v.price),'text','inputmode="decimal"')+'<div class="actions">'+btn('Save','save')+btn('Cancel','cancel','secondary')+'</div></div>';
 $('cancel').onclick=render;$('save').onclick=()=>attempt(()=>change(s=>{s.books=s.books.filter(x=>x.id!==v.id);s.books.push({id:v.id,title:val('title'),price:number('price')});}));
}
function movementForm(original,receive=false){
 if(!state.books.length){alert('Add a book first');return;}
 const m=original||{id:L.id(),date:today(),book:state.books[0].id,kind:'Received',qty:1,cost:0,notes:''};
 main.innerHTML='<h1>'+(receive?'Receive restock':original?'Edit stock movement':'New stock movement')+'</h1><div class="panel">'+field('Date','date',receive?today():m.date,'date')+select('Book','book',bookOptions(),m.book)+select('Movement','kind',L.kinds,receive?'Received':m.kind)+field('Quantity','qty',m.qty,'number','min="1" step="1"')+field('Total purchase cost (NZD)','cost',amount(m.cost),'text','inputmode="decimal"')+notes(m.notes)+'<div class="actions">'+btn('Save','save')+btn('Cancel','cancel','secondary')+(original&&!receive?btn('Delete','delete','danger'):'')+'</div></div>';
 $('cancel').onclick=render;$('save').onclick=()=>attempt(()=>{const n={id:m.id,date:val('date'),book:val('book'),kind:val('kind'),qty:qty('qty'),cost:number('cost'),notes:val('notes')};if(receive&&n.kind!=='Received')throw Error('Select Received to complete restock');if(receive&&n.qty>m.qty)throw Error('Cannot receive more than the ordered quantity');if(receive&&n.book!==m.book)throw Error('Book must match the restock order');change(s=>{s.movements=s.movements.filter(x=>x.id!==m.id);if(receive){if(n.qty<m.qty){s.movements.push({...m,qty:m.qty-n.qty,cost:Math.max(0,m.cost-n.cost)});n.id=L.id();}n.notes='Ordered '+m.date+' · '+n.notes;}s.movements.push(n);});tab='Stock';render();});
 if(original&&!receive)$('delete').onclick=()=>{if(confirm('Delete this stock movement?'))attempt(()=>change(s=>s.movements=s.movements.filter(x=>x.id!==m.id)));};
}
function royalties(){
 main.innerHTML='<div class="between"><h1>Paid royalties</h1>'+btn('＋ Payout','add')+'</div><p class="muted">Record only money actually paid by a publishing platform. Original currencies stay separate; no inventory changes.</p>'+sorted(state.royalties).map(r=>'<div class="panel"><div class="between"><h3>'+esc(r.platform)+'</h3><strong>'+esc(r.currency+' '+amount(r.amount))+'</strong></div><small>'+esc(r.date)+'</small><p class="muted note">'+esc(r.notes)+'</p>'+btn('Edit','royalty-'+r.id,'secondary')+'</div>').join('');
 $('add').onclick=()=>royaltyForm();for(const r of state.royalties)$('royalty-'+r.id).onclick=()=>royaltyForm(r);
}
function royaltyForm(original){
 const r=original||{id:L.id(),date:today(),platform:'Amazon KDP',currency:'NZD',amount:0,notes:''};
 main.innerHTML='<h1>Royalty payout</h1><div class="panel">'+field('Date received','date',r.date,'date')+field('Platform','platform',r.platform)+select('Currency','currency',['NZD','AUD','USD','GBP','EUR','CAD','JPY','Other'],r.currency)+field('Paid amount','amount',amount(r.amount),'text','inputmode="decimal"')+notes(r.notes)+'<div class="actions">'+btn('Save','save')+btn('Cancel','cancel','secondary')+(original?btn('Delete','delete','danger'):'')+'</div></div>';
 $('cancel').onclick=render;$('save').onclick=()=>attempt(()=>change(s=>{s.royalties=s.royalties.filter(x=>x.id!==r.id);s.royalties.push({id:r.id,date:val('date'),platform:val('platform'),currency:val('currency'),amount:number('amount'),notes:val('notes')});}));if(original)$('delete').onclick=()=>{if(confirm('Delete this payout?'))attempt(()=>change(s=>s.royalties=s.royalties.filter(x=>x.id!==r.id)));};
}
function more(){
 main.innerHTML='<h1>Data & recovery</h1><div class="panel"><h3>Portable backup</h3><p>Export all books, orders, stock and royalty records. Save the file to Drive or another location outside this app. No customer data is uploaded automatically.</p><div class="actions">'+btn('Export JSON','export')+btn('Import JSON','import','secondary')+'</div><p class="muted">Import replaces the whole ledger after validation and confirmation. Export your current data before importing.</p></div><div class="panel"><h3>Previous recovery copy</h3><p>The app retains the last successfully read ledger before each save.</p>'+btn('Restore previous copy','previous','secondary')+'</div><div class="panel"><h3>About</h3><p>FW Sales Tracker · 0.2.0<br>Falcon Blue — Literary Edition. Offline, independent sales ledger. No network access.</p></div>';
 $('export').onclick=()=>{if(native){native.exportBackup();}else{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));a.download='FW-Sales-Tracker-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}};$('import').onclick=importBackup;$('previous').onclick=()=>native?native.previousBackup():alert('Previous-copy recovery is available in the Android app.');
}
function importBackup(){if(native){native.importBackup();return;}const el=document.createElement('input');el.type='file';el.accept='.json,application/json';el.onchange=async()=>{if(el.files[0])receiveBackup(await el.files[0].text());};el.click();}
window.receiveBackup=raw=>attempt(()=>{const next=L.validate(JSON.parse(raw));if(confirm('Replace the entire current ledger with '+next.books.length+' books, '+next.orders.length+' orders, '+next.movements.length+' stock movements and '+next.royalties.length+' payouts?')){persist(next);blocked=false;tab='Home';render();}});
load();render();
