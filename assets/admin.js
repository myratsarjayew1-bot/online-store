/* Admin panel. Uses ONLY Store (store.js). API mode = real login (server). Local mode = demo PIN (not real security). */
(function(){
var $=function(i){return document.getElementById(i)},tab="dash",P=[],C=[],O=[],A=[],R=[],CT=[],S={},E=null,EI=[],AD=[],ACT=null,ATH=null,pending=null;
var X_STATE=null,X_REPORT=null,X_PROGRESS=null,X_AUTO_ID=true,X_BUSY=false;
var TABS=[["dash","Baş sahypa"],["prod","Harytlar"],["cat","Kategoriýalar"],["ord","Sargytlar"],["cus","Müşderiler"],["chat","Habarlaşmalar"],["ads","Reklama"],["rev","Teswirler"],["set","Sazlamalar"]];
function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function toast(m){var d=$("tt");d.textContent=m;d.className="tt on";setTimeout(function(){d.className="tt"},1800)}
function shrink(f,max,cb){var r=new FileReader();r.onload=function(){var i=new Image();i.onload=function(){var k=Math.min(1,max/Math.max(i.width,i.height)),c=document.createElement("canvas");c.width=i.width*k;c.height=i.height*k;c.getContext("2d").drawImage(i,0,0,c.width,c.height);cb(c.toDataURL("image/jpeg",.75))};i.src=r.result};r.readAsDataURL(f)}
function money(v){return v+" "+(S.currency||"TMT")}
function stl(k){var x=STATUSES.filter(function(s){return s[0]==(k=="confirmed"?"preparing":k)})[0];return x?x[1]:k}
function load(){return Promise.all([Store.products(),Store.categories(),Store.adminOrders(),Store.ads(true),Store.reviews(true),Store.adminChats(),Store.settings()]).then(function(r){P=r[0];C=r[1];O=r[2];A=r[3];R=r[4];CT=r[5];S=r[6];if(!AD.length||tab!="ads")AD=JSON.parse(JSON.stringify(A));draw()})}
function nav(){var un=CT.reduce(function(n,c){return n+(c.unread||0)},0),nw=O.filter(function(o){return o.status=="new"}).length,pr=R.filter(function(x){return!x.ok}).length;
return '<h2>Online Store</h2>'+TABS.map(function(t){var b=t[0]=="chat"&&un?un:t[0]=="ord"&&nw?nw:t[0]=="rev"&&pr?pr:0;return '<button class="'+(tab==t[0]?'on':'')+'" data-t="'+t[0]+'">'+t[1]+(b?'<b>'+b+'</b>':'')+'</button>'}).join("")+'<a href="index.html" target="_blank">↗ Dükan</a>'}
function draw(){$("sb").innerHTML=nav();var v={dash:dash,prod:prod,cat:cats,ord:ords,cus:cus,chat:chats,ads:ads,rev:revs,set:sets}[tab]();$("v").innerHTML=v;if(tab=="chat")paintThread()}
function normKey(k){return String(k||"").toLowerCase().replace(/\s+/g," ").trim()}
function pickCol(row,keys){
  var map={};Object.keys(row||{}).forEach(function(k){map[normKey(k)]=row[k];});
  for(var i=0;i<keys.length;i++){var v=map[normKey(keys[i])];if(v!==undefined&&String(v).trim()!=="")return v;}
  return "";
}
function splitList(val){
  if(Array.isArray(val))return val.map(function(x){return String(x||"").trim()}).filter(Boolean);
  return String(val||"").split(/[,;\n|]+/).map(function(x){return x.trim()}).filter(Boolean);
}
function parseExcelRows(buf){
  if(typeof XLSX=="undefined")throw new Error("XLSX kitaphanasy ýüklenmedi");
  var wb=XLSX.read(buf,{type:"array"});
  var sheetName=wb.SheetNames[0];
  if(!sheetName)throw new Error("Excel sahypasy tapylmady");
  var ws=wb.Sheets[sheetName];
  var rows=XLSX.utils.sheet_to_json(ws,{defval:""});
  var existingIds={};
  P.forEach(function(p){existingIds[String(p.id).trim()]=true;});
  var fileIds={};
  var maxNum=P.reduce(function(m,p){var n=parseInt(p.id,10);return !isNaN(n)&&String(n)==String(p.id).trim()?Math.max(m,n):m;},1000);
  var items=[],dupDb=[],dupFile=[],invalidRows=[];
  rows.forEach(function(row,idx){
    var rowNum=idx+2;
    var rawId=String(pickCol(row,["ID","Id","id","Kod","Code"])).trim();
    var name=String(pickCol(row,["Ady","Name","Product","Haryt","Title"])).trim();
    var catRaw=String(pickCol(row,["Kategoriýa","Category","Kategoriýasy","Cat"])).trim();
    var yuanRaw=pickCol(row,["Yuan","Yuan price","Yuan bahasy","CNY"]);
    var priceRaw=pickCol(row,["Satylýan baha","Bahasy","Price","Manat bahasy","TMT"]);
    var oldRaw=pickCol(row,["Köne baha","Old price","Compare price"]);
    var stockRaw=pickCol(row,["Stock","Quantity","Stok sany","Kans"]);
    var colors=splitList(pickCol(row,["Reňk","Colors","Reňki","Color"]));
    var sizes=splitList(pickCol(row,["Ölçeg","Sizes","Ölçegi","Size"]));
    var imgs=splitList(pickCol(row,["Surat URL","Surat","Image","Image URL","Imgs"]));
    var desc=String(pickCol(row,["Düşündiriş","Description","Desc"])).trim();
    if(!rawId&&!name&&!priceRaw&&!imgs.length)return;
    var id=rawId;
    if(!id&&X_AUTO_ID){maxNum++;id=String(maxNum);}
    var errs=[];
    if(!id)errs.push("ID boş");
    if(!name)errs.push("Ady boş");
    var price=Number(String(priceRaw).replace(/[^\d.-]/g,""));
    if(!(price>0))errs.push("Satylýan baha nädogry");
    var yuan=Number(String(yuanRaw).replace(/[^\d.-]/g,""));
    if(isNaN(yuan))yuan=0;
    var oldPrice=oldRaw!==""?Number(String(oldRaw).replace(/[^\d.-]/g,"")):price;
    if(isNaN(oldPrice)||oldPrice<=0)oldPrice=price;
    var stock=stockRaw!==""?Math.max(0,parseInt(String(stockRaw).replace(/[^\d-]/g,""),10)||0):0;
    var catMatch=C.filter(function(c){return String(c.id).toLowerCase()==catRaw.toLowerCase()||String(c.n).toLowerCase()==catRaw.toLowerCase()})[0];
    var catId=catMatch?catMatch.id:(C[0]?C[0].id:"c1");
    if(id){
      if(fileIds[id]){if(dupFile.indexOf(id)<0)dupFile.push(id);}
      else fileIds[id]=true;
      if(existingIds[id]){if(dupDb.indexOf(id)<0)dupDb.push(id);}
    }
    var item={
      _row:rowNum,
      _invalid:errs.length>0,
      _errors:errs,
      id:id,
      n:name,
      c:catId,
      d:desc,
      yuanPrice:yuan,
      p:isNaN(price)?0:price,
      o:oldPrice,
      stock:stock,
      colors:colors,
      sizes:sizes,
      imgs:imgs,
      e:"🎁",
      bg:"#e8f0fe",
      s:0,
      ts:Date.now()+idx
    };
    items.push(item);
    if(errs.length)invalidRows.push({row:rowNum,id:id,reasons:errs.join(", ")});
  });
  return {sheetName:sheetName,items:items,dupDb:dupDb,dupFile:dupFile,invalidRows:invalidRows};
}
function excelBox(){
  var h="";
  if(X_STATE){
    var s=X_STATE;
    var allDups=[].concat(s.dupDb,s.dupFile.filter(function(x){return s.dupDb.indexOf(x)<0}));
    h+='<div class="bx"><h3>Excel import öňünden syn ('+esc(s.fileName)+' · '+esc(s.sheetName)+')</h3>'+
      '<p>Jemi setir: <b>'+s.items.length+'</b> · Ýalňyş setir: <b>'+s.invalidRows.length+'</b> · Gaýtalanýan ID: <b>'+allDups.length+'</b></p>'+
      (allDups.length?'<p style="color:#c0392b">Duýduryş: Gaýtalanýan ID-ler geçirilmez (pozulmaz): '+esc(allDups.slice(0,25).join(", "))+'</p>':'')+
      (s.invalidRows.length?'<p style="color:#c0392b">Ýalňyş hatarlar: '+esc(s.invalidRows.slice(0,15).map(function(x){return "#"+x.row+" ("+x.reasons+")"}).join("; "))+'</p>':'')+
      '<label><input type="checkbox" data-a="xautoid"'+(X_AUTO_ID?' checked':'')+'> Boş ID-leri awtomatik döret</label><br><br>'+
      '<table><tr><th>Setir</th><th>ID</th><th>Ady</th><th>Yuan</th><th>Baha</th><th>Stock</th><th>Ýagdaý</th></tr>'+
      s.items.slice(0,10).map(function(x){
        var isDup=s.dupDb.indexOf(x.id)>=0||s.dupFile.indexOf(x.id)>=0;
        return '<tr><td>'+x._row+'</td><td>'+esc(x.id)+'</td><td>'+esc(x.n)+'</td><td>'+esc(x.yuanPrice)+'</td><td>'+esc(x.p)+'</td><td>'+esc(x.stock)+'</td><td>'+(x._invalid?'Ýalňyş':isDup?'Gaýtalanýar':'Taýýar')+'</td></tr>';
      }).join("")+'</table><br>'+
      '<button class="btn" data-a="xconfirm"'+(X_BUSY?' disabled':'')+'>Tassykla we Firebase-e import et</button> '+
      '<button class="btn o" data-a="xcancel"'+(X_BUSY?' disabled':'')+'>Ýatyr</button></div>';
  }
  if(X_PROGRESS){
    h+='<div class="bx"><b>Excel import gidýär:</b> '+X_PROGRESS.done+' / '+X_PROGRESS.total+' (topar '+X_PROGRESS.batch+' / '+X_PROGRESS.batches+')</div>';
  }
  if(X_REPORT){
    var r=X_REPORT;
    h+='<div class="bx"><h3>Excel import netijesi</h3>'+
      '<p>Üstünlikli goşuldy: <b>'+r.added+'</b> · Geçirilmedi (gaýtalanan/ýalňyş): <b>'+(r.skipped+r.errors.length)+'</b> (gaýtalanan: '+r.skipped+', ýalňyş: '+r.errors.length+')</p>'+
      (r.duplicateIds&&r.duplicateIds.length?'<p class="mu">Gaýtalanan ID-ler: '+esc(r.duplicateIds.slice(0,30).join(", "))+'</p>':'')+
      (r.errors&&r.errors.length?'<p class="mu">Ýalňyş hatarlar: '+esc(r.errors.slice(0,25).map(function(e){return (e.row?"#"+e.row:"ID:"+e.id)+" ("+e.reason+")"}).join("; "))+'</p>':'')+
      '</div>';
  }
  return h;
}
function dash(){var rev=O.filter(function(o){return o.status!="cancelled"}).reduce(function(s,o){return s+(o.total||0)},0),ph={};O.forEach(function(o){ph[o.phone]=1});
var seed=Store.mode!="local"&&!P.length?'<div class="bx"><b>Taýýar maglumat ýok.</b><br><button class="btn" data-a="seed">Mysal maglumatlary ýükle (harytlar, kategoriýalar, reklama)</button></div>':'';
return '<h1>Baş sahypa</h1>'+seed+'<div class="cds"><div class="st"><b>'+O.length+'</b><small>Umumy sargyt</small></div><div class="st"><b>'+O.filter(function(o){return o.status=="new"}).length+'</b><small>Täze sargyt</small></div><div class="st"><b>'+money(rev)+'</b><small>Girdeji (ýatyrylmadyk)</small></div><div class="st"><b>'+Object.keys(ph).length+'</b><small>Müşderi</small></div><div class="st"><b>'+P.length+'</b><small>Haryt</small></div><div class="st"><b>'+P.filter(function(p){return!(p.stock>0)}).length+'</b><small>Elde ýok haryt</small></div><div class="st"><b>'+CT.reduce(function(n,c){return n+(c.unread||0)},0)+'</b><small>Täze habar</small></div></div>'+
'<div class="bx"><h3>Soňky sargytlar</h3>'+(O.length?'<table>'+O.slice(-5).reverse().map(function(o){return '<tr><td>#'+esc(o.id)+'</td><td>'+esc(o.name)+'</td><td>'+money(o.total||0)+'</td><td><span class="chip">'+stl(o.status)+'</span></td></tr>'}).join("")+'</table>':'<p class="mu">Heniz sargyt ýok.</p>')+'</div>'+
'<div class="bx"><h3>Maglumat göçürmek (backup)</h3><button class="btn o" data-a="bk">Backup (JSON) ýükle</button><label class="btn o">JSON faýldan import<input type="file" id="imp" accept="application/json" hidden></label><label class="btn o">Excel import (.xlsx / .xls)<input type="file" id="ximp" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" hidden></label>'+(Store.mode!="local"?'<button class="btn" data-a="imploc">Şu brauzerdäki köne (demo) maglumatlary göçür</button>':'')+'</div>'+excelBox()+'<div class="bx mu">Reanim: '+(Store.mode=="fb"?'Firebase (umumy maglumat bazasy). Online töleg: '+(Store.payments?'birikdirilen':'birikdirilmedik')+'.':Store.mode=="api"?'Serwer (maglumatlar bazasy). SMS: '+(Store.info.sms?'birikdirilen':'birikdirilmedik')+'. Online töleg: birikdirilmedik.':'DEMO (diňe şu brauzer). Hakyky ulanmak üçin serwer birikdirilmeli.')+'</div>'}
function fl(l,id,v,t,w){return '<label'+(w?' class="w2"':'')+'>'+l+'<input id="'+id+'" type="'+(t||"text")+'" value="'+esc(v)+'"></label>'}
function prod(){var e=E||{};return '<h1>Harytlar</h1><div class="bx"><h3>'+(e.id?'Harydy üýtget #'+e.id:'Täze haryt')+'</h3><div class="f">'+fl("Ady","pn",e.n)+'<label>Kategoriýa<select id="pc">'+C.map(function(c){return '<option value="'+esc(c.id)+'"'+(c.id==e.c?' selected':'')+'>'+esc(c.n)+'</option>'}).join("")+'</select></label>'+fl("Bahasy","pp",e.p,"number")+fl("Köne baha (arzanladyş üçin)","po",e.o,"number")+fl("Stock sany (0 = elde ýok)","ps",e.stock,"number")+fl("Emoji (surat ýok bolsa)","pe",e.e)+fl("Reňkler (otur bilen)","pcl",Array.isArray(e.colors)?e.colors.join(", "):e.colors)+fl("Ölçegler (otur bilen)","psz",Array.isArray(e.sizes)?e.sizes.join(", "):e.sizes)+'<label class="w2">Düşündiriş<textarea id="pd" rows="4">'+esc(e.d)+'</textarea></label><label class="w2">Suratlar (6 çenli)<input type="file" id="pf" accept="image/*" multiple></label></div><div class="thr">'+EI.map(function(u,i){return '<div><img src="'+esc(u)+'" alt=""><button data-a="rmimg" data-i="'+i+'">✕</button></div>'}).join("")+'</div><button class="btn" data-a="psave">Ýatda sakla</button>'+(e.id?'<button class="btn o" data-a="pcancel">Ýatyr</button>':'')+'</div><div class="bx">'+(P.length?P.slice().reverse().map(function(p){var c=C.filter(function(x){return x.id==p.c})[0];return '<div class="row">'+((p.imgs||[])[0]?'<img class="th" src="'+esc(p.imgs[0])+'" alt="">':'<div class="e">'+esc(p.e||"🎁")+'</div>')+'<div class="t"><b>'+esc(p.n)+'</b><br><small class="mu">'+esc(c?c.n:"—")+' · '+money(p.p)+(p.o>p.p?' (köne '+p.o+')':'')+' · stock '+(p.stock||0)+'</small></div><span class="chip'+(p.stock>0?'':' r')+'">'+(p.stock>0?'Elde bar':'Elde ýok')+'</span><button class="mini" data-a="pedit" data-i="'+p.id+'">Üýtget</button><button class="mini r" data-a="pdel" data-i="'+p.id+'">Poz</button></div>'}).join(""):'<p class="mu">Haryt ýok.</p>')+'</div>'}
function cats(){return '<h1>Kategoriýalar</h1><div class="bx">'+C.map(function(c,i){return '<div class="row"><input style="width:70px" data-ce="'+i+'" value="'+esc(c.e)+'" aria-label="emoji"><input class="t" data-cn="'+i+'" value="'+esc(c.n)+'"><button class="mini r" data-a="cdel" data-i="'+i+'">Poz</button></div>'}).join("")+'<button class="btn o" data-a="cadd">+ Täze kategoriýa</button><button class="btn" data-a="csave">Ýatda sakla</button></div>'}
function ords(){return '<h1>Sargytlar</h1>'+(O.length?O.slice().reverse().map(function(o){var st=o.status=="confirmed"?"preparing":o.status;return '<div class="bx"><b>#'+esc(o.id)+'</b> · '+esc((o.date||"").slice(0,16).replace("T"," "))+(o.preorder?' <span class="chip r">Sargyt bilen getirilýär</span>':'')+(o.pay=="online"?' <span class="chip">Online töleg</span>':'')+mm(o)+'<br>'+esc(o.name)+' · <a href="tel:'+esc(o.phone)+'">'+esc(o.phone)+'</a><br><small class="mu">'+esc(o.address)+(o.note?' · Bellik: '+esc(o.note):'')+'</small>'+(o.items||[]).map(function(i){return '<div class="row"><div class="t">'+esc(i.n)+' × '+i.q+'</div><b>'+(i.p?money(i.p*i.q):"—")+'</b></div>'}).join("")+'<div class="row"><div class="t">Eltip bermek ('+(o.days||"?")+' gün)</div><b>'+money(o.delivery||0)+'</b></div><div class="row"><div class="t"><b>Jemi</b></div><b>'+money(o.total||0)+'</b></div>'+(o.preorder?'<div class="f"><label>Jemi baha (ylalaşylan)<input type="number" id="ot'+esc(o.id)+'" value="'+(o.total||0)+'"></label></div><button class="btn o" data-a="otot" data-i="'+esc(o.id)+'">Bahany ýatda sakla</button>':'')+'<div class="f"><label>Ýagdaýy<select data-os="'+esc(o.id)+'">'+STATUSES.map(function(s){return '<option value="'+s[0]+'"'+(s[0]==st?' selected':'')+'>'+s[1]+'</option>'}).join("")+'</select></label><label>Töleg ýagdaýy<select data-op="'+esc(o.id)+'">'+[["pending","Töleg garaşylýar"],["paid","Töleg üstünlikli"],["failed","Töleg şowsuz"],["cancelled","Töleg ýatyryldy"]].map(function(s){return '<option value="'+s[0]+'"'+(s[0]==(o.payStatus||"pending")?' selected':'')+'>'+s[1]+'</option>'}).join("")+'</select></label></div><button class="btn r" data-a="odel" data-i="'+esc(o.id)+'">Poz</button></div>'}).join(""):'<p class="mu">Heniz sargyt ýok.</p>'}
function cus(){var m={};O.forEach(function(o){var c=m[o.phone]||(m[o.phone]={n:o.name,ph:o.phone,k:0,s:0,d:""});c.k++;if(o.status!="cancelled")c.s+=o.total||0;c.d=o.date>c.d?o.date:c.d});CT.forEach(function(t){if(t.phone&&!m[t.phone])m[t.phone]={n:t.name,ph:t.phone,k:0,s:0,d:""}});var l=Object.keys(m).map(function(k){return m[k]});
return '<h1>Müşderiler</h1><div class="bx">'+(l.length?'<table><tr><th>Ady</th><th>Telefon</th><th>Sargyt</th><th>Jemi</th></tr>'+l.map(function(c){return '<tr><td>'+esc(c.n)+'</td><td>'+esc(c.ph)+'</td><td>'+c.k+'</td><td>'+money(c.s)+'</td></tr>'}).join("")+'</table>':'<p class="mu">Heniz müşderi ýok.</p>')+'<p class="mu">Müşderiler sargyt ýa-da habar iberende şu ýere düşýär.</p></div>'}
function chats(){return '<h1>Habarlaşmalar</h1><div class="chat"><div class="bx cl">'+(CT.length?CT.map(function(c){return '<div class="row" data-a="cth" data-i="'+esc(c.cid)+'"><div class="t"><b>'+esc(c.name||"Myhman")+'</b>'+(c.req?' <span class="chip r">sargyt</span>':'')+'<br><small class="mu">'+esc(c.phone||"")+' · '+esc((c.last||"").slice(0,30))+'</small></div>'+(c.unread?'<b class="chip r">'+c.unread+'</b>':'')+'</div>'}).join(""):'<p class="mu">Heniz habar ýok.</p>')+'</div><div class="bx"><div class="cm" id="cmx">'+(ACT?"":'<p class="mu">Gepleşik saýlaň</p>')+'</div>'+(ACT?'<div class="f"><label class="w2">Jogap<textarea id="rep" rows="2"></textarea></label></div><button class="btn" data-a="repsend">Iber</button>':'')+'</div></div>'}
function paintThread(){var m=$("cmx");if(!m||!ATH)return;m.innerHTML=(ATH.msgs||[]).map(function(x){var p=x.pid&&P.filter(function(q){return q.id==x.pid})[0];return '<div class="mg '+(x.from=="a"?"a":"c")+'">'+(x.kind=="request"?'<small>HARYT SARGYDY</small>':'')+(p?'<small>Haryt: '+esc(p.n)+'</small>':'')+(x.img?'<img src="'+esc(x.img)+'" alt="">':'')+(x.text?'<p>'+esc(x.text)+'</p>':'')+'<small>'+new Date(x.ts).toLocaleString()+'</small></div>'}).join("");m.scrollTop=m.scrollHeight}
function openThread(cid){ACT=cid;Store.adminChat(cid).then(function(t){ATH=t;Store.adminChats().then(function(c){CT=c;draw()})})}
function ads(){return '<h1>Reklama</h1><div class="bx mu">Reklamanyň görnüşi (dizaýny) üýtgemeýär; diňe aşakdaky maglumatlar täzelenýär. "Baş banner" slaýder bolup görünýär, "Aşaky banner" bolsa esasy sahypanyň aşagynda.</div>'+AD.map(function(a,i){return '<div class="bx"><div class="f"><label>Ýeri<select data-ak="place" data-ai="'+i+'"><option value="hero"'+(a.place=="hero"?' selected':'')+'>Baş banner (slaýder)</option><option value="promo"'+(a.place=="promo"?' selected':'')+'>Aşaky banner</option></select></label><label>Başlyk<input data-ak="title" data-ai="'+i+'" value="'+esc(a.title)+'"></label><label class="w2">Düşündiriş<input data-ak="text" data-ai="'+i+'" value="'+esc(a.text)+'"></label><label>Düwme ýazgysy<input data-ak="btn" data-ai="'+i+'" value="'+esc(a.btn)+'"></label><label>Düwme salgysy (# ýa-da https://)<input data-ak="url" data-ai="'+i+'" value="'+esc(a.url)+'"></label><label>Başlanýan sene<input type="date" data-ak="from" data-ai="'+i+'" value="'+esc(a.from)+'"></label><label>Gutarýan sene<input type="date" data-ak="to" data-ai="'+i+'" value="'+esc(a.to)+'"></label><label>Surat<input type="file" accept="image/*" data-af="'+i+'"></label><label>Işjeň<input type="checkbox" data-ak="on" data-ai="'+i+'"'+(a.on?' checked':'')+'></label></div>'+(a.img?'<div class="thr"><div><img src="'+esc(a.img)+'" alt=""><button data-a="aimg" data-i="'+i+'">✕</button></div></div>':'')+'<button class="mini" data-a="aup" data-i="'+i+'">↑</button><button class="mini" data-a="adn" data-i="'+i+'">↓</button><button class="mini r" data-a="adel" data-i="'+i+'">Poz</button></div>'}).join("")+'<button class="btn o" data-a="aadd">+ Täze reklama</button><button class="btn" data-a="asave">Hemmesini ýatda sakla</button>'}
function revs(){return '<h1>Teswirler</h1><div class="bx">'+(R.length?R.slice().reverse().map(function(x){var p=P.filter(function(q){return q.id==x.pid})[0];return '<div class="row"><div class="t"><b>'+esc(x.name)+'</b> · '+x.rating+'★ · <small class="mu">'+esc(p?p.n:"")+'</small><br>'+esc(x.text)+'</div><span class="chip'+(x.ok?'':' r')+'">'+(x.ok?'Görkezilýär':'Garaşylýar')+'</span><button class="mini" data-a="rok" data-i="'+esc(x.id)+'" data-v="'+(x.ok?0:1)+'">'+(x.ok?'Gizle':'Tassykla')+'</button><button class="mini r" data-a="rdel" data-i="'+esc(x.id)+'">Poz</button></div>'}).join(""):'<p class="mu">Teswir ýok.</p>')+'</div>'}
function sets(){var so=S.social||{},tg=so.telegram||{},tk=so.tiktok||{};return '<h1>Sazlamalar</h1><div class="bx"><h3>Dükan</h3><div class="f">'+fl("Dükanyň ady","s_shopName",S.shopName)+fl("Şygar (logotip aşagyndaky ýazgy)","s_tagline",S.tagline)+fl("Walýuta","s_currency",S.currency)+fl("WhatsApp/telefon","s_contactPhone",S.contactPhone)+fl("E-poçta","s_email",S.email)+'<label class="w2">Biz barada<textarea id="s_about" rows="3">'+esc(S.about)+'</textarea></label></div></div>'+
'<div class="bx"><h3>Sosial media</h3><div class="f">'+fl("Telegram salgysy (https://t.me/...)","s_tg",tg.url)+'<label>Telegram düwmesi görünsin<input ty
