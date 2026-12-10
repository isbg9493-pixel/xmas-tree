// 시험용 가짜 Firebase: 같은 출처의 맨 위 창(window.top.__DB)을 여러 iframe이 함께 쓴다
(function(){
  var top=window.top; if(!top.__DB){top.__DB={data:{},subs:[]};}
  var D=top.__DB;
  var uid=(new URLSearchParams(location.search).get('uid'))||('u'+Math.random().toString(36).slice(2,7));
  function parts(p){return p?p.split('/').filter(Boolean):[];}
  function getP(p){var o=D.data;for(var k of parts(p)){if(o==null||typeof o!=='object')return null;o=o[k];}return o===undefined?null:JSON.parse(JSON.stringify(o));}
  function clean(o){if(o&&typeof o==='object'){for(var k in o){o[k]=clean(o[k]);if(o[k]==null)delete o[k];}if(!Object.keys(o).length)return null;}return o;}
  function setP(p,v){var ps=parts(p);if(!ps.length){D.data=v||{};return;}var o=D.data;for(var i=0;i<ps.length-1;i++){if(o[ps[i]]==null||typeof o[ps[i]]!=='object')o[ps[i]]={};o=o[ps[i]];}
    if(v==null)delete o[ps[ps.length-1]];else o[ps[ps.length-1]]=JSON.parse(JSON.stringify(v));D.data=clean(D.data)||{};}
  function canRead(p){var m=p.match(/^classes\/(\d+)\/(letters|sent)\/(\d+)/);if(m){if(m[2]==='letters'&&m[3]==='00'&&getP('hosts/'+uid)!=null&&getP('hosts/'+uid)===getP('secret/pin'))return true;return getP('classes/'+m[1]+'/claim/'+m[3])===uid;}
    if(/^classes\/\d+\/keys/.test(p))return false;if(/^classes\/\d+\/(reports)/.test(p)||/^classList/.test(p))return getP('hosts/'+uid)!=null&&getP('hosts/'+uid)===getP('secret/pin');return true;}
  function canWrite(p,v){var m=p.match(/^classes\/(\d+)\/claim\/(\d+)$/);if(m&&getP('hosts/'+uid)!==getP('secret/pin')){return v===uid&&getP('classes/'+m[1]+'/keys/'+m[2])!=null&&getP('classes/'+m[1]+'/try/'+uid)===getP('classes/'+m[1]+'/keys/'+m[2]);}
    if(p==='secret/pin')return getP('secret/pin')==null;
    m=p.match(/^classes\/(\d+)\/keys\/(\d+)$/);if(m&&getP('hosts/'+uid)!==getP('secret/pin')){return getP(p)==null&&v!=null&&getP('classes/'+m[1]+'/roster/'+m[2])!=null;}
    if(/^classList/.test(p))return getP('hosts/'+uid)===getP('secret/pin');
    m=p.match(/^classes\/(\d+)\/items\//);if(m){var meta=getP('classes/'+m[1]+'/meta')||{};if(getP('hosts/'+uid)===getP('secret/pin'))return true;if(!(meta.open===true&&!meta.locked))return false;var cur=getP(p);if(cur==null)return v!=null&&v.uid===uid;if(cur.uid!==uid)return false;if(v==null)return true;return v.uid===uid&&v.no===cur.no&&v.t===cur.t&&(v.hid||null)===(cur.hid||null);}
    m=p.match(/^classes\/(\d+)\/letters\/(\d+)\//);if(m&&v&&v.from&&getP('hosts/'+uid)!==getP('secret/pin')){var meta2=getP('classes/'+m[1]+'/meta')||{};return meta2.letters===true&&getP('classes/'+m[1]+'/claim/'+v.from)===uid;}
    return true;}
  function fire(){D.subs.forEach(function(s){if(s.dead)return;try{if(!s.cr(s.p)){s.err&&s.err(new Error('permission_denied'));return;}var v=getP(s.p);var j=JSON.stringify(v);if(j!==s.last){s.last=j;s.cb(v);}}catch(e){console.error(e)}});}
  function rej(){return Promise.reject(Object.assign(new Error('PERMISSION_DENIED'),{code:'PERMISSION_DENIED'}));}
  var FB={uid:uid,fbParam:'',offset:0,connected:true,now:Date.now,
    on:function(p,cb,err){var s={p:p,cb:cb,err:err,last:undefined,cr:canRead};D.subs.push(s);setTimeout(function(){if(!canRead(p)){err&&err(new Error('denied'));return;}s.last=JSON.stringify(getP(p));cb(getP(p));},0);return function(){s.dead=1;};},
    get:function(p){return canRead(p)?Promise.resolve(getP(p)):rej();},
    set:function(p,v){if(!canWrite(p,v))return rej();setP(p,v);setTimeout(fire,0);return Promise.resolve();},
    update:function(p,o){for(var k in o){if(!canWrite((p?p+'/':'')+k,o[k]))return rej();}for(var k2 in o)setP((p?p+'/':'')+k2,o[k2]);setTimeout(fire,0);return Promise.resolve();},
    remove:function(p){setP(p,null);setTimeout(fire,0);return Promise.resolve();},
    ts:function(){return Date.now();}};
  window.FB=FB; setTimeout(function(){window.setConn&&window.setConn(true);window.__fbResolve(FB);},10);
})();
