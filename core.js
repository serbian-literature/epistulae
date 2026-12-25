/* Pure catalogue operations: script-insensitive search, shared filters and directed statistics. */
(function(root){
 const cy={'А':'A','Б':'B','В':'V','Г':'G','Д':'D','Ђ':'Đ','Е':'E','Ж':'Ž','З':'Z','И':'I','Ј':'J','К':'K','Л':'L','Љ':'Lj','М':'M','Н':'N','Њ':'Nj','О':'O','П':'P','Р':'R','С':'S','Т':'T','Ћ':'Ć','У':'U','Ф':'F','Х':'H','Ц':'C','Ч':'Č','Џ':'Dž','Ш':'Š'};for(const k of Object.keys(cy))cy[k.toLowerCase()]=cy[k].toLowerCase();
 const lat=s=>Array.from(String(s??''),x=>cy[x]||x).join('');
 const norm=s=>lat(s).toLowerCase().replace(/đ/g,'dj').normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const year=l=>{const n=Number(String(l.date||'').match(/^\d{4}/)?.[0]);return n>0?n:null};
 const dateSort=(a,b)=>String(a.date||'9999').localeCompare(String(b.date||'9999'))||a.id.localeCompare(b.id);
 const topics=['publishing','money','politics','family','literature','health','education','science','other'];
 const exact=l=>!/uncertain|inferred|approx|partial/i.test(l.date_certainty||'')&&/exact|explicit|certain|as-printed/i.test(l.date_certainty||'')&&/^\d{4}-\d{2}-\d{2}$/.test(l.date||'');
 const inferred=l=>/infer|uncertain|approx|partial|year-only|month-only/i.test(l.date_certainty||'')||(!exact(l)&&!!l.date);
 const placeInferred=l=>/infer|approx|uncertain/i.test(l.place_certainty||'');
 const searchable=l=>norm([l.title,l.sender_name_sr,l.sender_name_en,l.recipient_name_sr,l.recipient_name_en,l.place_sr,l.place_en,l.destination_sr,l.destination_en,l.date_label,l.date,l.text_sr,l.text_original,l.translation_sr,l.text_en,l.notes_sr,l.notes_en,...(l.mentions||[]).flatMap(m=>[m.name_sr,m.name_en,m.phrase])].filter(Boolean).join(' '));

 const senders=l=>l.senders||[{id:l.sender_id,name_sr:l.sender_name_sr,name_en:l.sender_name_en}];
 const sentBy=(l,id)=>l.senders?l.senders.some(p=>p.id===id):l.sender_id===id;
 const between=(l,a,b)=>l.recipient_id===b&&sentBy(l,a)||l.recipient_id===a&&sentBy(l,b);
 const edges=rows=>rows.flatMap(l=>l.senders?l.senders.map(p=>({...l,senders:undefined,sender_id:p.id,sender_name_sr:p.name_sr,sender_name_en:p.name_en,document:l})):l);
 function filter(rows,s){
   const q=norm(s.q||''),words=q.split(' ').filter(Boolean);
   return rows.filter(l=>{
    if(words.length&&!words.every(w=>searchable(l).includes(w)))return false;
    if(s.sender&&!sentBy(l,s.sender))return false;if(s.recipient&&l.recipient_id!==s.recipient)return false;
    if(s.person&&!sentBy(l,s.person)&&l.recipient_id!==s.person)return false;
    if(s.pair&&!between(l,...s.pair))return false;
    if(s.place&&l.place_id!==s.place)return false;if(s.topic?.length&&!s.topic.some(x=>(l.topics||[]).includes(x)))return false;
    if(s.mention&&!(l.mentions||[]).some(m=>m.id===s.mention))return false;
    let y=year(l);if(s.from!=null&&s.to!=null&&(s.from!==s.min||s.to!==s.max)&&(!y||y<s.from||y>s.to))return false;
    return true;
   })
 }
 function persons(rows){let m=new Map();for(const l of rows){for(const p of [...senders(l),{id:l.recipient_id,name_sr:l.recipient_name_sr,name_en:l.recipient_name_en,recipient:true}]){let id=p.id;if(!id)continue;if(!m.has(id))m.set(id,{id,name_sr:p.name_sr||id,name_en:p.name_en||p.name_sr||id,sent:0,received:0});m.get(id)[!p.recipient?'sent':'received']++}}return [...m.values()]}
 function places(rows){let m=new Map();for(const l of rows){let id=l.place_id;if(!id||l.lat==null||l.lon==null||!Number.isFinite(Number(l.lat))||!Number.isFinite(Number(l.lon)))continue;if(!m.has(id))m.set(id,{id,name_sr:l.place_sr||id,name_en:l.place_en||l.place_sr||id,lat:Number(l.lat),lon:Number(l.lon),rows:[],authors:new Set(),uncertain:true});const p=m.get(id);p.rows.push(l);for(const a of senders(l))if(a.id)p.authors.add(a.id);if(!placeInferred(l))p.uncertain=false}return [...m.values()].map(p=>({...p,count:p.rows.length,authors:p.authors.size,first:Math.min(...p.rows.map(year).filter(Boolean)),last:Math.max(...p.rows.map(year).filter(Boolean))}))}
 function links(rows){const m=new Map();for(const l of edges(rows)){let a=l.sender_id,b=l.recipient_id;if(!a||!b||a===b)continue;let [x,y]=[a,b].sort();const k=x+'|'+y;if(!m.has(k))m.set(k,{a:x,b:y,count:0,extant:0,lost:0});let p=m.get(k);p.count++;l.status==='lost'?p.lost++:p.extant++}return [...m.values()]}
 function matrix(rows){const m=new Map();for(const l of edges(rows)){if(!l.sender_id||!l.recipient_id)continue;const k=l.sender_id+'|'+l.recipient_id;m.set(k,(m.get(k)||0)+1)}return m}
 function mentions(rows){const m=new Map();for(const l of rows){for(const n of l.mentions||[]){if(!n.id)continue;if(!m.has(n.id))m.set(n.id,{...n,letters:new Set(),count:0,authors:new Set()});const x=m.get(n.id);x.count++;x.letters.add(l.id);for(const a of senders(l))if(a.id)x.authors.add(a.id)}}return [...m.values()].map(x=>({...x,letters:x.letters.size,authors:x.authors.size})).sort((a,b)=>b.count-a.count)}
 function tally(rows,key){let m=new Map();for(const l of rows){const k=key(l);if(k!=null&&k!=='')m.set(k,(m.get(k)||0)+1)}return [...m].sort((a,b)=>b[1]-a[1])}
 function range(rows){const ys=rows.map(year).filter(Boolean);return ys.length?[Math.min(...ys),Math.max(...ys)]:[1800,1900]}
 function excerpt(l,q=''){const s=l.text_sr||l.text_original||l.text_en||'';const ps=s.split(/\n\s*\n/).filter(Boolean);let p=ps.find(x=>norm(x).includes(norm(q)))||ps[0]||s;p=p.replace(/\s+/g,' ').trim();if(p.length<=245)return p;const first=norm(q).split(' ')[0],ix=first?norm(p).indexOf(first):-1;const n=ix>175?Math.max(0,Math.min(p.length-245,ix-75)):0;return (n?'…':'')+p.slice(n,n+245)+'…'}
 function byPerson(rows,id){return rows.filter(l=>sentBy(l,id)||l.recipient_id===id)}
 function itinerary(rows,id){return rows.filter(l=>sentBy(l,id)&&year(l)&&l.lat!=null&&l.lon!=null&&l.place_id).sort(dateSort)}
 const api={senders,sentBy,between,edges,lat,norm,year,dateSort,topics,exact,inferred,placeInferred,searchable,filter,persons,places,links,matrix,mentions,tally,range,excerpt,byPerson,itinerary};
 if(typeof module!=='undefined')module.exports=api;else root.EpistulaeCore=api;
})(typeof window!=='undefined'?window:this);
