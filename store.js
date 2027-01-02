/* Data layer. Modes (chosen automatically):
   "fb"    = Firebase (Firestore + Auth)  -> when assets/firebase-config.js has a config
   "api"   = Netlify function backend (/api/*) -> only if you deploy netlify/functions/api.js
   "local" = this browser only (demo)
   Pages call ONLY these methods (all return Promises). */
var Store=(function(){
var mode="local",info={sms:false,pay:false},mem={};
/* ---- key/value storage that survives WebView quirks: localStorage -> cookie -> memory ---- */
function ckGet(k){var m=document.cookie.match(new RegExp("(?:^|; )"+k.replace(/\./g,"\\.")+"=([^;]*)"));return m?decodeURIComponent(m[1]):null}
function rd(k,d){if(k in mem)return mem[k];var v=null;try{v=localStorage.getItem(k)}catch(e){}if(v==null)try{v=ckGet(k)}catch(e){}if(v==null)return d;try{return JSON.parse(v)}catch(e){return d}}
function wr(k,v){mem[k]=v;var s=JSON.stringify(v);try{localStorage.setItem(k,s);return true}catch(e){}if(s.length<3500)try{document.cookie=k+"="+encodeURIComponent(s)+";max-age=31536000;path=/;SameSite=Lax";return ckGet(k)!=null}catch(e){}return false}
function ok(v){return Promise.resolve(v)}function no(m){return Promise.reject(new Error(m))}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function rid(){var a="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",s="O",b=new Uint8Array(20);try{crypto.getRandomValues(b)}catch(e){for(var i=0;i<20;i++)b[i]=Math.random()*256}for(var j=0;j<20;j++)s+=a[b[j]%36];return s}
function col(n,seed){var a=rd("shop."+n,null);if(!a){a=seed;wr("shop."+n,a)}return a}
function save(n,a,ret){return wr("shop."+n,a)?ok(ret):no("Saklap bolmady (suratlar uly bolmagy mümkin)")}
function upsert(n,seed,x){var a=col(n,seed),i=-1;if(x.id)i=a.findIndex(function(y){return y.id==x.id});if(i<0){if(!x.id)x.id=typeof seed[0]!="undefined"&&typeof seed[0].id=="number"?a.reduce(function(m,y){return Math.max(m,y.id)},0)+1:uid();a.push(x)}else a[i]=x;return save(n,a,x)}
function active(a){var n=new Date().toISOString().slice(0,10);return a.on&&(!a.from||a.from<=n)&&(!a.to||a.to>=n)}
function chats(){return rd("shop.chats",{})}
function buildOrder(o,P,s){var ph=String(o.phone).replace(/\D/g,"");if(ph.indexOf("993")==0&&ph.length==11)ph=ph.slice(3);var it=[],g=0,days=s.inDays;
(o.items||[]).forEach(function(x){var pr=P.filter(function(y){return y.id==x.id})[0],q=Math.max(1,Math.min(99,parseInt(x.q)||1));if(o.preorder){it.push({id:pr?pr.id:0,n:pr?pr.n:String(x.n||"").slice(0,120),q:q,p:pr?pr.p:0});g+=pr?pr.p*q:0;days=s.outDays}else if(pr&&pr.stock>0){it.push({id:pr.id,n:pr.n,q:q,p:pr.p});g+=pr.p*q}});
if(!it.length)throw new Error("empty order");var z=(s.zones||[]).filter(function(y){return y[0]==o.zone})[0]||(s.zones||[])[1]||["s","","","",0];
return{cid:o.cid,name:String(o.name).slice(0,80),phone:ph,address:String(o.address).slice(0,300),note:String(o.note||"").slice(0,500),zone:z[0],items:it,goods:g,delivery:z[4],total:g+z[4],days:days,status:"new",payStatus:"pending",pay:o.pay=="online"?"online":"cash",preorder:!!o.preorder,date:new Date().toISOString()}}
/* ---------- local (demo) ---------- */
var L={
settings:function(){return ok(Object.assign({},DEFAULT_SETTINGS,rd("shop.settings",{})))},
saveSettings:function(s){return save("settings",s,s)},
products:function(){return ok(col("products",SAMPLE_PRODUCTS))},
saveProduct:function(p){var last=ok();(Array.isArray(p)?p:[p]).forEach(function(x){if(!x.ts)x.ts=Date.now();last=upsert("products",SAMPLE_PRODUCTS,x)});return last},
deleteProduct:function(id){return save("products",col("products",SAMPLE_PRODUCTS).filter(function(x){return x.id!=id}))},
categories:function(){return ok(col("categories",SAMPLE_CATEGORIES))},
saveCategories:function(a){return save("categories",a)},
ads:function(all){var a=col("ads",SAMPLE_ADS);return ok(all?a:a.filter(active))},
saveAds:function(a){return save("ads",a)},
reviews:function(all){var a=rd("shop.reviews",[]);return ok(all?a:a.filter(function(x){return x.ok}))},
addReview:function(r){var a=rd("shop.reviews",[]);r.id=uid();r.ts=Date.now();r.ok=false;a.push(r);return save("reviews",a,r)},
updateReview:function(id,p){var a=rd("shop.reviews",[]);a.forEach(function(x){if(x.id==id)Object.assign(x,p)});return save("reviews",a)},
deleteReview:function(id){return save("reviews",rd("shop.reviews",[]).filter(function(x){return x.id!=id}))},
orders:function(cid){return ok(rd("shop.orders",[]).filter(function(o){return o.cid==cid}))},
adminOrders:function(){return ok(rd("shop.orders",[]))},
addOrder:function(o){var s=Object.assign({},DEFAULT_SETTINGS,rd("shop.settings",{})),n;try{n=buildOrder(o,col("products",SAMPLE_PRODUCTS),s)}catch(e){return no(e.message)}
 if((s.blocked||[]).indexOf(n.phone)>-1)return no("blocked");n.id="O"+Date.now().toString(36).toUpperCase();var a=rd("shop.orders",[]);a.push(n);return save("orders",a,n)},
updateOrder:function(id,p){var a=rd("shop.orders",[]);a.forEach(function(x){if(x.id==id)Object.assign(x,p)});return save("orders",a)},
deleteOrder:function(id){return save("orders",rd("shop.orders",[]).filter(function(x){return x.id!=id}))},
chatGet:function(cid,read){var c=chats(),t=c[cid]||{msgs:[],unreadC:0},u=t.unreadC||0;if(read&&c[cid]){c[cid].unreadC=0;wr("shop.chats",c)}return ok({msgs:t.msgs,unread:u})},
chatSend:function(cid,m){var c=chats(),t=c[cid]||(c[cid]={cid:cid,msgs:[],unreadA:0,unreadC:0});t.name=m.name||t.name;t.phone=m.phone||t.phone;t.msgs.push({id:uid(),from:"c",text:m.text||"",img:m.img||"",pid:m.pid||"",kind:m.kind||"",ts:Date.now()});t.unreadA=(t.unreadA||0)+1;t.upd=Date.now();return save("chats",c)},
adminChats:function(){var c=chats();return ok(Object.keys(c).map(function(k){var t=c[k];return{cid:k,name:t.name,phone:t.phone,unread:t.unreadA||0,upd:t.upd||0,last:(t.msgs[t.msgs.length-1]||{}).text||"",req:t.msgs.some(function(m){return m.kind=="request"})}}).sort(function(a,b){return b.upd-a.upd}))},
adminChat:function(cid){var c=chats(),t=c[cid]||{msgs:[]};if(c[cid]){c[cid].unreadA=0;wr("shop.chats",c)}return ok(t)},
adminReply:function(cid,text){var c=chats(),t=c[cid];if(!t)return no("no chat");t.msgs.push({id:uid(),from:"a",text:text,ts:Date.now()});t.unreadC=(t.unreadC||0)+1;t.upd=Date.now();return save("chats",c)}};
/* ---------- Netlify function backend (optional) ---------- */
function tok(){try{return sessionStorage.getItem("tk")||""}catch(e){return""}}
function api(m,p,b){return fetch("/api/"+p,{method:m,cache:"no-store",headers:{"Content-Type":"application/json",Authorization:"Bearer "+tok()},body:b?JSON.stringify(b):undefined}).then(function(r){return r.json().catch(function(){return{}}).then(function(j){if(!r.ok)throw Object.assign(new Error(j.error||"error"),{status:r.status});return j})})}
var A={
settings:function(){return api("GET","settings").then(function(r){return Object.assign({},DEFAULT_SETTINGS,r)})},saveSettings:function(s){return api("PUT","settings",s)},
products:function(){return api("GET","products")},saveProduct:function(p){return api("POST","products",p)},deleteProduct:function(id){return api("DELETE","products/"+id)},
categories:function(){return api("GET","categories").then(function(r){return r.length?r:SAMPLE_CATEGORIES})},saveCategories:function(a){return api("PUT","categories",a)},
ads:function(all){return api("GET","ads"+(all?"?all=1":"")).then(function(r){return r.length||all?r:SAMPLE_ADS})},saveAds:function(a){return api("PUT","ads",a)},
reviews:function(all){return api("GET","reviews"+(all?"?all=1":""))},addReview:function(r){return api("POST","reviews",r)},updateReview:function(id,p){return api("PATCH","reviews/"+id,p)},deleteReview:function(id){return api("DELETE","reviews/"+id)},
orders:function(cid){return api("GET","orders/mine?cid="+cid)},adminOrders:function(){return api("GET","orders")},addOrder:function(o){return api("POST","orders",o)},updateOrder:function(id,p){return api("PATCH","orders/"+id,p)},deleteOrder:function(id){return api("DELETE","orders/"+id)},
chatGet:function(cid,read){return api("GET","chat?cid="+cid+(read?"&read=1":""))},chatSend:function(cid,m){return api("POST","chat",Object.assign({cid:cid},m))},adminChats:function(){return api("GET","chats")},adminChat:function(cid){return api("GET","chats/"+cid)},adminReply:function(cid,text){return api("POST","chats/"+cid,{text:text})}};
/* ---------- Firebase (Firestore) ---------- */
var db=null,au=null,authP=null,PRIV=["blocked","adminPhone","smsCustomer","pin"];
function loadScript(u){return new Promise(function(r,j){var s=document.createElement("script");s.src=u;s.onload=r;s.onerror=j;document.head.appendChild(s)})}
function cfg(){var c=window.FIREBASE_CONFIG;if(c&&c.projectId)return Promise.resolve(c);return fetch("/__/firebase/init.json",{cache:"no-store"}).then(function(r){return r.ok?r.json():Promise.reject(new Error("no config"))}).then(function(j){if(!j||!j.projectId)throw new Error("no config");return j})}
function sdk(f){var v="10.12.2";return loadScript("/__/firebase/"+v+"/"+f).catch(function(){return loadScript("https://www.gstatic.com/firebasejs/"+v+"/"+f)})}
function initFb(){var c;return cfg().then(function(x){c=x;return sdk("firebase-app-compat.js")}).then(function(){return Promise.all([sdk("firebase-firestore-compat.js"),sdk("firebase-auth-compat.js")])}).then(function(){if(typeof firebase=="undefined")throw new Error("sdk");firebase.initializeApp(c);db=firebase.firestore();db.settings({experimentalAutoDetectLongPolling:true,ignoreUndefinedProperties:true});au=firebase.auth();authP=new Promise(function(r){var u=au.onAuthStateChanged(function(x){u();r(x)})});mode="fb"})}
function list(q){return q.get().then(function(s){return s.docs.map(function(d){return d.data()})})}
function fv(){return firebase.firestore.FieldValue}
function chk(o){if(JSON.stringify(o).length>900000)throw new Error("Surat köp: bir harytda 1 MB-dan geçmeli däl. Suratlary azaldyň.")}
function myOrders(){return rd("shop.orderIds",[])}
var F={
settings:function(){return db.doc("settings/public").get().then(function(d){var pub=d.exists?d.data():{},base=Object.assign({},DEFAULT_SETTINGS,pub);
 if(!au.currentUser){base.blocked=[];base.pin="";base.adminPhone="";base.smsCustomer=false;return base}return db.doc("settings/private").get().then(function(p){return Object.assign(base,p.exists?p.data():{})})})},
saveSettings:function(s){var a={},b={};Object.keys(s).forEach(function(k){(PRIV.indexOf(k)>-1?b:a)[k]=s[k]});return Promise.all([db.doc("settings/public").set(a),db.doc("settings/private").set(b)])},
products:function(){return list(db.collection("products"))},
saveProduct:function(p){return list(db.collection("products")).then(function(cur){var n=cur.reduce(function(m,x){return Math.max(m,x.id)},0),b=db.batch();(Array.isArray(p)?p:[p]).forEach(function(x){if(!x.ts)x.ts=Date.now();if(!x.id)x.id=++n;chk(x);b.set(db.collection("products").doc(String(x.id)),x)});return b.commit()})},
importProductsBatch:function(items,opts,onProgress){
  opts=opts||{};
  var arr=Array.isArray(items)?items:[];
  var res={total:arr.length,added:0,skipped:0,duplicateIds:[],errors:[],batchesCommitted:0};
  if(!arr.length)return Promise.resolve(res);
  return db.collection("products").get().then(function(snap){
    var existing={};
    snap.docs.forEach(function(d){existing[String(d.id)]=true;});
    var seenInFile={};
    var toWrite=[];
    arr.forEach(function(raw){
      var rowNum=raw&&raw._row?raw._row:0;
      if(!raw||raw._invalid){
        res.errors.push({row:rowNum,id:raw&&raw.id||"",reason:(raw&&raw._errors&&raw._errors.join(", "))||"Nädogry setir"});
        return;
      }
      var id=String(raw.id||"").trim();
      if(!id){
        res.errors.push({row:rowNum,id:"",reason:"ID boş"});
        return;
      }
      if(seenInFile[id]){
        res.skipped++;
        if(res.duplicateIds.indexOf(id)<0)res.duplicateIds.push(id);
        return;
      }
      seenInFile[id]=true;
      if(existing[id]&&!opts.overwrite){
        res.skipped++;
        if(res.duplicateIds.indexOf(id)<0)res.duplicateIds.push(id);
        return;
      }
      var doc=Object.assign({},raw);
      delete doc._row;delete doc._invalid;delete doc._errors;
      doc.id=id;
      if(!doc.ts)doc.ts=Date.now();
      try{chk(doc);toWrite.push(doc);}
      catch(e){res.errors.push({row:rowNum,id:id,reason:e&&e.message||"Ölçeg çägi"});}
    });
    var CHUNK=350,totalChunks=Math.ceil(toWrite.length/CHUNK),idx=0;
    function nextChunk(){
      if(idx>=totalChunks)return Promise.resolve(res);
      var slice=toWrite.slice(idx,idx+CHUNK);
      var b=db.batch();
      var batchDocs=[];
      slice.forEach(function(doc){
        b.set(db.collection("products").doc(String(doc.id)),doc);
        batchDocs.push(doc);
      });
      return b.commit().then(function(){
        res.added+=batchDocs.length;
        res.batchesCommitted++;
        idx+=CHUNK;
        if(typeof onProgress=="function")onProgress({done:Math.min(idx,toWrite.length),total:toWrite.length,batch:res.batchesCommitted,batches:totalChunks});
        return nextChunk();
      }).catch(function(err){
        batchDocs.forEach(function(doc){
          res.errors.push({row:0,id:doc.id,reason:"Batch ýalňyşlygy: "+(err&&err.message||"")});
        });
        idx+=CHUNK;
        if(typeof onProgress=="function")onProgress({done:Math.min(idx,toWrite.length),total:toWrite.length,batch:res.batchesCommitted,batches:totalChunks});
        return nextChunk();
      });
    }
    return nextChunk();
  });
},
deleteProduct:function(id){return db.collection("products").doc(String(id)).delete()},
categories:function(){return list(db.collection("categories")).then(function(r){return r.length?r.sort(function(a,b){return(a.ord||0)-(b.ord||0)}):SAMPLE_CATEGORIES})},
saveCategories:function(a){return list(db.collection("categories")).then(function(cur){var b=db.batch();cur.forEach(function(c){b.delete(db.collection("categories").doc(c.id))});a.forEach(function(c,i){b.set(db.collection("categories").doc(c.id),Object.assign({},c,{ord:i}))});return b.commit()})},
ads:function(all){return list(db.collection("ads")).then(function(r){r.sort(function(a,b){return(a.ord||0)-(b.ord||0)});return all?r:(r.length?r.filter(active):SAMPLE_ADS)})},
saveAds:function(a){return list(db.collection("ads")).then(function(cur){var b=db.batch();cur.forEach(function(c){b.delete(db.collection("ads").doc(c.id))});a.forEach(function(c,i){chk(c);b.set(db.collection("ads").doc(c.id),Object.assign({},c,{ord:i}))});return b.commit()})},
reviews:function(all){return list(all?db.collection("reviews"):db.collection("reviews").where("ok","==",true))},
addReview:function(r){r.id=uid();r.ts=Date.now();r.ok=false;return db.collection("reviews").doc(r.id).set({id:r.id,pid:String(r.pid),name:r.name,rating:r.rating,text:r.text,ts:r.ts,ok:false})},
updateReview:function(id,p){return db.collection("reviews").doc(id).update(p)},deleteReview:function(id){return db.collection("reviews").doc(id).delete()},
orders:function(){return Promise.all(myOrders().map(function(id){return db.collection("orders").doc(id).get().then(function(d){return d.exists?d.data():null}).catch(function(){return null})})).then(function(a){return a.filter(Boolean)})},
adminOrders:function(){return list(db.collection("orders")).then(function(a){return a.sort(function(x,y){return(x.date||"")<(y.date||"")?-1:1})})},
addOrder:function(o){return Promise.all([list(db.collection("products")),db.doc("settings/public").get()]).then(function(r){var s=Object.assign({},DEFAULT_SETTINGS,r[1].exists?r[1].data():{}),n=buildOrder(o,r[0],s);n.id=rid();return db.collection("orders").doc(n.id).set(n).then(function(){var l=myOrders();l.push(n.id);wr("shop.orderIds",l);return n})}).catch(function(e){throw e&&e.code=="permission-denied"?new Error("blocked"):e})},
updateOrder:function(id,p){return db.collection("orders").doc(id).update(p)},deleteOrder:function(id){return db.collection("orders").doc(id).delete()},
chatGet:function(cid,read){var ref=db.collection("chats").doc(cid);return ref.get().then(function(d){var u=d.exists?(d.data().unreadC||0):0;return ref.collection("msgs").orderBy("ts").get().then(function(s){var m=s.docs.map(function(x){return x.data()});if(read&&u)ref.update({unreadC:0});return{msgs:m,unread:u}})})},
chatSend:function(cid,m){var ref=db.collection("chats").doc(cid),id=uid(),t=Date.now(),meta={cid:cid,upd:t,unreadA:fv().increment(1),last:(m.text||"[surat]").slice(0,60)};if(m.name)meta.name=m.name;if(m.phone)meta.phone=m.phone;if(m.kind=="request")meta.req=true;
 return ref.set(meta,{merge:true}).then(function(){return ref.collection("msgs").doc(id).set({id:id,from:"c",text:m.text||"",img:m.img||"",pid:String(m.pid||""),kind:m.kind||"",ts:t})})},
adminChats:function(){return list(db.collection("chats")).then(function(r){return r.map(function(t){return{cid:t.cid,name:t.name,phone:t.phone,unread:t.unreadA||0,upd:t.upd||0,last:t.last||"",req:!!t.req}}).sort(function(a,b){return b.upd-a.upd})})},
adminChat:function(cid){var ref=db.collection("chats").doc(cid);return ref.collection("msgs").orderBy("ts").get().then(function(s){ref.update({unreadA:0}).catch(function(){});return{msgs:s.docs.map(function(x){return x.data()})}})},
adminReply:function(cid,text){var ref=db.collection("chats").doc(cid),id=uid(),t=Date.now();return ref.collection("msgs").doc(id).set({id:id,from:"a",text:text,img:"",pid:"",kind:"",ts:t}).then(function(){return ref.update({upd:t,unreadC:fv().increment(1),last:text.slice(0,60)})})}};
function apiPlain(m,p){return fetch("/api/"+p,{method:m,cache:"no-store",headers:{"Content-Type":"application/json"}}).then(function(r){return r.json().catch(function(){return{}}).then(function(j){if(!r.ok)throw Object.assign(new Error(j.error||"error"),{status:r.status});return j})})}
/* ---------- public object ---------- */
var S={get mode(){return mode},get info(){return info},get payments(){return info.pay},
kv:{get:rd,set:wr},
cid:function(){var c=rd("shop.cid","");if(!c){c=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,function(ch){var r=Math.random()*16|0;return(ch=="x"?r:(r&3|8)).toString(16)});wr("shop.cid",c)}return c},
user:function(){return mode=="fb"?authP.then(function(){return au.currentUser}):ok(null)},
login:function(p,email){if(mode=="fb")return au.signInWithEmailAndPassword(email,p);return api("POST","login",{password:p}).then(function(r){try{sessionStorage.setItem("tk",r.token)}catch(e){}})},
pay:function(id){return apiPlain("POST","pay?orderId="+encodeURIComponent(id))},payCheck:function(id){return apiPlain("GET","pay-check?orderId="+encodeURIComponent(id))},
localDump:function(){return{products:rd("shop.products",null),categories:rd("shop.categories",null),ads:rd("shop.ads",null),settings:rd("shop.settings",null),orders:rd("shop.orders",[])}},
putOrders:function(a){if(mode!="fb")return ok();var b=db.batch();a.forEach(function(o){b.set(db.collection("orders").doc(o.id),o)});return b.commit()}};
Object.keys(L).forEach(function(n){S[n]=function(){var t=mode=="fb"?F:mode=="api"?A:L;return(t[n]||L[n]).apply(null,arguments)}});
S.importProductsBatch=function(items,opts,onProgress){
  if(mode=="fb")return F.importProductsBatch(items,opts,onProgress);
  var arr=Array.isArray(items)?items:[],res={total:arr.length,added:0,skipped:0,duplicateIds:[],errors:[],batchesCommitted:0};
  var cur=col("products",SAMPLE_PRODUCTS).slice(),map={};
  cur.forEach(function(x){map[String(x.id)]=1;});
  arr.forEach(function(raw){
    var rowNum=raw&&raw._row?raw._row:0;
    if(!raw||raw._invalid){res.errors.push({row:rowNum,id:raw&&raw.id||"",reason:"Nädogry setir"});return;}
    var id=String(raw.id||"").trim();
    if(!id){res.errors.push({row:rowNum,id:"",reason:"ID boş"});return;}
    if(map[id]&&!(opts&&opts.overwrite)){res.skipped++;if(res.duplicateIds.indexOf(id)<0)res.duplicateIds.push(id);return;}
    var doc=Object.assign({},raw);delete doc._row;delete doc._invalid;delete doc._errors;
    var idx=cur.findIndex(function(x){return String(x.id)==id;});
    if(idx>=0)cur[idx]=do
