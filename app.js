import{MODULES,HOME_FOCUS_OPTIONS,homeFocusFor,normalizeHomeFocus,BODY,DERIVED,BP,LABS,CATEGORIES,THEMES,DEFAULTS,uid,clone,localDate,localTime,dateFmt,validDate,number,rounded,avgBP,derivedBody,settingsOf,itemsOf,profilesOf,recordsOf,valuesOf,blankStore,loadStore,saveStore,touch,initialProfile,ensureProfile,metadataFor,prepareAttachment,putAttachment,attachmentData,deleteAttachment,makeBackup,validateBackup}from'./model.js?v=1.2.5';
import{EXTRA,EXTRA_IDS,EXTRA_FIELDS,STAGES,extraValues,validateExtra,extraSummary,reminderOccurrence,reminderPreview,upcomingReminders,bpPeriodFor,yearSummary,searchRecords,sleepDuration}from'./extra.js?v=1.2.5';
import{download,exportRecords}from'./export.js?v=1.2.5';
import{initCloud}from'./cloud.js';
import{prepareCalendar,authorizeCalendar,calendarActive,listCalendars,reconcileCalendar}from'./calendar.js';
const $=s=>document.querySelector(s),main=$('#main'),header=$('#header'),nav=$('#nav'),dialog=$('#modal'),modal=$('#modalbody');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr=esc, img=(name,cls='')=>'<img class="'+cls+'" src="'+( ['journal','bp','body','lab','med','cycle','talk','visit','sleep','energy','gut','pain','skin','period','other','profile'].includes(name)?name:'other')+'.webp" alt="">';
const iconPaths={home:'<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>',history:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2m-8 3h2"/>',plus:'<path d="M12 5v14M5 12h14"/>',trend:'<path d="M3 3v18h18M6 16l5-6 4 3 6-8"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/><circle cx="12" cy="12" r="7"/>'};
function svgIcon(n){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+iconPaths[n]+'</svg>'}
let store=blankStore(),account='guest',user=null,cloud=null,unwatch=null,readyRemote=false,flushing=false,flushTimer,cloudState='本機紀錄',privacy=false,view='home',moduleId='bp',trendKey='sys',range='90',month=new Date(),chosenDate='',calendarMode=false,historyType='all',historyFrom='',historyTo='',historyQuery='',persistChain=Promise.resolve(),toastTimer,modalDirty=false,installPrompt=null,viewToken=0,booted=false,firstRemote=true,activeForm=null;
const S=()=>settingsOf(store),P=()=>profilesOf(store),current=()=>P().find(p=>p.id===store.selected),R=type=>recordsOf(store,store.selected,type),fmt=x=>dateFmt(x,S().dateStyle),mod=id=>MODULES.find(m=>m.id===id)||{name:'疫苗接種',icon:'profile',tone:0};
function toast(t){$('#toast').textContent=t;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3500)}
function setStatus(t){cloudState=t;if(booted)renderHeader()}
function persist(){let key=account,copy=clone(store);persistChain=persistChain.catch(()=>{}).then(()=>saveStore(key,copy)).catch(e=>{toast('本機儲存失敗，請先匯出備份');throw e});return persistChain}
async function commit(msg='已儲存'){try{await persist();render();if(msg)toast(msg);scheduleSync();scheduleCalendar()}catch{}}
function scheduleSync(){clearTimeout(flushTimer);if(user&&readyRemote)flushTimer=setTimeout(flush,700)}
function edit(id,payload,deleted=false){touch(store,id,payload,deleted)}
async function flush(){if(flushing||!user||!readyRemote||!navigator.onLine)return;let token=viewToken,who=user,key=account;flushing=true;try{await persistChain.catch(()=>{});let ids=Object.keys(store.dirty).filter(id=>!store.conflicts[id]).sort((a,b)=>Number(!a.startsWith('attachment-'))-Number(!b.startsWith('attachment-')));if(!ids.length)return;setStatus('同步中…');for(let id of ids){if(token!==viewToken||key!==account)break;let d=clone(store.docs[id]),base=store.dirty[id];if(!d)continue;let result=await cloud.write(who,id,d,base);if(token!==viewToken||key!==account)break;if(result.ok){if(store.docs[id]?.rev===d.rev)delete store.dirty[id];else store.dirty[id]=d.rev}else{store.conflicts[id]=result.remote??null;continue}store.lastSync=Date.now();await persist()}if(token===viewToken){setStatus(Object.keys(store.conflicts).length?'有待處理的同步衝突':Object.keys(store.dirty).length?'尚有資料待同步':'雲端已同步');renderHeader();if(view==='settings'&&!dialog.open)render()}}catch(e){if(token===viewToken)setStatus('同步未完成：'+(e.code||e.message||'請稍後重試'))}finally{flushing=false;if(token!==viewToken&&user&&readyRemote)scheduleSync();scheduleCalendar()}}
async function onUser(u){const token=++viewToken;resetCalendarSession();clearTimeout(flushTimer);unwatch?.();unwatch=null;readyRemote=false;firstRemote=true;activeForm=null;if(booted&&account!==(u?'google:'+u.uid:'guest'))homeRoute(true);await persistChain.catch(()=>{});if(token!==viewToken)return;user=u;if(u)localStorage.setItem('healthy-life-account',u.uid);else localStorage.removeItem('healthy-life-account');account=u?'google:'+u.uid:'guest';store=await loadStore(account);if(token!==viewToken)return;setStatus(u?'讀取雲端…':'本機紀錄');if(!u){ensureProfile(store);await persist().catch(()=>{})}else if(P().length)ensureProfile(store);if(booted)render();if(!u){scheduleCalendar();return;}unwatch=cloud.watch(u,async remote=>{if(token!==viewToken)return;
  for(let[id,d]of Object.entries(remote)){if(!Object.hasOwn(store.dirty,id)){store.docs[id]=d;delete store.conflicts[id]}else if(store.docs[id]?.rev===d.rev){delete store.dirty[id];delete store.conflicts[id]}}
  if(firstRemote){firstRemote=false;const guest=await loadStore('guest');if(token!==viewToken)return;let hasGuest=itemsOf(guest,'record').length||itemsOf(guest,'profile').some(p=>p.name!=='自己'||p.birth||p.notes);if(hasGuest&&!localStorage.getItem('healthy-guest-offered:'+u.uid)){if(confirm('此裝置有免登入的健康資料。要複製到目前 Google 帳號嗎？原本本機資料會保留。')){for(let[id,d]of Object.entries(guest.docs))if(!d.deleted&&!store.docs[id]&&(id!=='settings'||!remote.settings))touch(store,id,d.payload);localStorage.setItem('healthy-guest-offered:'+u.uid,'1')}}}
  ensureProfile(store);readyRemote=true;store.lastSync=Date.now();await persist().catch(()=>{});setStatus(Object.keys(store.dirty).length?'等待同步':'雲端已同步');if(!dialog.open)render();scheduleSync();scheduleCalendar();
 },err=>{if(token===viewToken){setStatus('雲端讀取失敗：'+(err.code||err.message));if(!P().length){ensureProfile(store);persist().catch(()=>{});render()}}})}
async function connect(interactive=false){try{if(!cloud){cloud=await initCloud();cloud.listen(onUser)}if(interactive){if(cloud.auth.currentUser){if(Object.keys(store.dirty).length&&!confirm('有尚未同步資料，登出後仍會保留在此裝置的帳號專屬空間。確定登出？'))return;await cloud.signOut()}else await cloud.signIn()}}catch(e){setStatus('雲端未連線');if(interactive)toast('Google 登入失敗：'+(e.code||e.message))}}
function renderHeader(){let s=S(),p=P();header.innerHTML='<div class="brand">'+img('journal')+(!s.hideTitle&&view!=='home'?'<h1>'+esc(s.title)+'</h1>':'')+'</div><div class="row" style="gap:6px"><button class="iconbtn" data-act="privacy" aria-label="'+(privacy?'顯示數值':'隱藏數值')+'" title="隱私模式">'+(privacy?'◉':'◎')+'</button><select class="profile-switch" id="profile-select" aria-label="切換健康成員">'+p.map(x=>'<option value="'+attr(x.id)+'" '+(x.id===store.selected?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'<option value="__add">＋ 新增成員</option></select></div>'}
function renderNav(){nav.innerHTML=[['home','首頁'],['history','紀錄'],['plus','新增'],['trend','趨勢'],['settings','設定']].map(([id,n])=>'<button data-act="'+(id==='plus'?'add-menu':'nav')+'" data-id="'+id+'" class="'+(view===id?'active':'')+'"><span class="nav-icon '+(id==='plus'?'plus':'')+'">'+svgIcon(id)+'</span>'+n+'</button>').join('')}
const panel=(body,cls='')=>'<section class="panel '+cls+'">'+body+'</section>';
function top(title,right=''){return '<div class="sectiontop"><h2>'+esc(title)+'</h2>'+right+'</div>'}
function btn(label,act,id='',cls='btn secondary'){return '<button type="button" class="'+cls+'" data-act="'+act+'" data-id="'+attr(id)+'">'+esc(label)+'</button>'}
function latestValues(type){let vals={};for(let r of R(type)){for(let[k,v]of Object.entries(valuesOf(r)))if(v!==null&&v!==''&&vals[k]===undefined)vals[k]={v,r}}return vals}
const bodyMeta=()=>[...BODY,...DERIVED,...(S().bodyCustom||[]).map(x=>[x.id,x.name,x.unit])];
function measures(type,keys){let vals=latestValues(type),meta=type==='bp'?BP:type==='body'?bodyMeta():type==='lab'?Object.keys(vals).map(k=>[k,...k.replace(/^lab:/,'').split('|')]):metadataFor(S()).filter(([k])=>Object.hasOwn(vals,k));return '<div class="measure-grid">'+meta.filter(([k])=>vals[k]&&(!keys||keys.includes(k))&&(type!=='body'||!S().bodyHidden.includes(k))).map(([k,n,u])=>'<button class="measure" data-act="trend-key" data-id="'+attr(k)+'"><small>'+esc(n)+'</small><strong class="private">'+esc(vals[k].v)+' <span class="unit">'+esc(u||'')+'</span></strong><small>'+fmt(vals[k].r.date)+' ›</small></button>').join('')+'</div>'}
function desc(r){if(EXTRA_IDS.includes(r.type))return extraSummary(r);let v=valuesOf(r);switch(r.type){case'bp':return [v.sys!=null||v.dia!=null?(v.sys??'—')+' / '+(v.dia??'—')+' mmHg':'',v.pulse!=null?'脈搏 '+v.pulse:'',r.note].filter(Boolean).join(' · ');case'body':return bodyMeta().filter(([k])=>v[k]!=null&&!DERIVED.some(d=>d[0]===k)).map(([k,n,u])=>n+' '+v[k]+' '+u).join('、')||'身體紀錄';case'lab':return (r.tests||[]).map(t=>t.name+' '+t.value+' '+t.unit).join('、')||r.note||'報告附件';case'talk':return (r.category||[]).join('、')+' · '+r.text;case'visit':return [r.hospital,r.department,r.note].filter(Boolean).join(' · ');case'med':return [r.drug,r.dose,r.frequency,r.note].filter(Boolean).join(' · ');case'cycle':return '開始 '+fmt(r.date)+(r.end?' ～ '+fmt(r.end):' · 尚未填結束日期')+(r.note?' · '+r.note:'');case'vaccine':return [r.title,r.brand,r.note].filter(Boolean).join(' · ');default:return r.note||''}}
const bpPeriodLabel=r=>r.type==='bp'?(r.period||bpPeriodFor(r.time)):'';
function recordRows(records,empty='還沒有紀錄'){return records.length?records.map(r=>'<div class="record">'+img(mod(r.type).icon)+'<button class="record-body" data-act="record-detail" data-id="'+attr(r.id)+'"><strong>'+esc(mod(r.type).name)+'</strong><p class="private">'+esc(desc(r))+'</p><small>'+fmt(r.date)+(r.time?' '+r.time:'')+(bpPeriodLabel(r)?' · '+esc(bpPeriodLabel(r)):'')+(r.attachments?.length?' · 附件 '+r.attachments.length:'')+'</small></button><button class="iconbtn" aria-label="編輯紀錄" data-act="record-edit" data-id="'+attr(r.id)+'">⋯</button></div>').join(''):'<div class="empty">'+esc(empty)+'</div>'}
function tile(m){return '<button class="tile tone'+m.tone+'" data-act="module" data-id="'+m.id+'"><div><strong>'+esc(m.name)+'</strong><small>'+esc(m.desc)+'</small></div>'+img(m.icon)+'</button>'}
function dueReminders(){return (S().reminders||[]).filter(r=>r.profileId===store.selected&&reminderOccurrence(r,localDate(),localTime()))}
// Highlights are independent of the module tiles and never render empty placeholders.
function focusDate(r){return '<small>'+fmt(r.date)+(r.time?' '+esc(r.time):'')+(bpPeriodLabel(r)?' · '+esc(bpPeriodLabel(r)):'')+'</small>'}
function focusPanel(m,content,action='add',target=m.id,more='module',moreId=target,moreLabel='查看歷史'){
 return panel('<div class="row between"><h2>'+esc(m.name)+'</h2>'+btn(action==='profile-edit'?'編輯':'＋ 紀錄',action,target)+'</div><div class="row between focus-content"><div class="focus-data">'+content+'</div>'+img(m.icon,'thumb')+'</div>'+btn(moreLabel,more,moreId,'link'),'home-focus');
}
function focusCard(id){
 const m=HOME_FOCUS_OPTIONS.find(x=>x.id===id);if(!m)return '';
 if(id==='weight'){
   const rows=R('body').filter(r=>number(r.values?.weight)!==null),r=rows[0];if(!r)return '';
   const v=number(r.values.weight),prev=rows[1],delta=prev?rounded(v-number(prev.values.weight),3):null;
   return focusPanel(m,focusDate(r)+'<div class="big-num private">'+esc(v)+' <small>kg</small></div>'+(delta!==null?'<small class="private">較上次 '+(delta>0?'+':'')+esc(delta===0?0:delta)+' kg</small>':''),'add','body','trend-key','weight','查看趨勢');
 }
 if(id==='body'||id==='composition'){
   const s=S(),vals=latestValues('body'),keys=id==='composition'?['fat','muscle','muscleRate','skeletal','skeletalRate','bone','visceral','water','waterMass','subfat','fatMass','leanMass','leanRate']:['weight','height','bmi','waist','hip','whr',...bodyMeta().map(([k])=>k)];
   const available=[...new Set(keys)].filter(k=>vals[k]&&!s.bodyHidden.includes(k)).slice(0,4);
   if(!available.length)return '';
   return panel('<div class="row between"><h2>'+esc(m.name)+'</h2>'+btn('＋ 紀錄','add','body')+'</div>'+measures('body',available)+btn('查看全部','module','body','link'),'home-focus');
 }
 if(id==='profile'){
   const p=current();if(!p)return '';
   const fields=[['blood','血型'],['allergyDrug','藥物過敏'],['allergyFood','食物過敏'],['allergyOther','其他過敏'],['history','病史'],['surgery','手術史'],['familyHistory','家族病史'],['birth','出生日期'],['sex','生理性別'],['emergencyName','緊急聯絡人'],['emergencyPhone','聯絡電話'],['notes','備註']];
   const lines=fields.filter(([k])=>p[k]);if(!lines.length&&!R('vaccine').length)return '';
   let content=lines.length?'<p class="private focus-text">'+lines.slice(0,3).map(([k,n])=>esc(n)+'：'+esc(k==='birth'?fmt(p[k]):p[k])).join(' · ')+'</p>':'';
   if(R('vaccine').length)content+='<small class="private">疫苗接種 '+R('vaccine').length+' 筆</small>';
   return focusPanel(m,content,'profile-edit',p.id,'module','profile','查看檔案');
 }
 const r=R(id)[0];if(!r)return '';
 if(id==='bp'){
   const v=avgBP(r.readings);
   return focusPanel(m,focusDate(r)+((v.sys!=null||v.dia!=null)?'<div class="big-num private">'+(v.sys!=null&&v.dia!=null?v.sys+' / '+v.dia:v.sys!=null?'收縮壓 '+v.sys:'舒張壓 '+v.dia)+' <small>mmHg</small></div>':'')+(v.pulse!=null?'<small class="private">脈搏 '+v.pulse+' bpm</small>':''));
 }
 if(id==='glucose')return focusPanel(m,focusDate(r)+'<div class="big-num private">'+esc(r.glucose)+' <small>mg/dL</small></div>'+(r.glucoseStage?'<small class="private">'+esc(r.glucoseStage)+'</small>':''));
 if(id==='talk')return focusPanel(m,focusDate(r)+((r.category||[]).length?'<small class="private">'+esc(r.category.join('、'))+'</small>':'')+'<p class="private focus-text">'+esc(r.text|| (r.attachments?.length?'附件 '+r.attachments.length+' 份':''))+'</p>','add','talk','record-detail',r.id,'查看紀錄');
 const summary=desc(r)|| (r.attachments?.length?'附件 '+r.attachments.length+' 份':'查看紀錄內容');
 return focusPanel(m,focusDate(r)+'<p class="private focus-text">'+esc(summary)+'</p>','add',id,'record-detail',r.id,'查看紀錄');
}
function home(){let s=S(),recent=R().slice(0,4);let h='<section class="hero" style="background:var(--accent-soft)"><div>'+(!s.hideTitle?'<h1>'+esc(s.title)+'</h1>':'')+(!s.hideSubtitle&&s.subtitle?'<p>'+esc(s.subtitle)+'</p>':'')+'<p>'+fmt(localDate())+'　'+esc(current()?.name||'')+'</p><small class="sync-tag"><span class="status-dot"></span>'+esc(cloudState)+'</small></div>'+img('journal')+'</section>';
 const reminders=upcomingReminders(s.reminders,store.selected,localDate(),localTime());
 if(reminders.length)h+=panel('<div class="row between"><h3>我的提醒</h3>'+btn('查看全部','reminders','','link')+'</div>'+reminders.slice(0,3).map(({r,date,time,due,overdue})=>'<div class="setting-row"><div style="min-width:0;overflow-wrap:anywhere"><strong class="private">'+esc(r.title)+'</strong><small>'+fmt(date)+'　'+esc(time)+(overdue?' · 逾期':due?' · 已到期':'')+'</small></div>'+(due?btn('完成','reminder-done',r.id):'<small>待提醒</small>')+'</div>').join(''));

 h+=homeFocusFor(s,store.selected).map(focusCard).join('');
 h+=top('健康紀錄',btn('管理首頁','appearance','','link'))+'<div class="tile-grid">'+s.order.map(id=>MODULES.find(m=>m.id===id)).filter(m=>m&&!s.hidden.includes(m.id)).map(tile).join('')+'</div>'+btn('更多功能','more-modules','','btn ghost full');
 if(recent.length)h+=top('近期紀錄',btn('全部','nav','history','link'))+panel(recordRows(recent));return h}
function composition(){let r=R('body').find(r=>number(r.values?.weight)>0&&number(r.values?.fat)!==null);if(!r)return '';let v=valuesOf(r),fat=v.fatMass,lean=v.leanMass;if(fat==null||lean==null)return '';return panel('<div class="row between"><h3>體組成</h3><small>'+fmt(r.date)+'</small></div><div class="measure-grid" style="margin:12px 0"><div><small>體脂率</small><div class="big-num private">'+v.fat+' <small>%</small></div><small class="private">'+fat+' kg</small></div><div><small>瘦體重比例</small><div class="big-num private">'+v.leanRate+' <small>%</small></div><small class="private">'+lean+' kg</small></div></div><div class="bar private"><span style="width:'+v.fat+'%;background:#90b4a9"></span><span style="width:'+v.leanRate+'%;background:#d4c5ab"></span></div><div class="legend"><span><i style="background:#90b4a9"></i>體脂肪</span><span><i style="background:#d4c5ab"></i>瘦體重</span></div><small>肌肉、骨量、水分另以各自測量值呈現，避免成分重疊。</small>')}
function moduleView(){let m=mod(moduleId),recs=R(moduleId);if(moduleId==='profile')return profilePage();let h=btn('‹ 上一頁','back','','breadcrumb')+'<div class="module-head">'+img(m.icon)+'<div><h2>'+m.name+'</h2><small>'+m.desc+'</small></div>'+btn('＋ 新增','add',m.id,'btn')+'</div>';
 if(moduleId==='body'&&recs.length)h+=composition()+panel('<div class="row between"><h3>最近數值</h3>'+btn('項目管理','body-settings','','link')+'</div>'+measures('body'));
 if(moduleId==='bp'&&recs.length)h+=panel('<h3>最近數值</h3>'+measures('bp')+btn('血壓趨勢','trend-key','sys','link'));
 if(moduleId==='lab'&&Object.keys(latestValues('lab')).length)h+=panel('<h3>最近檢查數值</h3>'+measures('lab')+btn('檢查項目管理','lab-settings','','link'));
 if(moduleId==='talk'){h+='<div class="tile-grid">'+S().categories.filter(c=>!c.hidden).map((c,i)=>'<button class="tile tone'+i%5+'" data-act="talk-cat" data-id="'+attr(c.name)+'"><strong>'+esc(c.name)+'</strong>'+img(c.icon)+'</button>').join('')+'</div>'+btn('分類管理','category-settings','','link')}
 if(moduleId==='cycle'&&recs.length>1){let dated=recs.map(r=>r.date).sort(),days=[];for(let i=1;i<dated.length;i++)days.push(Math.round((new Date(dated[i]+'T12:00:00')-new Date(dated[i-1]+'T12:00:00'))/86400000));if(days.length)h+=panel('<h3>歷史週期間隔</h3><div class="big-num private">'+rounded(days.reduce((a,b)=>a+b,0)/days.length)+' <small>天</small></div><small>依已記錄的開始日期計算，不預測排卵或診斷。</small>')}
 if(EXTRA_IDS.includes(moduleId)&&Object.keys(latestValues(moduleId)).length)h+=panel('<h3>最近數值</h3>'+measures(moduleId));
 if(moduleId==='med'||moduleId==='visit'||moduleId==='bp'||moduleId==='body'||EXTRA_IDS.includes(moduleId))h+=btn('設定提醒','reminder-add',moduleId,'btn ghost full');
 return h+top('歷史紀錄')+panel(recordRows(recs))}
function historyView(){let recs=searchRecords(R().map(r=>({...r,_search:mod(r.type).name+' '+desc(r)})),historyQuery).filter(r=>(historyType==='all'||r.type===historyType)&&(!historyFrom||r.date>=historyFrom)&&(!historyTo||r.date<=historyTo)&&(!calendarMode||!chosenDate||r.date===chosenDate));let h=top('健康紀錄',btn('就醫摘要 PDF','print-dialog','','link'))+'<div class="chips">'+btn('清單','history-mode','list','pill '+(!calendarMode?'active':''))+btn('日曆','history-mode','calendar','pill '+(calendarMode?'active':''))+'</div>';
 if(calendarMode){const y=month.getFullYear(),m=month.getMonth(),first=new Date(y,m,1),start=new Date(y,m,1-first.getDay());h+=panel('<div class="row between">'+btn('‹','month','-1','iconbtn')+'<h3>'+fmt(localDate(first)).slice(0,-3)+'</h3>'+btn('›','month','1','iconbtn')+'</div><div class="day-grid">'+['日','一','二','三','四','五','六'].map(x=>'<small>'+x+'</small>').join('')+Array.from({length:42},(_,i)=>{let d=new Date(start);d.setDate(start.getDate()+i);let date=localDate(d);return '<button class="day '+(d.getMonth()!==m?'other ':'')+(date===chosenDate?'active ':'')+(date===localDate()?'today':'')+'" data-act="day" data-id="'+date+'">'+d.getDate()+(R().some(r=>r.date===date)?'<span class="dot"></span>':'')+'</button>'}).join('')+'</div><div class="row between"><small>'+ (chosenDate?fmt(chosenDate):'本月全部')+'</small>'+btn('清除日期','day','','link')+'</div>')}
 h+='<div class="panel"><div class="row"><input id="history-search" type="search" placeholder="搜尋藥名、症狀、數值或備註" value="'+attr(historyQuery)+'" aria-label="搜尋健康紀錄">'+btn('搜尋','history-search','','btn')+'</div><div class="field" style="margin-top:10px"><label>紀錄類型</label><select id="history-type"><option value="all">全部</option>'+MODULES.filter(m=>m.id!=='profile').map(m=>'<option value="'+m.id+'" '+(historyType===m.id?'selected':'')+'>'+m.name+'</option>').join('')+'<option value="vaccine" '+(historyType==='vaccine'?'selected':'')+'>疫苗接種</option></select></div><div class="form-grid" style="margin-top:9px">'+field('起始日期','history-from',historyFrom,'date')+field('結束日期','history-to',historyTo,'date')+'</div></div>';if(calendarMode&&!chosenDate)recs=recs.filter(r=>r.date.startsWith(localDate(new Date(month.getFullYear(),month.getMonth(),1)).slice(0,7)));return h+panel(recordRows(recs))}
function trendOptions(){let arr=[];for(let r of R())for(let k of Object.keys(valuesOf(r)))if(!arr.includes(k))arr.push(k);return arr.map(k=>{let m=metadataFor(S()).find(x=>x[0]===k);return [k,m?m[1]+(m[2]?'（'+m[2]+'）':''):k.replace(/^lab:/,'').replace('|','（')+(k.startsWith('lab:')?'）':'')]})}
function trendView(){let options=trendOptions();if(!options.length)return top('歷史趨勢')+panel('<div class="empty">有測量資料後才會顯示趨勢圖。</div>'+btn('＋ 新增紀錄','add-menu','','btn full'));if(!options.some(x=>x[0]===trendKey))trendKey=options[0][0];let limit=range==='all'?'':localDate(new Date(Date.now()-(Number(range)-1)*864e5)),pts=R().filter(r=>!limit||r.date>=limit).map(r=>({date:r.date,time:r.time,v:valuesOf(r)[trendKey],r})).filter(x=>number(x.v)!==null).reverse();let vs=pts.map(p=>Number(p.v));return top('歷史趨勢')+panel('<div class="field"><label>測量項目</label><select id="trend-key">'+options.map(([k,n])=>'<option value="'+attr(k)+'" '+(k===trendKey?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></div><div class="chips">'+[['7','一週'],['30','一月'],['90','三月'],['180','半年'],['365','一年'],['all','全部']].map(([v,n])=>btn(n,'range',v,'pill '+(range===v?'active':''))).join('')+'</div>'+(pts.length?'<div class="chart-wrap private"><canvas id="chart" tabindex="0" aria-label="數值趨勢折線圖，可選取紀錄" aria-describedby="trend-point-help trend-point-status"></canvas></div><small id="trend-point-help" class="trend-help">點一下圖上的圓點查看那筆紀錄。鍵盤可按左右方向鍵，再按 Enter。</small><span id="trend-point-status" class="trend-sr" role="status" aria-live="polite"></span><div class="measure-grid private"><div class="measure"><small>最近</small><strong>'+vs.at(-1)+'</strong></div><div class="measure"><small>期間平均</small><strong>'+rounded(vs.reduce((a,b)=>a+b,0)/vs.length,2)+'</strong></div></div>':'<div class="empty">此期間沒有測量資料</div>')+'<small>各點依測量時間排序；不同測量設備或單位請分別比較。</small>')+top('測量歷史')+panel(pts.slice().reverse().map(p=>'<div class="setting-row"><button class="link" data-act="record-detail" data-id="'+attr(p.r.id)+'">'+fmt(p.date)+' '+esc(p.time||'')+'</button><strong class="private">'+esc(p.v)+'</strong></div>').join('')||'<div class="empty">無資料</div>')}
let trendFocus=null;
const trendOwner=()=>[account,store.selected,trendKey,range].join('|');
function openTrendRecord(id){
 const r=getRec(id);
 if(r&&r.profileId===store.selected&&view==='trend')detail(r,true);
 else toast('這筆紀錄已不在目前的圖表。');
}
function drawChart(){
 const c=$('#chart');if(!c)return;
 const scoped=trendOwner(),limit=range==='all'?'':localDate(new Date(Date.now()-(Number(range)-1)*864e5));
 const stamp=r=>Date.parse(r.date+'T'+(/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time||'')?r.time:'12:00')+':00');
 const pts=R().filter(r=>!limit||r.date>=limit).map(r=>({r,v:number(valuesOf(r)[trendKey]),stamp:stamp(r)}))
  .filter(p=>p.v!==null&&Number.isFinite(p.stamp)).reverse().sort((a,b)=>a.stamp-b.stamp);
 if(!pts.length)return;
 const w=c.clientWidth,h=c.clientHeight||240,dpr=devicePixelRatio||1;if(w<80)return;
 c.width=w*dpr;c.height=h*dpr;
 const ctx=c.getContext('2d');if(!ctx)return;ctx.scale(dpr,dpr);
 const vals=pts.map(p=>p.v),lo=Math.min(...vals),hi=Math.max(...vals),pad=Math.max((hi-lo)*.12,Math.abs(hi)*.01,.1);
 const min=lo-pad,max=hi+pad,x0=47,x1=w-18,y0=15,y1=h-38;
 const t0=pts[0].stamp,t1=pts.at(-1).stamp;
 pts.forEach((p,i)=>{
   p.x=t1===t0?(pts.length===1?(x0+x1)/2:x0+(x1-x0)*i/(pts.length-1)):x0+(p.stamp-t0)/(t1-t0)*(x1-x0);
   p.y=y1-(p.v-min)/(max-min)*(y1-y0);
 });
 let index=trendFocus?.scope===scoped?pts.findIndex(p=>p.r.id===trendFocus.id):-1;
 const color=getComputedStyle(document.documentElement).getPropertyValue('--accent');
 function paint(){
   ctx.clearRect(0,0,w,h);ctx.font='11px sans-serif';ctx.fillStyle='#81867d';ctx.strokeStyle='#e4e6dc';ctx.lineWidth=1;ctx.textAlign='left';
   for(let i=0;i<5;i++){const v=min+(max-min)*i/4,yy=y1-(v-min)/(max-min)*(y1-y0);ctx.beginPath();ctx.moveTo(x0,yy);ctx.lineTo(x1,yy);ctx.stroke();ctx.fillText(rounded(v,2),2,yy+4)}
   ctx.strokeStyle=color;ctx.lineWidth=2.5;ctx.beginPath();
   pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();ctx.fillStyle=color;
   pts.forEach(p=>{ctx.beginPath();ctx.arc(p.x,p.y,pts.length>70?2:3.6,0,Math.PI*2);ctx.fill()});
   if(index>=0&&document.activeElement===c){
    const p=pts[index];ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,8,0,Math.PI*2);ctx.stroke();
   }
   ctx.fillStyle='#81867d';ctx.fillText(pts[0].r.date.slice(5).replace('-','/'),x0,y1+22);ctx.textAlign='right';ctx.fillText(pts.at(-1).r.date.slice(5).replace('-','/'),x1,y1+22);
 }
 const description=p=>[fmt(p.r.date),p.r.time,bpPeriodLabel(p.r)||p.r.glucoseStage||''].filter(Boolean).join(' · ');
 function select(i){
  index=i;const p=pts[i];trendFocus={scope:scoped,id:p.r.id,restore:false};
  const out=$('#trend-point-status');
  if(out)out.textContent='第 '+(i+1)+' 個點，共 '+pts.length+' 個。'+description(p)+(privacy?'':'，數值 '+p.v);
  paint();
 }
 const live=()=>c.isConnected&&view==='trend'&&trendOwner()===scoped;
 function launch(p){if(!live())return;trendFocus={scope:scoped,id:p.r.id,restore:true};openTrendRecord(p.r.id);}
 c.onclick=e=>{
   if(!live())return;
   const rect=c.getBoundingClientRect(),x=(e.clientX-rect.left)*w/rect.width,y=(e.clientY-rect.top)*h/rect.height;
   let best=Infinity,hit=null;for(const p of pts){const d=Math.hypot(p.x-x,p.y-y);if(d<best){best=d;hit=p;}}
   if(!hit||best>19)return;
   const closePoints=pts.filter(p=>Math.hypot(hit.x-p.x,hit.y-p.y)<=7&&Math.hypot(p.x-x,p.y-y)<=19);
   if(closePoints.length===1){launch(hit);return;}
   trendFocus={scope:scoped,id:hit.r.id,restore:true};
   modal.dataset.trendPrivate='true';
   open('選擇要看的紀錄','<p>這幾筆在圖上很靠近。請選一筆查看。</p>'+closePoints.map((p,i)=>btn((i+1)+' · '+description(p)+(privacy?'':' · '+p.v),'trend-point-record',p.r.id,'btn ghost full')).join(''));
 };
 c.onfocus=()=>{if(live()){select(index>=0?index:pts.length-1);}};
 c.onblur=paint;
 c.onkeydown=e=>{
   if(!live())return;
   let i=index>=0?index:pts.length-1;
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'||e.key==='Home'||e.key==='End'){
     e.preventDefault();i=e.key==='Home'?0:e.key==='End'?pts.length-1:Math.min(pts.length-1,Math.max(0,i+(e.key==='ArrowLeft'?-1:1)));select(i);
   }else if(e.key==='Enter'||e.key===' '){e.preventDefault();launch(pts[i]);}
 };
 paint();
 if(trendFocus?.restore&&trendFocus.scope===scoped&&!dialog.open){
   trendFocus.restore=false;c.focus({preventScroll:true});
 }
}
function profilePage(){let p=current();if(!p)return '<div class="empty">尚未建立成員</div>';let labels={birth:'出生日期',sex:'生理性別',blood:'血型',allergyDrug:'藥物過敏',allergyFood:'食物過敏',allergyOther:'其他過敏',history:'病史',surgery:'手術史',familyHistory:'家族病史',emergencyName:'緊急聯絡人',emergencyPhone:'緊急聯絡電話',notes:'其他備註'};
 return btn('‹ 上一頁','back','','breadcrumb')+'<div class="module-head">'+img('profile')+'<div><h2>'+esc(p.name)+'</h2><small>個人健康檔案</small></div>'+btn('編輯','profile-edit',p.id,'btn')+'</div>'+panel(Object.entries(labels).filter(([k])=>p[k]).map(([k,l])=>'<div class="setting-row"><small>'+l+'</small><span class="private list-summary">'+esc(k==='birth'?fmt(p[k]):p[k])+'</span></div>').join('')||'<div class="empty">尚未填寫個人健康資料</div>')+top('疫苗接種',btn('＋ 新增','add','vaccine','link'))+panel(recordRows(R('vaccine')))+btn('緊急醫療資訊卡','emergency','','btn ghost full')+btn('管理家庭成員','members','','btn ghost full')}
function settingsView(){let s=S(),dirty=Object.keys(store.dirty).length,conflicts=Object.keys(store.conflicts).length;return top('設定')+panel('<h3>雲端備份</h3><div class="setting-row"><div><strong>'+(user?esc(user.displayName||'Google 帳號'):'免登入使用')+'</strong><small>'+esc(cloudState)+(user&&store.lastSync?' · '+new Date(store.lastSync).toLocaleString('zh-TW'):'')+'</small>'+(user?'<small>'+esc(user.email||'')+' · 待同步 '+dirty+'</small>':'')+'</div>'+btn(user?'登出':'Google 登入','login','','btn')+'</div>'+(user?'<div class="action-line">'+btn('立即同步','sync')+btn('複製本機資料至帳號','import-guest','', 'btn ghost')+'</div>':'')+(conflicts?'<div class="notice">有 '+conflicts+' 筆同步衝突，原資料保留，請選擇要保留哪一邊。'+btn('處理衝突','conflicts')+'</div>':'')+'<small>資料僅限登入帳號讀取；共用裝置請登出。裝置內資料未另外加密。</small>')+panel('<h3>個人化</h3>'+settingLink('外觀、主副標題、首頁卡片','appearance')+settingLink('家庭成員','members')+settingLink('身體有話說分類','category-settings')+settingLink('身體測量項目','body-settings')+settingLink('健檢項目管理','lab-settings')+settingLink('提醒管理','reminders')+settingLink('Google 行事曆連動','calendar-settings')+settingLink('大字體與通知','accessibility')+settingLink('年度健康回顧','annual')+settingLink('歷年健檢比較','lab-compare')+settingLink('緊急醫療資訊卡','emergency'))+panel('<h3>資料管理</h3>'+settingLink('匯出 Excel（全部成員）','excel')+settingLink('完整 JSON 備份（含附件）','backup')+settingLink('匯入 JSON 備份','restore')+settingLink('回診前整理・列印／PDF','print-dialog')+settingLink('安裝健康人森','install')+'<div class="setting-row"><div><strong>清除此裝置的登入帳號快取</strong><small>必須先同步完成；不會刪除雲端資料。</small></div>'+btn('清除','clear-cache','','btn ghost')+'</div>')+panel('<small>健康人森 v1.2.7 · 私人健康紀錄工具，不用於診斷或治療。本機資料可能因瀏覽器清除資料而消失，請定期備份。</small>')}
function settingLink(n,action){return '<button class="setting-row" style="width:100%;text-align:left" data-act="'+action+'"><span>'+esc(n)+'</span><span class="muted">›</span></button>'}
function render(){if(!booted)return;let s=S(),t=THEMES.find(t=>t[0]===s.theme)||THEMES[0];document.documentElement.style.setProperty('--accent',t[2]);document.documentElement.style.setProperty('--accent-soft',t[3]);document.body.classList.toggle('privacy',privacy);document.documentElement.classList.toggle('large-text',!!s.largeText);document.title=s.title||'健康人森';renderHeader();renderNav();main.innerHTML=(view!=='home'&&view!=='module'?btn('‹ 上一頁','back','','breadcrumb'):'')+(view==='home'?home():view==='module'?moduleView():view==='history'?historyView():view==='trend'?trendView():settingsView());if(view==='trend')requestAnimationFrame(drawChart)}
// Every page and nested sheet has a real same-document history entry.
// Only route identifiers are written to history; health data stays in memory.
let routeModalFactory=null;
let routeFrames=[],routeIndex=0,routeSeq=0,routePending=false,routeRestoring=false,routeSession='';
function routeBase(){return location.pathname+location.search}
function routeState(){const x=window.history?.state;return x?.healthyRoute===2&&x.session===routeSession?x:null}
function routeWrite(i,push=false){
 if(!window.history)return;const f=routeFrames[i];if(!f)return;
 const page=routeFrames.slice(0,i+1).reverse().find(x=>x.kind==='page');
 const path=page.view==='module'?'module/'+encodeURIComponent(page.moduleId):page.view;
 const url=routeBase()+(i?'#'+path+'/'+(f.kind==='modal'?'dialog/':'page/')+f.id:'');
 window.history[push?'pushState':'replaceState']({healthyRoute:2,session:routeSession,depth:i,id:f.id},'',url);
}
function routeInit(){
 routeSession=uid();routeSeq=0;routePending=false;routeIndex=0;
 routeFrames=[{kind:'page',view:'home',moduleId:'bp',id:routeSeq}];routeWrite(0);
}
function topRoute(){return routeFrames[routeIndex]}
function syncRoute(){
 if(!window.history||routePending)return;let current=routeState(),have=current?.depth??0;
 if(have>routeIndex){routePending=true;window.history.go(routeIndex-have);return}
 for(let i=have+1;i<=routeIndex;i++)routeWrite(i,true);
 if(routeState()?.id!==topRoute()?.id)routeWrite(routeIndex);
}
function pushRoute(f){
 routeFrames.splice(routeIndex+1);f.id=++routeSeq;routeFrames.push(f);routeIndex++;syncRoute();
}
function hideModal(){if(dialog.open)dialog.close();if(modal.dataset.trendPrivate==='true'){modal.replaceChildren();delete modal.dataset.trendPrivate;}modalDirty=false;activeForm=null}
function drawModal(title,body){
 modal.innerHTML='<div class="modal-title"><button class="iconbtn" data-act="close" aria-label="返回上一頁" title="返回上一頁">‹</button><h2>'+esc(title)+'</h2><button class="iconbtn" data-act="close" aria-label="關閉">×</button></div>'+body;
 modalDirty=false;activeForm=null;if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
}
function showRoute(i){
 const f=routeFrames[i];if(!f)return;
 const page=routeFrames.slice(0,i+1).reverse().find(x=>x.kind==='page');view=page.view;moduleId=page.moduleId||'bp';render();
 if(f.kind==='page'){hideModal();window.scrollTo({top:f.view==='home'&&routeIndex===0?0:f.scroll||0,behavior:'instant'});return}
 routeRestoring=true;
 try{if(f.redraw)f.redraw();else drawModal(f.title,f.body)}finally{routeRestoring=false}
 dialog.scrollTop=f.scroll||0;
}
function canLeave(){return !dialog.open||!modalDirty||confirm('尚未儲存，確定離開？')}
function rememberScroll(){const f=topRoute();if(f?.kind==='modal'&&dialog.open)f.scroll=dialog.scrollTop||0;else if(f?.kind==='page')f.scroll=window.scrollY||0}
function backRoute(force=false){
 if(!force&&!canLeave())return false;if(routeIndex===0)return false;
 routeIndex--;routeFrames.splice(routeIndex+1);showRoute(routeIndex);syncRoute();return true;
}
function homeRoute(force=false){
 if(!force&&!canLeave())return false;routeIndex=0;routeFrames.splice(1);showRoute(0);syncRoute();return true;
}
function handleBack(e){
 if(!booted)return;
 if(routePending){routePending=false;syncRoute();return}
 const dest=routeState();if(!dest){if(routeIndex>0&&canLeave())homeRoute(true);return}
 // Forward to a discarded form is not allowed to resurrect outdated data.
 if(dest.depth>routeIndex||routeFrames[dest.depth]?.id!==dest.id){routePending=true;window.history.go(routeIndex-dest.depth||-1);return}
 if(dest.depth===routeIndex)return;
 if(!canLeave()){routePending=true;window.history.go(routeIndex-dest.depth);return}
 routeIndex=dest.depth;routeFrames.splice(routeIndex+1);showRoute(routeIndex);
}
function go(v){
 if(v==='home'){homeRoute();return}
 if(!canLeave())return;
 const f=topRoute();if(f?.kind==='page'&&f.view===v&&(v!=='module'||f.moduleId===moduleId)){render();return}
 rememberScroll();pushRoute({kind:'page',view:v,moduleId});showRoute(routeIndex);
}
function field(label,name,value='',type='text',extra=''){return '<div class="field"><label for="'+attr(name)+'">'+esc(label)+'</label><input id="'+attr(name)+'" name="'+attr(name)+'" type="'+type+'" value="'+attr(value??'')+'" '+(type==='text'?'maxlength="500" ':'')+extra+'></div>'}
function area(label,name,value='',placeholder=''){return '<div class="field wide"><label for="'+attr(name)+'">'+esc(label)+'</label><textarea id="'+attr(name)+'" name="'+attr(name)+'" maxlength="12000" placeholder="'+attr(placeholder)+'">'+esc(value)+'</textarea></div>'}
function sel(label,name,options,value){return '<div class="field"><label for="'+name+'">'+esc(label)+'</label><select id="'+name+'" name="'+name+'">'+options.map(([v,n])=>'<option value="'+attr(v)+'" '+(v===value?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></div>'}
function withModalFactory(factory,fn){const prior=routeModalFactory;routeModalFactory=factory;try{return fn()}finally{routeModalFactory=prior}}
function open(title,body,redraw=null,key=title){
 redraw=redraw||routeModalFactory;const f=topRoute();
 if(routeRestoring||(f?.kind==='modal'&&f.key===key)){
  if(f?.kind==='modal')Object.assign(f,{title,body,redraw:redraw||f.redraw,key});
  drawModal(title,body);return;
 }
 rememberScroll();pushRoute({kind:'modal',title,body,redraw,key,scroll:0});drawModal(title,body);
}
function close(force=false){if(!dialog.open)return true;return backRoute(force)}
function formActions(label='儲存'){return '<div class="form-actions">'+btn('取消','close','','btn ghost')+'<button type="submit" class="btn">'+label+'</button></div>'}
function picker(...args){return withModalFactory(()=>picker(...args),()=>render_picker(...args))}
function render_picker(all=false){let s=S(),mods=MODULES.filter(m=>m.id!=='profile'&&(all||!s.hidden.includes(m.id)));open('新增健康紀錄','<div class="tile-grid">'+mods.map(m=>'<button class="tile tone'+m.tone+'" data-act="add" data-id="'+m.id+'"><strong>'+m.name+'</strong>'+img(m.icon)+'</button>').join('')+'<button class="tile tone1" data-act="add" data-id="vaccine"><strong>疫苗接種</strong>'+img('profile')+'</button></div>'+(all?'':btn('更多紀錄項目','picker-all','','btn ghost full')),null,all?'picker-all':'picker-common')}
function moreModules(...args){return withModalFactory(()=>moreModules(...args),()=>render_moreModules(...args))}
function render_moreModules(){let s=S();open('更多功能','<div class="tile-grid">'+MODULES.filter(m=>s.hidden.includes(m.id)).map(tile).join('')+'</div>'+btn('管理首頁顯示','appearance','','btn full')+(MODULES.some(m=>s.hidden.includes(m.id))?'':'<p class="muted">所有功能已顯示在首頁。</p>'))}
let formAttachments=[],formNewAttachments=[],bpRowCount=0,labRowCount=0,formRecord=null,attachmentBusy=false;
function bpRow(r={}){let i=bpRowCount++;return '<div class="panel bp-row" style="padding:11px;margin-bottom:8px"><div class="row between"><small>第 '+(i+1)+' 筆</small><button type="button" class="link remove-row">移除</button></div><div class="form-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:7px">'+BP.map(([k,n,u])=>field(n+' '+u,k+'-'+i,r[k]??'','number','min="0" step="1" max="999" inputmode="numeric" data-bp="'+k+'"')).join('')+'</div></div>'}
function labRow(t={}){let i=labRowCount++;return '<div class="panel lab-row" style="padding:11px;margin-bottom:8px"><div class="row between"><small>檢查項目</small><button type="button" class="link remove-row">移除</button></div><div class="form-grid">'+field('名稱','lab-name-'+i,t.name||'','text','list="lab-names" maxlength="100" data-lab="name"')+field('數值／結果','lab-value-'+i,t.value??'','text','maxlength="100" data-lab="value"')+field('單位','lab-unit-'+i,t.unit||'','text','maxlength="40" data-lab="unit"')+field('報告參考區間','lab-range-'+i,t.range||'','text','maxlength="100" data-lab="range"')+'</div></div>'}
function attachmentsHtml(){return '<div class="wide field"><span>附件（選填）</span><input id="attachments" type="file" accept="image/*,application/pdf" multiple aria-label="新增照片或 PDF"><small>照片自動壓縮；PDF 每份上限 5 MB。</small><div id="attachment-list"></div></div>'}
function showAttachments(){let container=$('#attachment-list');if(!container)return;container.innerHTML=formAttachments.map((a,i)=>'<div class="attachment">'+(a.mime==='image/jpeg'&&attachmentData(store,a)?'<img src="'+attr(attachmentData(store,a))+'" alt="">':'<span>▤</span>')+'<button type="button" data-act="attachment-open" data-id="'+i+'">'+esc(a.name)+'</button>'+btn('移除','attachment-remove',String(i),'link')+'</div>').join('')+formNewAttachments.map((a,i)=>'<div class="attachment"><span>▤</span><span style="flex:1">'+esc(a.meta.name)+'</span>'+btn('移除','attachment-new-remove',String(i),'link')+'</div>').join('')}
function openRecord(type,r=null,cat=''){if(!store.selected){toast('請先建立成員');return}let m=mod(type),s=S(),v=r?.values||{},measureTime=r?.time??localTime();bpRowCount=labRowCount=0;let body='<form id="record-form" data-type="'+type+'"><div class="form-grid">'+field('紀錄日期','date',r?.date||chosenDate&&calendarMode&&view==='history'&&chosenDate||localDate(),'date','required')+field('時間（選填）','time',measureTime,'time');
 if(type==='bp')body+='<div class="wide"><div class="row between"><h3>同次測量</h3>'+btn('＋ 多量一次','bp-row','','link')+'</div><div id="bp-rows">'+(r?.readings?.length?r.readings:[{}]).map(bpRow).join('')+'</div><small id="bp-average">輸入後自動計算平均值。</small></div>'+sel('時段（自動帶入）','period',[['','自動／未填時間'],['凌晨','凌晨'],['早晨','早晨'],['午間','午間／下午'],['晚上','晚上']],r?.period||bpPeriodFor(measureTime))+field('測量設備','device',r?.device||'')+area('備註','note',r?.note||'');
 if(type==='body'){let meta=bodyMeta().filter(([k])=>!DERIVED.some(d=>d[0]===k)),common=s.bodyCommon||DEFAULTS.bodyCommon,fieldFor=([k,n,u])=>field(n+(u?'（'+u+'）':''),'body-'+k,v[k]??'','number','step="any" min="0" '+(u==='%'?'max="100" ':'')+'inputmode="decimal" data-body="'+attr(k)+'"');body+=meta.filter(([k])=>common.includes(k)||v[k]!=null).map(fieldFor).join('')+'<details class="wide"><summary>更多測量項目</summary><div class="form-grid" style="margin-top:10px">'+meta.filter(([k])=>!common.includes(k)&&v[k]==null).map(fieldFor).join('')+'</div></details><div class="wide notice" id="body-calculated">BMI、體脂肪重量、瘦體重及腰臀比將依完整資料自動計算。</div>'+field('測量設備','device',r?.device||'')+area('備註','note',r?.note||'')}
 if(type==='lab')body+='<div class="wide"><div class="row between"><h3>檢查數值</h3>'+btn('＋ 項目','lab-row','','link')+'</div><datalist id="lab-names">'+[...LABS,...(s.labCustom||[]).map(x=>[x.name,x.unit])].map(([n])=>'<option value="'+attr(n)+'">').join('')+'</datalist><div id="lab-rows">'+(r?.tests?.length?r.tests:[{}]).map(labRow).join('')+'</div><small>也可只上傳報告，不填數值。參考區間依原報告填寫。</small></div>'+field('院所／檢查名稱','hospital',r?.hospital||'')+area('備註','note',r?.note||'');
 if(type==='talk')body+='<div class="wide field"><span>分類（可複選）</span><div class="chips" id="talk-cats">'+[...s.categories.filter(c=>!c.hidden),...(r?.category||[]).filter(x=>!s.categories.some(c=>c.name===x&&!c.hidden)).map(name=>({name,icon:'other'}))].map(c=>'<label class="pill check">'+img(c.icon,'cat-icon')+'<input type="checkbox" name="talkcat" value="'+attr(c.name)+'" '+((r?.category||[cat]).includes(c.name)?'checked':'')+'>'+esc(c.name)+'</label>').join('')+'</div></div>'+area('想說的話','text',r?.text||'','今天身體有什麼話想說？');
 if(type==='visit')body+=field('醫院／診所','hospital',r?.hospital||'')+field('科別','department',r?.department||'')+field('醫師（選填）','doctor',r?.doctor||'')+field('下次回診日','next',r?.next||'','date')+area('看診紀錄','note',r?.note||'');
 if(type==='med')body+=field('藥品名稱','drug',r?.drug||'','text','required')+field('單次劑量（依處方）','dose',r?.dose||'')+field('服用頻率（依處方）','frequency',r?.frequency||'')+field('結束日期','end',r?.end||'','date')+sel('狀態','status',[['使用中','使用中'],['已結束','已結束']],r?.status||'使用中')+field('提醒時間（選填）','reminder',r?.reminder||'','time')+area('備註','note',r?.note||'');
 if(type==='cycle')body+=field('結束日期（可稍後補登）','end',r?.end||'','date')+area('身體感受與備註','note',r?.note||'');
 if(type==='vaccine')body+=field('疫苗名稱','title',r?.title||'','text','required')+field('品牌／劑次','brand',r?.brand||'')+field('接種院所','location',r?.location||'')+area('備註','note',r?.note||'');
 if(EXTRA_IDS.includes(type)){
  body+=EXTRA_FIELDS[type].map(([k,n,u,kind,min,max])=>kind==='stage'?sel(n,k,STAGES.map(x=>[x,x]),r?.[k]||'未指定'):field(n+(u?'（'+u+'）':''),k,r?.[k]??'',kind==='integer'?'number':kind==='number'?'number':kind,kind==='number'||kind==='integer'?'step="'+(kind==='integer'?'1':'any')+'" inputmode="decimal" '+(min!==undefined?'min="'+min+'" ':'')+(max!==undefined?'max="'+max+'" ':''):'')).join('')+area('備註', 'note',r?.note||'');
  if(type==='sleep')body+='<div class="wide notice" id="sleep-calc">起訖跨午夜時會自動計算間隔；實際睡眠時數可自行填寫。</div>';
  if(type==='prescription')body+='<div class="wide notice" id="prescription-calc">填寫總次數及已領次數後，自動計算剩餘次數。</div>';
 }
 if(type==='bp'||type==='body')body+='<div class="wide">'+btn('從測量截圖辨識文字（需網路）','ocr','','btn ghost full')+'<small>在裝置中辨識，先預覽文字再確認數值；不會自動儲存。</small><div id="ocr-result"></div></div>';
 body+='<div class="wide">'+btn('語音輸入備註','voice','','btn ghost full')+'</div>'+attachmentsHtml()+'</div>'+formActions()+'</form>';open((r?'編輯':'新增')+m.name,body);formRecord=r;formAttachments=clone(r?.attachments||[]);formNewAttachments=[];activeForm='record';if(type==='bp'){const period=$('#period');if(period)period.dataset.autoClock=measureTime}showAttachments();calcForm();if(type==='cycle')$('#record-form label[for=date]').textContent='開始日期';dialog.scrollTop=0}
function syncBPPeriod(target){let form=$('#record-form');if(form?.dataset.type!=='bp'||target?.id!=='time'||target!==form.elements.namedItem('time'))return;let period=form.elements.namedItem('period');if(period&&period.dataset.autoClock!==target.value){period.value=bpPeriodFor(target.value);period.dataset.autoClock=target.value}}
function formValue(name){return $('#record-form')?.elements.namedItem(name)?.value??''}
function formBodyValues(){let v={};for(let input of modal.querySelectorAll('[data-body]')){let n=number(input.value);if(n!==null)v[input.dataset.body]=n}return v}
function heightFor(date,time='23:59'){let r=R('body').find(x=>(x.date+'T'+(x.time||''))<=(date+'T'+(time||'23:59'))&&number(x.values?.height)>0&&x.id!==formRecord?.id);return r?.values?.height??null}
function calcForm(){let form=$('#record-form');if(!form)return;
 if(form.dataset.type==='sleep'&&$('#sleep-calc')){let x=sleepDuration(formValue('sleepStart'),formValue('sleepEnd'));$('#sleep-calc').textContent=x===null?'可填起訖時間或直接填實際睡眠時數。':'起訖間隔 '+x+' 小時（實際睡眠時數選填，填寫後以實際值為準）'}
 if(form.dataset.type==='prescription'&&$('#prescription-calc')){let a=number(formValue('totalFills')),b=number(formValue('usedFills'));$('#prescription-calc').textContent=a!==null&&b!==null?(a>=b?'剩餘 '+(a-b)+' 次':'已領次數不可超過總次數'):'填寫總次數及已領次數後，自動計算剩餘次數。'}
if(form.dataset.type==='bp'){let rows=[...modal.querySelectorAll('.bp-row')].map(row=>Object.fromEntries([...row.querySelectorAll('[data-bp]')].map(i=>[i.dataset.bp,number(i.value)]).filter(([k,v])=>v!==null)));let v=avgBP(rows);if($('#bp-average'))$('#bp-average').textContent=Object.keys(v).length?'平均：'+(v.sys??'—')+' / '+(v.dia??'—')+' mmHg'+(v.pulse!=null?' · 脈搏 '+v.pulse:''):'輸入後自動計算平均值。'}if(form.dataset.type==='body'){let v=derivedBody(formBodyValues(),formRecord?.date===formValue('date')&&formRecord?.time===formValue('time')?formRecord.heightAtRecord??heightFor(formValue('date'),formValue('time')):heightFor(formValue('date'),formValue('time')));$('#body-calculated').textContent=Object.keys(v).length?DERIVED.filter(([k])=>v[k]!=null).map(([k,n,u])=>n+' '+v[k]+' '+u).join(' · '):'資料完整時，自動計算 BMI、體脂肪重量、瘦體重及腰臀比。'}}
async function saveRecord(e){e.preventDefault();if(attachmentBusy){toast('附件仍在處理中');return}const type=e.target.dataset.type,date=formValue('date');if(!validDate(date)){toast('請確認日期');return}const r={kind:'record',type,profileId:formRecord?.profileId||store.selected,date,time:formValue('time')};let v=name=>formValue(name).trim();let keys={bp:['period','device','note'],body:['device','note'],lab:['hospital','note'],talk:['text'],visit:['hospital','department','doctor','next','note'],med:['drug','dose','frequency','end','status','reminder','note'],cycle:['end','note'],vaccine:['title','brand','location','note']}[type]||[];for(let k of keys){if(v(k))r[k]=v(k)}
 if(EXTRA_IDS.includes(type)){try{Object.assign(r,validateExtra(type,Object.fromEntries([...EXTRA_FIELDS[type].map(([k])=>[k,v(k)]),['note',v('note')]]),!!(formAttachments.length||formNewAttachments.length)))}catch(err){toast(err.message);return}}
 if(type==='bp'){if(!r.period&&bpPeriodFor(r.time))r.period=bpPeriodFor(r.time);r.readings=[...modal.querySelectorAll('.bp-row')].map(row=>Object.fromEntries([...row.querySelectorAll('[data-bp]')].map(i=>[i.dataset.bp,number(i.value)]).filter(([k,n])=>n!==null))).filter(row=>Object.keys(row).length);if(!r.readings.length){toast('至少輸入一個血壓或脈搏數值');return}if(r.readings.some(row=>Object.values(row).some(n=>n<=0))){toast('血壓或脈搏必須大於零');return}}
 if(type==='body'){r.values=formBodyValues();if(!Object.keys(r.values).length){toast('至少輸入一個測量數值');return}if(['height','weight'].some(k=>r.values[k]!==undefined&&r.values[k]<=0)){toast('身高、體重必須大於零');return}let ht=r.values.height??(formRecord?.date===date&&formRecord?.time===r.time?formRecord.heightAtRecord??heightFor(date,r.time):heightFor(date,r.time));if(ht>0)r.heightAtRecord=ht}
 if(type==='lab'){r.tests=[...modal.querySelectorAll('.lab-row')].map(row=>Object.fromEntries([...row.querySelectorAll('[data-lab]')].map(i=>[i.dataset.lab,i.value.trim()]))).filter(row=>row.name||row.value||row.unit||row.range);if(r.tests.some(t=>!t.name||!t.value)){toast('檢查項目需填名稱與結果');return}if(!r.tests.length&&!r.note&&!formAttachments.length&&!formNewAttachments.length){toast('請輸入檢查結果、備註或附件');return}}
 if(type==='talk'){r.category=[...modal.querySelectorAll('input[name=talkcat]:checked')].map(x=>x.value);if(!r.category.length||(!r.text&&!formAttachments.length&&!formNewAttachments.length)){toast('請選分類並輸入想說的話或附件');return}}
 if(type==='visit'&&!r.hospital&&!r.note&&!formAttachments.length&&!formNewAttachments.length){toast('請至少輸入院所、紀錄內容或附件');return}
 if((r.end&&(!validDate(r.end)||r.end<r.date))||(r.next&&(!validDate(r.next)||r.next<r.date))){toast('結束或回診日期不能早於紀錄日期');return}
 let deleted=(formRecord?.attachments||[]).filter(a=>!formAttachments.some(x=>x.id===a.id));for(let a of deleted)deleteAttachment(store,a);r.attachments=[...formAttachments,...formNewAttachments.map(a=>putAttachment(store,a))];let id=formRecord?.id||'record-'+uid();edit(id,r);
 if(type==='med'||type==='visit'||type==='prescription'){let s=S(),rid='record-reminder-'+id,sr=s.reminders.filter(x=>x.id!==rid);if(type==='prescription'&&r.next)sr.push({id:rid,profileId:r.profileId,title:'領藥：'+r.prescriptionName,date:r.next,time:'09:00',repeat:'once',enabled:true});if(type==='visit'&&r.next)sr.push({id:rid,profileId:r.profileId,title:'回診：'+(r.hospital||r.department||'看診'),date:r.next,time:'09:00',repeat:'once',enabled:true});if(type==='med'&&r.reminder&&r.status!=='已結束')sr.push({id:rid,profileId:r.profileId,title:'用藥：'+r.drug,date:r.date,time:r.reminder,end:r.end||'',repeat:'daily',enabled:true});let previous=s.reminders.find(x=>x.id===rid),updated=sr.find(x=>x.id===rid);if(previous&&updated){updated.calendarSync=!!previous.calendarSync;updated.calendarGeneration=previous.calendarGeneration||''}if(previous&&updated&&previous.date===updated.date&&previous.time===updated.time&&previous.title===updated.title){if(previous.doneDate)updated.doneDate=previous.doneDate;updated.enabled=previous.enabled!==false}s.reminders=sr;edit('settings',{...s,kind:'settings'})}
 close(true);await commit()}
function attachmentDownload(a){let data=attachmentData(store,a);if(!data){toast('附件尚未完整同步');return}let base64=data.split(',')[1],bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));download(new Blob([bytes],{type:a.mime}),a.name)}
function detail(record,readOnly=false){if(!record)return;const id=record.id,owner=account,member=store.selected;const render=()=>{const r=getRec(id);if(r&&(!readOnly||(owner===account&&member===store.selected&&r.profileId===member)))withModalFactory(render,()=>render_detail(r,readOnly));else drawModal('紀錄已移除','<p>此紀錄已不存在。</p>')};return render()}
function render_detail(r,readOnly=false){if(!r)return;if(readOnly)modal.dataset.trendPrivate='true';let m=mod(r.type),lines=[],kvs=valuesOf(r);if(r.type==='bp'){if(bpPeriodLabel(r))lines.push(['時段',bpPeriodLabel(r)]);for(let [i,b]of(r.readings||[]).entries())lines.push(['第 '+(i+1)+' 筆',[b.sys??'—',b.dia??'—'].join(' / ')+' mmHg'+(b.pulse!=null?' · '+b.pulse+' bpm':'')]);lines.push(['平均',desc(r)])}else if(EXTRA_IDS.includes(r.type)){for(let[k,n,u]of EXTRA_FIELDS[r.type])if(r[k]!==undefined&&r[k]!==null&&r[k]!=='')lines.push([n,String(r[k])+(u?' '+u:'')]);if(r.type==='sleep'&&r.sleepHours===undefined&&kvs.sleepHours!==undefined)lines.push(['起訖間隔',kvs.sleepHours+' 小時']);if(r.type==='prescription'&&kvs.remainingFills!==undefined)lines.push(['剩餘次數',kvs.remainingFills+' 次'])}else if(r.type==='body'){for(let [k,n,u] of bodyMeta())if(kvs[k]!=null)lines.push([n,kvs[k]+' '+u]);if(r.device)lines.push(['測量設備',r.device])}else if(r.type==='lab'){for(let t of r.tests||[])lines.push([t.name,t.value+' '+t.unit+(t.range?'（報告參考：'+t.range+'）':'')]);if(r.hospital)lines.push(['院所',r.hospital])}else{let fields={talk:[['category','分類'],['text','想說的話']],visit:[['hospital','醫院／診所'],['department','科別'],['doctor','醫師'],['next','回診日期']],med:[['drug','藥名'],['dose','劑量'],['frequency','頻率'],['end','結束日期'],['status','狀態'],['reminder','提醒時間']],cycle:[['end','結束日期']],vaccine:[['title','疫苗名稱'],['brand','品牌／劑次'],['location','接種院所']]}[r.type]||[];for(let[k,l]of fields)if(r[k])lines.push([l,Array.isArray(r[k])?r[k].join('、'):['end','next'].includes(k)?fmt(r[k]):r[k]])}if(r.note)lines.push(['備註',r.note]);open(m.name,'<div class="row">'+img(m.icon,'thumb')+'<div><h3>'+fmt(r.date)+' '+esc(r.time||'')+'</h3><small>'+esc(current()?.name||'')+'</small></div></div><div style="margin-top:10px">'+lines.map(([n,v])=>'<div class="setting-row"><small>'+esc(n)+'</small><span class="private list-summary">'+esc(v)+'</span></div>').join('')+'</div>'+(r.attachments||[]).map((a,i)=>'<div class="attachment">'+(a.mime==='image/jpeg'&&attachmentData(store,a)?'<img src="'+attr(attachmentData(store,a))+'" alt="">':'<span>▤</span>')+btn(a.name,'detail-attachment',r.id+'|'+i,'link')+'</div>').join('')+(readOnly?'':'<div class="form-actions">'+btn('刪除','record-delete',r.id,'btn danger')+btn('編輯','record-edit',r.id,'btn')+'</div>'))}
function profileForm(id){let p=P().find(q=>q.id===id)||initialProfile();if(!id)p.name='';open(id?'編輯健康檔案':'新增家庭成員','<form id="profile-form" data-id="'+attr(id||'')+'"><div class="form-grid">'+field('名稱／暱稱','name',p.name,'text','required maxlength="50"')+field('出生日期','birth',p.birth,'date')+sel('生理性別','sex',[['','不填寫'],['女','女'],['男','男'],['其他','其他']],p.sex)+sel('血型','blood',[['','未知／不填寫'],['A','A'],['B','B'],['O','O'],['AB','AB'],['其他','其他']],p.blood)+area('藥物過敏','allergyDrug',p.allergyDrug)+area('食物過敏','allergyFood',p.allergyFood)+area('其他過敏','allergyOther',p.allergyOther)+area('過往病史','history',p.history)+area('手術史','surgery',p.surgery)+area('家族病史','familyHistory',p.familyHistory||'')+field('緊急聯絡人','emergencyName',p.emergencyName||'')+field('緊急聯絡電話','emergencyPhone',p.emergencyPhone||'')+area('其他備註','notes',p.notes)+'</div>'+formActions()+'</form>');activeForm='profile'}
async function saveProfile(e){e.preventDefault();let id=e.target.dataset.id||'profile-'+uid(),old=P().find(p=>p.id===id),data={kind:'profile',created:old?.created||Date.now()};for(let [k,v]of new FormData(e.target))data[k]=String(v).trim();if(!data.name){toast('請輸入名稱');return}edit(id,data);store.selected=id;close(true);await commit()}
function members(...args){return withModalFactory(()=>members(...args),()=>render_members(...args))}
function render_members(){open('家庭成員',P().map(p=>'<div class="setting-row"><div><strong>'+esc(p.name)+'</strong>'+(p.id===store.selected?'<small>目前使用</small>':'')+'</div><div class="action-line">'+btn('編輯','profile-edit',p.id)+btn('刪除','profile-delete',p.id,'btn danger')+'</div></div>').join('')+btn('＋ 新增成員','profile-edit','','btn full'))}
function focusRows(selected){
 const ordered=[...selected,...HOME_FOCUS_OPTIONS.map(x=>x.id).filter(id=>!selected.includes(id))];
 return ordered.map(id=>{const m=HOME_FOCUS_OPTIONS.find(x=>x.id===id);return '<div class="setting-row focus-row '+(selected.includes(id)?'chosen':'')+'" data-focus="'+id+'"><label class="check"><input type="checkbox" data-focus-visible="'+id+'" '+(selected.includes(id)?'checked':'')+'>'+img(m.icon,'cat-icon')+esc(m.name)+'</label><div class="focus-sort"><span class="focus-grip" title="拖曳排序" aria-hidden="true">⠿</span>'+btn('↑','focus-up',id,'iconbtn')+btn('↓','focus-down',id,'iconbtn')+'</div></div>'}).join('');
}
function updateFocusChoice(input){
 const row=input.closest('.focus-row'),box=row.parentElement;
 row.classList.toggle('chosen',input.checked);
 if(input.checked){const first=[...box.children].find(x=>!x.classList.contains('chosen'));box.insertBefore(row,first||null)}
 else box.append(row);
 modalDirty=true;
}
function moveFocus(el,direction){
 const row=el.closest('.focus-row'),other=direction<0?row.previousElementSibling:row.nextElementSibling;
 if(other?.classList.contains('chosen')&&row.classList.contains('chosen')){row.parentNode.insertBefore(direction<0?row:other,direction<0?other:row);modalDirty=true}
}
let focusDrag=null;
document.addEventListener('pointerdown',e=>{const handle=e.target.closest('.focus-grip');if(!handle)return;const row=handle.closest('.focus-row');if(!row?.classList.contains('chosen'))return;focusDrag={handle,row,pointer:e.pointerId};row.parentElement.setPointerCapture(e.pointerId);row.classList.add('dragging');e.preventDefault()});
document.addEventListener('pointermove',e=>{if(!focusDrag||e.pointerId!==focusDrag.pointer)return;const {row}=focusDrag;const other=document.elementFromPoint(e.clientX,e.clientY)?.closest('.focus-row.chosen');if(other&&other!==row&&other.parentNode===row.parentNode){const rect=other.getBoundingClientRect();row.parentNode.insertBefore(row,e.clientY<rect.top+rect.height/2?other:other.nextElementSibling);modalDirty=true}e.preventDefault()},{passive:false});
function endFocusDrag(e){if(!focusDrag||e.pointerId!==focusDrag.pointer)return;focusDrag.row.classList.remove('dragging');focusDrag=null}
document.addEventListener('pointerup',endFocusDrag);document.addEventListener('pointercancel',endFocusDrag);document.addEventListener('lostpointercapture',endFocusDrag);
function appearance(){let s=S();open('個人化外觀','<form id="appearance-form" data-profile="'+attr(store.selected||'')+'"><h3>首頁重點卡片</h3><small>目前成員：'+esc(current()?.name||'')+' · 可複選、排序；沒有紀錄就不顯示。</small><div id="focus-list">'+focusRows(homeFocusFor(s,store.selected))+'</div><details class="home-settings-group"><summary>主副標題與外觀</summary><div class="form-grid">'+field('主標題','title',s.title,'text','maxlength="30"')+field('副標題','subtitle',s.subtitle,'text','maxlength="60"')+'<label class="check"><input type="checkbox" name="hideTitle" '+(s.hideTitle?'checked':'')+'>隱藏主標題</label><label class="check"><input type="checkbox" name="hideSubtitle" '+(s.hideSubtitle?'checked':'')+'>隱藏副標題</label>'+sel('主題配色','theme',THEMES.map(t=>[t[0],t[1]]),s.theme)+sel('日期格式','dateStyle',[['roc','民國年月日'],['ad','西元年月日']],s.dateStyle)+'</div><div id="appearance-preview" class="hero" style="margin:12px 0"><div><h2>'+esc(s.title)+'</h2><small>'+esc(s.subtitle)+'</small></div>'+img('journal')+'</div></details><details class="home-settings-group"><summary>健康紀錄功能</summary><small>調整下方功能入口，與重點卡片分開設定。</small><div id="order-list">'+s.order.map(id=>MODULES.find(m=>m.id===id)).filter(Boolean).map(m=>'<div class="setting-row order-row" data-module="'+m.id+'"><label class="check"><input type="checkbox" data-visible="'+m.id+'" '+(!s.hidden.includes(m.id)?'checked':'')+'>'+m.name+'</label><div>'+btn('↑','order-up',m.id,'iconbtn')+btn('↓','order-down',m.id,'iconbtn')+'</div></div>').join('')+'</div></details>'+btn('恢復預設外觀','appearance-reset','','link')+formActions()+'</form>')}
async function saveAppearance(e){e.preventDefault();let d=new FormData(e.target),s=S();s.title=String(d.get('title')||DEFAULTS.title).trim()||DEFAULTS.title;s.subtitle=String(d.get('subtitle')||'');s.hideTitle=d.has('hideTitle');s.hideSubtitle=d.has('hideSubtitle');s.theme=d.get('theme');s.dateStyle=d.get('dateStyle');s.order=[...modal.querySelectorAll('.order-row')].map(x=>x.dataset.module);s.hidden=[...modal.querySelectorAll('[data-visible]')].filter(x=>!x.checked).map(x=>x.dataset.visible);let profile=e.target.dataset.profile;if(profile&&P().some(p=>p.id===profile))s.homeFocusByProfile={...s.homeFocusByProfile,[profile]:normalizeHomeFocus([...modal.querySelectorAll('[data-focus-visible]:checked')].map(x=>x.dataset.focusVisible))};edit('settings',{...s,kind:'settings'});close(true);await commit()}
function categories(){let s=S();open('身體有話說分類','<form id="category-form"><div id="category-rows">'+s.categories.map(c=>catRow(c)).join('')+'</div>'+btn('＋ 新增分類','category-add','','btn ghost full')+formActions()+'</form>')}
function catRow(c={name:'',icon:'other',hidden:false}){return '<div class="setting-row category-row" data-icon="'+attr(c.icon)+'" data-old="'+attr(c.name)+'">'+img(c.icon,'thumb')+'<input class="cat-name" aria-label="分類名稱" value="'+attr(c.name)+'" required maxlength="30"><label class="check"><input type="checkbox" class="cat-visible" '+(!c.hidden?'checked':'')+'>顯示</label><div>'+btn('↑','row-up','','iconbtn')+btn('↓','row-down','','iconbtn')+'</div></div>'}
async function saveCategories(e){e.preventDefault();let rows=[...modal.querySelectorAll('.category-row')],names=rows.map(x=>x.querySelector('.cat-name').value.trim());if(names.some(n=>!n)||new Set(names).size!==names.length){toast('分類名稱不可空白或重複');return}let s=S();s.categories=rows.map((x,i)=>({name:names[i],icon:x.dataset.icon,hidden:!x.querySelector('.cat-visible').checked}));let renames=Object.fromEntries(rows.filter(x=>x.dataset.old).map((x,i)=>[x.dataset.old,x.querySelector('.cat-name').value.trim()]));for(let r of itemsOf(store,'record').filter(r=>r.type==='talk')){let next=(r.category||[]).map(c=>renames[c]??c);if(JSON.stringify(next)!==JSON.stringify(r.category)){let {id,modified,...payload}=r;edit(id,{...payload,category:[...new Set(next)]})}}edit('settings',{...s,kind:'settings'});close(true);await commit()}
function bodySettings(){let s=S();open('身體測量項目','<form id="body-settings-form"><small>常用項目會顯示在新增畫面；其他項目收在更多測量項目。隱藏不會刪除資料。</small><div id="body-setting-rows">'+bodyMeta().map(([id,name,unit])=>'<div class="setting-row" data-body-setting="'+attr(id)+'"><span>'+esc(name)+(unit?'（'+esc(unit)+'）':'')+'</span><div class="row">'+(!DERIVED.some(x=>x[0]===id)?'<label class="check"><input type="checkbox" class="body-common" '+(s.bodyCommon.includes(id)?'checked':'')+'>常用</label>':'')+'<label class="check"><input type="checkbox" class="body-show" '+(!s.bodyHidden.includes(id)?'checked':'')+'>顯示</label></div></div>').join('')+'</div><h3 style="margin:12px 0">自訂項目</h3><div id="custom-body-rows">'+(s.bodyCustom||[]).map(c=>customRow(c)).join('')+'</div>'+btn('＋ 新增自訂項目','body-custom-add','','btn ghost full')+formActions()+'</form>')}
function customRow(c={id:'custom-'+uid(),name:'',unit:''}){return '<div class="row custom-body-row" data-id="'+attr(c.id)+'" style="margin-top:8px"><input aria-label="自訂名稱" class="custom-name" required value="'+attr(c.name)+'" placeholder="名稱" maxlength="40"><input aria-label="單位" class="custom-unit" value="'+attr(c.unit)+'" placeholder="單位" maxlength="20">'+btn('移除','custom-remove','','link')+'</div>'}
async function saveBodySettings(e){e.preventDefault();let s=S(),old=s.bodyCustom||[],next=[...modal.querySelectorAll('.custom-body-row')].map(r=>({id:r.dataset.id,name:r.querySelector('.custom-name').value.trim(),unit:r.querySelector('.custom-unit').value.trim()}));if(next.some(x=>!x.name)||new Set(next.map(x=>x.name)).size!==next.length){toast('自訂名稱不可空白或重複');return}if(old.some(x=>next.some(y=>y.id===x.id&&y.unit!==x.unit)&&itemsOf(store,'record').some(r=>r.type==='body'&&r.values?.[x.id]!=null))){toast('已有紀錄的項目不能更改單位，請另建項目');return}if(old.some(x=>!next.some(y=>y.id===x.id)&&itemsOf(store,'record').some(r=>r.type==='body'&&r.values?.[x.id]!=null))){toast('有歷史紀錄的自訂項目請使用隱藏，不可移除');return}s.bodyCustom=next;s.bodyCommon=[...modal.querySelectorAll('[data-body-setting]')].filter(x=>x.querySelector('.body-common')?.checked).map(x=>x.dataset.bodySetting);s.bodyHidden=[...modal.querySelectorAll('[data-body-setting]')].filter(x=>!x.querySelector('.body-show').checked).map(x=>x.dataset.bodySetting);edit('settings',{...s,kind:'settings'});close(true);await commit()}
function labSettings(){let s=S();open('健檢項目管理','<form id="lab-settings-form"><small>可在新增健檢時直接輸入任意項目；這裡保存常用的自訂名稱及單位。</small><div id="lab-custom-rows">'+(s.labCustom||[]).map(c=>customRow({...c,id:c.id||'lab-'+uid()})).join('')+'</div>'+btn('＋ 新增常用檢查','lab-custom-add','','btn ghost full')+formActions()+'</form>')}
async function saveLabSettings(e){e.preventDefault();let s=S(),next=[...modal.querySelectorAll('.custom-body-row')].map(r=>({id:r.dataset.id,name:r.querySelector('.custom-name').value.trim(),unit:r.querySelector('.custom-unit').value.trim()}));if(next.some(c=>!c.name)){toast('請填入項目名稱');return}s.labCustom=next;edit('settings',{...s,kind:'settings'});close(true);await commit()}
let calendarNotified=new Set(),calendarSession=null,calendarChoices=[],calendarMsg='',calendarTimer,calendarBusy=false,calendarFingerprint='',calendarController=null,calendarLastDesired='',calendarConnecting=false;
const calendarLink=()=>S().calendarLink||null;
function resetCalendarSession(){clearTimeout(calendarTimer);calendarController?.abort();calendarSession=null;calendarChoices=[];calendarFingerprint='';calendarLastDesired='';calendarMsg='';}
function calendarReady(){return !user||(readyRemote&&!Object.hasOwn(store.dirty,'settings')&&!Object.hasOwn(store.conflicts,'settings'))}
function desiredCalendarKey(){let s=S();return JSON.stringify([s.calendarLink,s.reminders.filter(r=>r.calendarSync).map(r=>[r.id,r.title,r.date,r.time,r.repeat,r.interval,r.end,r.enabled,r.calendarGeneration])])}
function calendarStatus(){let link=calendarLink();if(!link)return '尚未選擇 Google 行事曆';if(!calendarActive(calendarSession))return '需要重新連結 · 未同步的變更會保留';return calendarMsg||'已連結，可以同步'}
function repaintCalendar(){let n=$('#calendar-status');if(n)n.textContent=calendarStatus()}
function calendarPanel(){let link=calendarLink();return '<div class="panel" style="margin:10px 0"><strong>Google 行事曆</strong>'+(link?'<small>'+esc(link.calendarLabel)+'</small>':'')+'<small id="calendar-status">'+esc(calendarStatus())+'</small><div class="action-line">'+btn(link?'連動設定':'連結行事曆','calendar-settings')+'</div></div>'}
function calendarSettings(...args){return withModalFactory(()=>calendarSettings(...args),()=>render_calendarSettings(...args))}
function render_calendarSettings(){let link=calendarLink();open('Google 行事曆連動','<p>選擇現有的 Google 行事曆，不會另外建立一本。只同步有勾選的提醒，只調整健康人森自己建立的活動。</p>'+(link?'<div class="setting-row"><div><strong>'+esc(link.calendarLabel)+'</strong><small>'+esc(link.email||'')+'</small></div></div>':'')+'<div class="notice" id="calendar-status">'+esc(calendarStatus())+'</div><div class="action-line">'+btn(link?'重新連結':'Google 授權','calendar-connect','','btn')+(link?btn('立即同步','calendar-sync'):'')+'</div>'+(link?'<form id="calendar-link-form"><label class="check"><input type="checkbox" name="privateTitle" '+(link.privateTitle!==false?'checked':'')+'>行事曆只顯示「健康提醒」</label>'+formActions('保存隱私設定')+'</form>'+btn('解除連動並移除本 App 活動','calendar-unlink','','btn danger'):'')+'<small>授權為暫時性。重新開啟或授權過期，可能需要重新連結；已建立的活動仍由 Google 行事曆負責通知。行事曆內的編輯不會反寫本 App。</small>')}
async function calendarConnect(){
 if(calendarConnecting||calendarBusy)return;if(!navigator.onLine){toast('請先連線');return}if(!calendarReady()){toast('請先完成健康資料的雲端同步');return}
 calendarConnecting=true;const token=viewToken,key=account,originRoute=topRoute()?.id;try{
  const session=await authorizeCalendar();if(token!==viewToken||key!==account||originRoute!==topRoute()?.id)return;
  let link=calendarLink();if(link&&session.subject!==link.subject){toast('請選擇原本連結的 Google 帳號');return}
  calendarSession=session;calendarFingerprint='';calendarMsg='已重新連結';
  if(link){calendarSettings();scheduleCalendar(true);return}
  calendarChoices=await listCalendars(session);if(token!==viewToken||key!==account||originRoute!==topRoute()?.id)return;
  if(!calendarChoices.length){toast('沒有可管理的現有行事曆');return}
  open('選擇 Google 行事曆','<form id="calendar-link-form">'+sel('現有行事曆','calendarId',calendarChoices.map(c=>[c.id,c.summary+(c.primary?'（主要）':'')]),calendarChoices.find(c=>c.primary)?.id||calendarChoices[0].id)+'<label class="check"><input type="checkbox" name="privateTitle" checked>行事曆只顯示「健康提醒」</label>'+formActions('開始連動')+'</form>');
 }catch(e){calendarMsg='連結未完成';repaintCalendar();toast('行事曆連結失敗：'+(e.code||e.message))}finally{calendarConnecting=false}
}
async function saveCalendarLink(e){
 e.preventDefault();const d=new FormData(e.target),s=S();let link=s.calendarLink;if(!link&&!calendarActive(calendarSession)){toast('請先重新授權');return}
 if(!link){let c=calendarChoices.find(c=>c.id===d.get('calendarId'));if(!c)return;link={calendarId:c.id,calendarLabel:c.summary,subject:calendarSession.subject,email:calendarSession.email,linkKey:uid()}}
 s.calendarLink={...link,privateTitle:d.has('privateTitle')};edit('settings',{...s,kind:'settings'});calendarFingerprint='';if(topRoute()?.key==='選擇 Google 行事曆')close(true);else calendarSettings();await commit('已儲存行事曆設定');
}
function scheduleCalendar(force=false){
 clearTimeout(calendarTimer);let link=calendarLink();if(!link)return;
 let fingerprint=desiredCalendarKey(),changed=calendarLastDesired&&calendarLastDesired!==fingerprint;calendarLastDesired=fingerprint;
 if(!calendarActive(calendarSession)){if(changed||!calendarNotified.has(account)){calendarNotified.add(account);toast(changed?'提醒已儲存；請重新連結 Google 行事曆':'Google 行事曆需要重新連結')}repaintCalendar();return}
 if(!navigator.onLine||!calendarReady()||calendarBusy)return;
 if(force||calendarFingerprint!==fingerprint)calendarTimer=setTimeout(()=>syncCalendar(),800)
}
async function syncCalendar(){
 let link=calendarLink();if(!link||!calendarActive(calendarSession)||!calendarReady()||calendarBusy||!navigator.onLine)return;
 let token=viewToken,fingerprint=desiredCalendarKey(),session=calendarSession,controller=new AbortController();calendarController=controller;calendarBusy=true;calendarMsg='同步中…';repaintCalendar();
 try{let n=await reconcileCalendar(session,link,S().reminders,{signal:controller.signal});if(token!==viewToken)return;calendarFingerprint=fingerprint;calendarMsg='已同步 · '+new Date().toLocaleTimeString('zh-TW');repaintCalendar();if(n)toast('Google 行事曆已更新')}
 catch(e){if(token!==viewToken)return;if(e.status===401){calendarSession=null;calendarMsg='需要重新連結';toast('Google 行事曆授權已過期，請重新連結')}else{calendarMsg='尚未同步：'+e.message;toast('行事曆未同步，請稍後重試')}repaintCalendar()}
 finally{calendarBusy=false;calendarController=null;if(token!==viewToken||fingerprint!==desiredCalendarKey())scheduleCalendar()}
}
function checkCalendarExpiry(){if(calendarSession&&!calendarActive(calendarSession)){calendarSession=null;calendarMsg='授權已過期';repaintCalendar();if(calendarLink())toast('Google 行事曆授權已過期，請重新連結')}}
async function calendarUnlink(){
 let link=calendarLink();if(!link||calendarBusy)return;if(!calendarReady()||!calendarActive(calendarSession)||!navigator.onLine){toast('請先連結原 Google 帳號並完成雲端同步');return}
 if(!confirm('解除連動，並刪除健康人森建立在「'+link.calendarLabel+'」的活動？其他行事曆活動不會刪除，App 內提醒仍保留。'))return;
 clearTimeout(calendarTimer);calendarBusy=true;let token=viewToken,controller=new AbortController();calendarController=controller;
 try{await reconcileCalendar(calendarSession,link,[],{signal:controller.signal});if(token!==viewToken)return;let s=S();delete s.calendarLink;edit('settings',{...s,kind:'settings'});resetCalendarSession();close(true);await commit('已解除行事曆連動')}
 catch(e){if(token!==viewToken)return;if(e.status===401)calendarSession=null;toast('尚未解除連動：'+e.message);repaintCalendar()}
 finally{calendarBusy=false;calendarController=null}
}
function reminders(...args){return withModalFactory(()=>reminders(...args),()=>render_reminders(...args))}
function render_reminders(){let s=S(),rows=s.reminders.filter(r=>r.profileId===store.selected);open('提醒管理','<small>App 開啟時顯示到期提醒；連結 Google 行事曆後，可由行事曆在背景通知。</small>'+calendarPanel()+''+rows.map(r=>'<div class="setting-row"><div><strong>'+esc(r.title)+'</strong><small>'+fmt(r.date)+' '+esc(r.time)+' · '+({daily:'每日',weekly:'每週',monthly:'每月',yearly:'每年',once:'單次'}[r.repeat]||'單次')+(r.interval>1?'（每 '+r.interval+' 期）':'')+(r.enabled===false?' · 停用':'')+(r.calendarSync?' · Google 行事曆':'')+'</small></div><div class="action-line">'+btn('編輯','reminder-edit',r.id)+btn('行事曆','ics',r.id,'link')+btn('刪除','reminder-delete',r.id,'btn danger')+'</div></div>').join('')+btn('＋ 新增提醒','reminder-add','','btn full'))}
function reminderForm(id='',type=''){let r=S().reminders.find(a=>a.id===id)||{title:type?mod(type).name:'',date:localDate(),time:'09:00',repeat:'once',enabled:true};open(id?'編輯提醒':'新增提醒','<form id="reminder-form" data-id="'+attr(id)+'"><div class="form-grid">'+field('提醒名稱','title',r.title,'text','required maxlength="80"')+field('日期','date',r.date,'date','required')+field('時間','time',r.time,'time','required')+sel('頻率','repeat',[['once','單次'],['daily','每日'],['weekly','每週'],['monthly','每月'],['yearly','每年']],r.repeat)+field('間隔期數','interval',r.interval||1,'number','min="1" max="365" step="1" required')+field('結束日期（選填）','end',r.end||'','date')+'<label class="check"><input name="enabled" type="checkbox" '+(r.enabled!==false?'checked':'')+'>啟用提醒</label><label class="check"><input name="calendarSync" type="checkbox" '+(r.calendarSync?'checked':'')+'>同步至 Google 行事曆</label></div><small>未連結時先保留設定，連結後再同步。</small>'+formActions()+'</form>')}
async function saveReminder(e){e.preventDefault();let d=new FormData(e.target),s=S(),old=s.reminders.find(x=>x.id===e.target.dataset.id),r={id:old?.id||uid(),profileId:store.selected,title:String(d.get('title')).trim(),date:d.get('date'),time:d.get('time'),repeat:d.get('repeat'),interval:Number(d.get('interval')||1),end:d.get('end'),enabled:d.has('enabled'),calendarSync:d.has('calendarSync'),calendarGeneration:old?.calendarSync&&d.has('calendarSync')?old.calendarGeneration||'':uid()};if(!r.title||!Number.isInteger(r.interval)||r.interval<1||r.interval>365||!validDate(r.date)||r.end&&(!validDate(r.end)||r.end<r.date)){toast('請確認名稱與日期');return}if(old?.doneDate&&old.date===r.date&&old.time===r.time&&old.repeat===r.repeat&&(old.interval||1)===r.interval)r.doneDate=old.doneDate;s.reminders=[...s.reminders.filter(x=>x.id!==r.id),r];edit('settings',{...s,kind:'settings'});close(true);await commit()}
function ics(r){let safe=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;'),start=r.date.replaceAll('-','')+'T'+r.time.replace(':','')+'00',rule=calendarRule(r);download('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Healthy Life//ZH\r\nBEGIN:VEVENT\r\nUID:'+r.id+'@healthy-life\r\nDTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'')+'\r\nDTSTART;TZID=Asia/Taipei:'+start+'\r\nSUMMARY:'+safe(r.title)+'\r\n'+rule+'BEGIN:VALARM\r\nTRIGGER:PT0M\r\nACTION:DISPLAY\r\nDESCRIPTION:'+safe(r.title)+'\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n','健康人森提醒.ics','text/calendar;charset=utf-8')}
function visitRange(days){
 let t=new Date();t.setHours(12,0,0,0);let to=localDate(t);t.setDate(t.getDate()-days+1);return [localDate(t),to];
}
function visitTypes(){return [...MODULES.filter(m=>m.id!=='profile'&&!S().hidden.includes(m.id)),...(S().hidden.includes('profile')?[]:[{id:'vaccine',name:'疫苗接種'}])]}
const visitPresent=v=>typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&v.trim()!=='';
function visitRecordText(r,notes){
 const kv=(k,v,u='')=>visitPresent(v)?k+'：'+String(v)+(u?' '+u:''):'';
 let text=[];
 const add=(name,value,unit)=>text.push(kv(name,value,unit));
 if(EXTRA_IDS.includes(r.type))for(const [k,n,u] of EXTRA_FIELDS[r.type])add(n,r[k],u);
 else switch(r.type){
 case 'bp':{
   add('時段',bpPeriodLabel(r));
   const values=(r.readings||[]).filter(x=>x&&typeof x==='object');
   for(const [i,v] of (values.length?values:[valuesOf(r)]).entries()){
    const parts=[kv('收縮壓',v.sys,'mmHg'),kv('舒張壓',v.dia,'mmHg'),kv('脈搏',v.pulse,'bpm')].filter(Boolean);
    if(parts.length)text.push((values.length>1?'第 '+(i+1)+' 筆：':'')+parts.join('、'));
   }
   break;
 }
 case 'body':for(const [k,n,u] of bodyMeta().filter(([k])=>!S().bodyHidden.includes(k)))add(n,r.values?.[k],u);break;
 case 'lab':add('院所',r.hospital);for(const x of r.tests||[])add(x.name,x.value,x.unit);break;
 case 'med':add('藥品',r.drug);add('單次劑量',r.dose);add('頻率',r.frequency);add('狀態',r.status);add('結束日期',r.end?fmt(r.end):'');break;
 case 'talk':add('分類',Array.isArray(r.category)?r.category.join('、'):'');if(notes)add('症狀描述',r.text);break;
 case 'visit':add('院所',r.hospital);add('科別',r.department);add('下次回診',r.next?fmt(r.next):'');break;
 case 'cycle':add('結束日期',r.end?fmt(r.end):'');break;
 case 'vaccine':add('疫苗',r.title);add('品牌',r.brand);break;
 }
 if(notes)add('備註',r.note);
 return text.filter(Boolean).join('；')||'沒有可列印的欄位';
}
let visitPreviewToken=null;
function printDialog(){
 const [from,to]=visitRange(7);visitPreviewToken=null;
 open('回診前整理','<form id="print-form" class="visit-config"><p>先選日期與想提供的健康紀錄，再預覽。只使用目前成員的資料；姓名、附件、個人檔案不會放入摘要。</p>'+
 '<div class="chips">'+btn('最近 7 天','visit-range','7','pill')+btn('最近 30 天','visit-range','30','pill')+'</div>'+
 '<div class="form-grid">'+field('起始日期','from',from,'date','required max="'+to+'"')+field('結束日期','to',to,'date','required max="'+to+'"')+'</div>'+
 '<fieldset><legend>要提供的紀錄（自行勾選）</legend><div class="visit-options">'+visitTypes().map(m=>'<label class="check"><input type="checkbox" name="types" value="'+attr(m.id)+'">'+esc(m.name)+'</label>').join('')+'</div></fieldset>'+
 '<label class="check visit-note-opt"><input type="checkbox" name="notes">包含備註與症狀描述</label>'+
 '<div class="action-line">'+btn('預覽摘要','visit-preview','','btn')+btn('列印／儲存 PDF','visit-print','','btn ghost')+'</div>'+
 '<p id="visit-print-help" role="status">備註預設不包含。列印前請確認預覽，記錄較多會自動分頁。</p><section id="visit-screen-preview" aria-label="列印摘要預覽"></section></form>');
 document.querySelector('[data-act="visit-print"]').disabled=true;
}
function clearVisitPreview(){
 const f=$('#print-form');if(!f)return;
 visitPreviewToken=null;f.querySelector('[data-act="visit-print"]').disabled=true;
 $('#visit-screen-preview').replaceChildren();
 $('#visit-print-help').textContent='選擇已變更，請重新預覽再列印。';
}
function chooseVisitRange(days){
 const f=$('#print-form');if(!f)return;
 const [from,to]=visitRange(Number(days)===30?30:7);
 f.elements.from.value=from;f.elements.to.value=to;clearVisitPreview();
}
function visitPacket(f){
 const d=new FormData(f),from=d.get('from'),to=d.get('to'),types=new Set(d.getAll('types')),notes=d.has('notes');
 if(!validDate(from)||!validDate(to)||from>to||to>localDate()){toast('請確認起訖日期不晚於今天，且起日不晚於迄日。');return null;}
 const picked=visitTypes().filter(m=>types.has(m.id));
 if(!picked.length){toast('請先勾選至少一個要提供的項目。');return null;}
 const list=R().filter(r=>r.date>=from&&r.date<=to&&picked.some(m=>m.id===r.type));
 const body='<article class="visit-sheet"><h1>回診前整理</h1><p>期間：'+fmt(from)+' ～ '+fmt(to)+' · 共 '+list.length+' 筆</p>'+
 '<p>項目：'+picked.map(m=>esc(m.name)).join('、')+'<br>備註與症狀描述：'+(notes?'包含':'不含')+'</p>'+
 (list.length?'<table><thead><tr><th>日期／時間</th><th>類別</th><th>紀錄內容</th></tr></thead><tbody>'+list.map(r=>'<tr><td>'+esc(fmt(r.date))+(r.time?'<br>'+esc(r.time):'')+'</td><td>'+esc(mod(r.type).name)+'</td><td>'+esc(visitRecordText(r,notes))+'</td></tr>').join('')+'</tbody></table>':'<p>選擇的期間與項目沒有紀錄。</p>')+
 '<p>僅整理自行記錄的資料，不含醫療判斷。</p></article>';
 return {body,count:list.length,account,member:store.selected};
}
function previewVisit(){
 const f=$('#print-form');if(!f)return;
 const p=visitPacket(f);if(!p)return;
 visitPreviewToken=p;$('#visit-screen-preview').innerHTML=p.body;
 f.querySelector('[data-act="visit-print"]').disabled=!p.count;
 $('#visit-print-help').textContent=p.count?'已依目前勾選內容產生預覽。沒有上傳或傳送。':'此範圍暫無可列印的紀錄。';
 // Preview/selection is not persisted data, and requires no unsaved-form warning.
 modalDirty=false;
}
function printVisit(){
 const f=$('#print-form'),seen=visitPreviewToken;if(!f||!seen)return;
 const p=visitPacket(f);if(!p||!p.count)return;
 if(seen.account!==p.account||seen.member!==p.member||seen.body!==p.body){clearVisitPreview();toast('資料或選擇已變更，請重新預覽。');return;}
 const area=$('#print-area');area.innerHTML=p.body;const printNode=area.firstElementChild;
 const done=()=>{window.removeEventListener('afterprint',done);if(area.firstElementChild===printNode)area.replaceChildren();};
 window.addEventListener('afterprint',done);setTimeout(done,120000);window.print();
}
function conflictDialog(...args){return withModalFactory(()=>conflictDialog(...args),()=>render_conflictDialog(...args))}
function render_conflictDialog(){let ids=Object.keys(store.conflicts);open('處理同步衝突','<small>兩台裝置修改了同一筆資料。請確認要使用哪一份；建議先做 JSON 備份。</small>'+ids.map(id=>{let a=store.docs[id]?.payload,b=store.conflicts[id]?.payload;return '<div class="panel" style="margin-top:10px"><h3>'+esc(a?.kind==='record'?mod(a.type).name:a?.kind==='profile'?'成員檔案':id==='settings'?'設定':'附件')+'</h3><p class="list-summary"><small>本機：'+esc(a?.kind==='record'?desc(a):a?.name||a?.kind||'已刪除')+'</small></p><p class="list-summary"><small>雲端：'+esc(b?.kind==='record'?desc(b):b?.name||b?.kind||'已刪除')+'</small></p><div class="action-line">'+btn('保留本機','conflict-local',id,'btn')+btn('採用雲端','conflict-remote',id)+'</div></div>'}).join(''))}
async function guestCopy(){if(!user){toast('請先登入');return}const guest=await loadStore('guest');if(!confirm('複製尚未匯入的本機資料至目前 Google 帳號？已有同 ID 的資料不覆蓋。'))return;for(let[id,d]of Object.entries(guest.docs))if(!d.deleted&&!store.docs[id])touch(store,id,d.payload);ensureProfile(store);await commit('本機資料已複製，等待同步')}
async function readOcr(){if(!navigator.onLine){toast('首次載入辨識工具需要網路');return}if(!confirm('辨識工具會從 CDN 下載程式與語言模型，照片由裝置內處理。繼續？'))return;let inp=document.createElement('input');inp.type='file';inp.accept='image/*';inp.onchange=()=>{let f=inp.files[0],out=$('#ocr-result');if(!f||!out)return;out.textContent='正在下載辨識工具…';let frame=document.createElement('iframe');frame.hidden=true;frame.sandbox='allow-scripts';let job=uid();let listener,timeout;function cleanup(){clearTimeout(timeout);window.removeEventListener('message',listener);frame.remove()}listener=e=>{if(e.source!==frame.contentWindow||e.data?.job!==job)return;if(e.data.type==='progress'){if(out.isConnected)out.textContent='辨識中 '+Math.round(Math.max(0,Math.min(1,e.data.progress||0))*100)+'%'}else if(e.data.type==='done'){if(out.isConnected)out.innerHTML='<div class="field"><label>辨識結果（請對照原圖確認）</label><textarea id="ocr-text" rows="6">'+esc(String(e.data.text||'').slice(0,20000))+'</textarea>'+btn('嘗試帶入已辨識數字','ocr-apply','','btn secondary')+'<small>辨識可能有誤，不會自動儲存。</small></div>';cleanup()}else if(e.data.type==='error'){if(out.isConnected)out.textContent='辨識工具載入或辨識失敗，請手動輸入。';cleanup()}};window.addEventListener('message',listener);frame.onload=()=>frame.contentWindow.postMessage({job,file:f},'*');frame.src='./ocr.html';document.body.append(frame);timeout=setTimeout(()=>{if(out.isConnected)out.textContent='辨識逾時，請手動輸入。';cleanup()},180000)};inp.click()}
function applyOcr(){let text=$('#ocr-text')?.value||'',type=$('#record-form')?.dataset.type;let map=type==='bp'?{sys:'(?:SYS|收縮壓|高壓)',dia:'(?:DIA|舒張壓|低壓)',pulse:'(?:PUL|PULSE|脈搏|心率)'}:{height:'(?:身高|height)',weight:'(?:體重|weight)',fat:'(?:體脂率|body fat)',muscle:'(?:肌肉量|muscle)',bone:'(?:骨量|bone)',visceral:'(?:內臟脂肪|visceral fat)',water:'(?:身體水分|body water)'};let count=0;for(let[k,p]of Object.entries(map)){let match=text.match(new RegExp(p+'[^\\d]{0,30}(\\d{1,4}(?:[.,]\\d+)?)','i')),el=modal.querySelector(type==='bp'?'[data-bp="'+k+'"]':'[data-body="'+k+'"]');if(match&&el&&!el.value){el.value=match[1].replace(',','.');count++}}modalDirty=true;calcForm();toast(count?'帶入 '+count+' 個欄位，請核對後儲存':'未找到可自動帶入的欄位，請參考辨識文字輸入')}
function getRec(id){return itemsOf(store,'record').find(r=>r.id===id)}
async function removeRecord(r){if(!r||!confirm('確定刪除此紀錄與附件？'))return;for(let a of r.attachments||[])deleteAttachment(store,a);edit(r.id,{},true);let s=S();if(s.reminders.some(x=>x.id==='record-reminder-'+r.id)){s.reminders=s.reminders.filter(x=>x.id!=='record-reminder-'+r.id);edit('settings',{...s,kind:'settings'})}close(true);await commit('已刪除')}
async function removeProfile(id){if(P().length<=1){toast('至少保留一位成員');return}let p=P().find(x=>x.id===id);if(!p||!confirm('確定刪除「'+p.name+'」及其全部健康紀錄？建議先備份。'))return;for(let r of recordsOf(store,id)){for(let a of r.attachments||[])deleteAttachment(store,a);edit(r.id,{},true)}edit(id,{},true);let s=S();s.reminders=s.reminders.filter(x=>x.profileId!==id);delete s.homeFocusByProfile[id];edit('settings',{...s,kind:'settings'});ensureProfile(store);if(topRoute()?.key==='家庭成員'){members();await commit('已刪除成員')}else{close(true);await commit('已刪除成員')}}
function calendarRule(r){
 let f={daily:'DAILY',weekly:'WEEKLY',monthly:'MONTHLY',yearly:'YEARLY'}[r.repeat];if(!f)return '';
 let rule='RRULE:FREQ='+f+';INTERVAL='+(r.interval||1),[y,m,d]=r.date.split('-').map(Number);
 if(f==='MONTHLY'||f==='YEARLY'){
  if(f==='YEARLY')rule+=';BYMONTH='+m;
  if(d>28)rule+=';BYMONTHDAY='+Array.from({length:d-27},(_,i)=>28+i).join(',')+';BYSETPOS=-1';else rule+=';BYMONTHDAY='+d;
 }
 if(r.end)rule+=';UNTIL='+r.end.replaceAll('-','')+'T155959Z';
 return rule+'\r\n'
}
function accessibility(){let s=S();open('大字體與通知','<form id="accessibility-form"><div class="stack"><label class="check"><input type="checkbox" name="largeText" '+(s.largeText?'checked':'')+'>大字體模式</label><label class="check"><input type="checkbox" name="localNotify" '+(s.localNotify?'checked':'')+'>App 開啟時顯示系統通知（需要允許通知）</label><label class="check"><input type="checkbox" name="privateNotify" '+(s.privateNotify!==false?'checked':'')+'>通知隱藏健康細節</label></div><div class="notice">網頁完全關閉後的背景推播尚未連接排程服務；目前可將提醒匯出手機行事曆，以行事曆發送背景通知。</div>'+formActions()+'</form>')}
async function saveAccessibility(e){e.preventDefault();let d=new FormData(e.target),s=S();s.largeText=d.has('largeText');s.localNotify=d.has('localNotify');s.privateNotify=d.has('privateNotify');if(s.localNotify){if(!('Notification'in window)){s.localNotify=false;toast('此瀏覽器不支援網頁通知')}else{let permission=await Notification.requestPermission();if(permission!=='granted'){s.localNotify=false;toast('未取得通知權限')}}}edit('settings',{...s,kind:'settings'});close(true);await commit();checkNotifications()}
let notified=new Set();
async function checkNotifications(){if(!booted||!S().localNotify||!('Notification'in window)||Notification.permission!=='granted')return;let reg=await navigator.serviceWorker?.getRegistration().catch(()=>null);if(!reg)return;for(let r of dueReminders()){let occurrence=reminderOccurrence(r,localDate(),localTime()),key=account+'|'+r.id+'|'+occurrence;if(notified.has(key)||localStorage.getItem('healthy-notified:'+key))continue;try{await reg.showNotification('健康人森',{body:S().privateNotify!==false?'你有一則健康提醒':r.title,tag:'healthy-'+r.id+'-'+occurrence,icon:'./icon-192.png',data:{url:'./'}});notified.add(key);localStorage.setItem('healthy-notified:'+key,'1')}catch(err){console.warn('通知未送出',err)}}}
function voiceInput(){let target=$('#record-form textarea[name=note]')||$('#record-form textarea[name=text]');if(!target){toast('沒有可輸入的備註欄位');return}let SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){toast('這個瀏覽器不支援語音辨識，可使用手機鍵盤的麥克風');return}if(!confirm('語音辨識可能由瀏覽器服務處理聲音，需要網路；請避免說出敏感個資。是否開始？'))return;let sr=new SR();sr.lang='zh-TW';sr.interimResults=false;sr.onresult=e=>{if(!target.isConnected)return;let phrase=[...e.results].map(x=>x[0].transcript).join('');target.value=(target.value?target.value+'\n':'')+phrase;modalDirty=true;toast('已填入文字，請確認後儲存')};sr.onerror=()=>toast('語音辨識失敗，請手動輸入');sr.start();toast('開始聆聽…')}
function annualDialog(){let years=[...new Set([localDate().slice(0,4),...R().map(r=>r.date.slice(0,4))])].sort().reverse();open('年度健康回顧','<form id="annual-form"><div class="row">'+sel('年度','year',years.map(y=>[y,S().dateStyle==='roc'?'民國 '+(Number(y)-1911)+' 年':y+' 年']),years[0])+'<button class="btn" type="submit">查看</button></div></form><div id="annual-result"></div>');displayAnnual(years[0])}
function renderAnnual(e){e.preventDefault();displayAnnual(new FormData(e.target).get('year'))}
function displayAnnual(y){let result=$('#annual-result');if(!result)return;let sum=yearSummary(R(),y);result.innerHTML=panel('<h3>共 '+sum.total+' 筆健康紀錄</h3>'+Object.entries(sum.counts).map(([k,v])=>'<div class="setting-row"><span>'+esc(mod(k).name)+'</span><strong>'+v+' 筆</strong></div>').join('')+(sum.total?'':'<div class="empty">此年度無紀錄</div>'))+(sum.total?panel('<h3>年度紀錄</h3>'+recordRows(sum.rows)):'')}
function labCompare(){let all=R('lab').flatMap(r=>(r.tests||[]).map(t=>({name:t.name,unit:t.unit||''})));let opts=[...new Map(all.map(t=>[JSON.stringify([t.name,t.unit]),t])).entries()];if(!opts.length){open('歷年健檢比較','<div class="empty">尚未有健檢數值。</div>'+btn('＋ 紀錄健檢','add','lab','btn full'));return}open('歷年健檢比較','<form id="lab-compare-form"><div class="row">'+sel('檢查項目／單位','key',opts.map(([k,t])=>[k,t.name+(t.unit?'（'+t.unit+'）':'')]),opts[0][0])+'<button class="btn" type="submit">比較</button></div></form><div id="lab-compare-result"></div>');displayLabCompare(opts[0][0])}
function renderLabCompare(e){e.preventDefault();displayLabCompare(new FormData(e.target).get('key'))}
function displayLabCompare(key){let [name,unit]=JSON.parse(key),group={};for(let r of R('lab'))for(let t of r.tests||[])if(t.name===name&&(t.unit||'')===unit)(group[r.date.slice(0,4)]??=[]).push({r,t});$('#lab-compare-result').innerHTML=Object.entries(group).sort(([a],[b])=>b.localeCompare(a)).map(([year,rows])=>panel('<h3>'+esc(S().dateStyle==='roc'?'民國 '+(Number(year)-1911)+' 年':year)+'</h3>'+rows.map(({r,t})=>'<div class="setting-row"><div><small>'+fmt(r.date)+'</small><small>'+esc(t.range||'')+'</small></div><strong class="private">'+esc(t.value)+' '+esc(unit)+'</strong></div>').join(''))).join('')}
const EMERGENCY_FIELDS=[['name','姓名／暱稱'],['blood','血型'],['allergyDrug','藥物過敏'],['allergyFood','食物過敏'],['allergyOther','其他過敏'],['history','重要病史'],['surgery','手術史'],['emergencyName','緊急聯絡人'],['emergencyPhone','聯絡電話'],['meds','目前用藥']];
function emergencyDialog(){let p=current();if(!p)return;let meds=R('med').filter(r=>r.status!=='已結束'&&(!r.end||r.end>=localDate())&&r.date<=localDate()),vals={...p,meds:meds.map(r=>[r.drug,r.dose,r.frequency].filter(Boolean).join(' ')).join('；')};open('緊急醫療資訊卡','<form id="emergency-form"><small>只勾選你願意放進資訊卡的內容，預設不公開。輸出前請再次確認資料與用藥實際狀態。</small>'+EMERGENCY_FIELDS.filter(([k])=>vals[k]).map(([k,n])=>'<label class="check setting-row"><input type="checkbox" name="fields" value="'+k+'"><span>'+n+'：'+esc(vals[k])+'</span></label>').join('')+formActions('列印／PDF')+'</form>')}
function printEmergency(e){e.preventDefault();let fields=new FormData(e.target).getAll('fields');if(!fields.length){toast('請先選擇要顯示的欄位');return}let p=current(),meds=R('med').filter(r=>r.status!=='已結束'&&(!r.end||r.end>=localDate())&&r.date<=localDate()),vals={...p,meds:meds.map(r=>[r.drug,r.dose,r.frequency].filter(Boolean).join(' ')).join('；')};$('#print-area').innerHTML='<h1>緊急醫療資訊卡</h1><p>更新：'+fmt(localDate())+'</p><table><tbody>'+EMERGENCY_FIELDS.filter(([k])=>fields.includes(k)&&vals[k]).map(([k,n])=>'<tr><th>'+n+'</th><td>'+esc(vals[k])+'</td></tr>').join('')+'</tbody></table><p>此資訊由本人自行維護，使用時請再次確認。</p>';close(true);window.print();setTimeout(()=>$('#print-area').innerHTML='',30000)}

const actions={
 'back':()=>backRoute(),'trend-point-record':openTrendRecord,
 'calendar-settings':calendarSettings,'calendar-connect':calendarConnect,'calendar-sync':()=>{calendarFingerprint='';scheduleCalendar(true)},'calendar-unlink':calendarUnlink,
 'more-modules':moreModules,'picker-all':()=>picker(true),'history-search':()=>{historyQuery=$('#history-search').value;render()},'voice':voiceInput,'accessibility':accessibility,'annual':annualDialog,'lab-compare':labCompare,'emergency':emergencyDialog,'nav':id=>go(id),'module':id=>{moduleId=id;go('module')},'add-menu':picker,'add':id=>openRecord(id),'talk-cat':id=>openRecord('talk',null,id),'record-edit':id=>{let r=getRec(id);if(r)openRecord(r.type,r)},'record-detail':id=>detail(getRec(id)),'record-delete':id=>removeRecord(getRec(id)),'close':()=>close(),'privacy':()=>{privacy=!privacy;render();toast(privacy?'數值已遮蔽':'已顯示數值')},'trend-key':id=>{trendKey=id;go('trend')},'range':id=>{range=id;render()},'history-mode':id=>{calendarMode=id==='calendar';chosenDate='';render()},'month':id=>{month=new Date(month.getFullYear(),month.getMonth()+Number(id),1);chosenDate='';render()},'day':id=>{chosenDate=id;render()},'login':()=>connect(true),'sync':()=>{if(!user){connect(true);return}if(!readyRemote){onUser(user);return}scheduleSync();toast('正在嘗試同步')},'import-guest':guestCopy,'conflicts':conflictDialog,
 'conflict-local':async id=>{store.dirty[id]=store.conflicts[id]?.rev??null;delete store.conflicts[id];await commit('將保留本機版本');conflictDialog()},'conflict-remote':async id=>{let r=store.conflicts[id];if(r)store.docs[id]=r;else delete store.docs[id];delete store.dirty[id];delete store.conflicts[id];ensureProfile(store);await commit('已採用雲端版本');conflictDialog()},
 'profile-edit':profileForm,'members':members,'profile-delete':removeProfile,'appearance':appearance,'category-settings':categories,'body-settings':bodySettings,'lab-settings':labSettings,'reminders':reminders,'reminder-add':type=>reminderForm('',type),'reminder-edit':id=>reminderForm(id),'reminder-delete':async id=>{let s=S();s.reminders=s.reminders.filter(x=>x.id!==id);edit('settings',{...s,kind:'settings'});await commit('已移除提醒');reminders()},'reminder-done':async id=>{let s=S(),r=s.reminders.find(x=>x.id===id);if(r&&r.profileId===store.selected){const pending=reminderPreview(r,localDate(),localTime());if(!pending?.due){toast('提醒尚未到期');return}r.doneDate=pending.date;if(!r.repeat||r.repeat==='once')r.enabled=false;edit('settings',{...s,kind:'settings'});await commit('已完成')}},'ics':id=>{let r=S().reminders.find(x=>x.id===id);if(r)ics(r)},
 'bp-row':()=>{$('#bp-rows').insertAdjacentHTML('beforeend',bpRow({}));modalDirty=true},'lab-row':()=>{$('#lab-rows').insertAdjacentHTML('beforeend',labRow({}));modalDirty=true},'category-add':()=>{$('#category-rows').insertAdjacentHTML('beforeend',catRow());modalDirty=true},'body-custom-add':()=>{$('#custom-body-rows').insertAdjacentHTML('beforeend',customRow());modalDirty=true},'lab-custom-add':()=>{$('#lab-custom-rows').insertAdjacentHTML('beforeend',customRow());modalDirty=true},'custom-remove':(id,el)=>{el.closest('.custom-body-row').remove();modalDirty=true},'row-up':(id,el)=>{let r=el.closest('.category-row');if(r.previousElementSibling)r.parentNode.insertBefore(r,r.previousElementSibling);modalDirty=true},'row-down':(id,el)=>{let r=el.closest('.category-row');if(r.nextElementSibling)r.parentNode.insertBefore(r.nextElementSibling,r);modalDirty=true},'order-up':(id,el)=>{let r=el.closest('.order-row');if(r.previousElementSibling)r.parentNode.insertBefore(r,r.previousElementSibling);modalDirty=true},'order-down':(id,el)=>{let r=el.closest('.order-row');if(r.nextElementSibling)r.parentNode.insertBefore(r.nextElementSibling,r);modalDirty=true},'focus-up':(id,el)=>moveFocus(el,-1),'focus-down':(id,el)=>moveFocus(el,1),'appearance-reset':()=>{let f=$('#appearance-form');f.elements.title.value=DEFAULTS.title;f.elements.subtitle.value=DEFAULTS.subtitle;f.elements.hideTitle.checked=false;f.elements.hideSubtitle.checked=false;f.elements.theme.value=DEFAULTS.theme;f.elements.dateStyle.value=DEFAULTS.dateStyle;let box=$('#order-list');for(let id of DEFAULTS.order){let r=[...box.children].find(r=>r.dataset.module===id);r.querySelector('input').checked=!DEFAULTS.hidden.includes(id);box.append(r)}$('#focus-list').innerHTML=focusRows(homeFocusFor(DEFAULTS,f.dataset.profile));modalDirty=true;previewAppearance()},
 'attachment-open':id=>{let a=formAttachments[Number(id)];if(a)attachmentDownload(a)},'attachment-remove':id=>{formAttachments.splice(Number(id),1);modalDirty=true;showAttachments()},'attachment-new-remove':id=>{formNewAttachments.splice(Number(id),1);modalDirty=true;showAttachments()},'detail-attachment':id=>{let [r,i]=id.split('|'),a=getRec(r)?.attachments?.[Number(i)];if(a)attachmentDownload(a)},
 'excel':()=>{let all=itemsOf(store,'record').sort((a,b)=>a.date.localeCompare(b.date));download(exportRecords(P(),all,S()),'健康人森-'+localDate()+'.xlsx')},'backup':()=>download(JSON.stringify(makeBackup(store)),'健康人森-'+localDate()+'.json','application/json'),'restore':()=>$('#restore-file').click(),'print-dialog':printDialog,'visit-range':chooseVisitRange,'visit-preview':previewVisit,'visit-print':printVisit,'ocr':readOcr,'ocr-apply':applyOcr,
 'install':async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null}else open('安裝健康人森','<p>Android Chrome：開啟右上角選單，選擇「新增至主畫面」或「安裝應用程式」。</p><p style="margin-top:12px">iPhone Safari：分享 → 加入主畫面。</p><p class="muted" style="margin-top:12px">首次開啟需連線，完成快取後可離線紀錄。</p>'+btn('關閉','close','','btn full'))},
 'clear-cache':async()=>{if(!user){toast('僅可清除已登入且已同步的帳號快取');return}if(!readyRemote||Object.keys(store.dirty).length||!navigator.onLine){toast('請先完成雲端同步');return}if(!confirm('登出並清除目前帳號在此裝置的本機快取？雲端資料保留。'))return;let k=account;await cloud.signOut();await persistChain.catch(()=>{});await saveStore(k,blankStore());toast('快取已清除')}
};
document.addEventListener('click',e=>{let b=e.target.closest('[data-act]');if(b){e.preventDefault();let a=actions[b.dataset.act];if(a){const fail=err=>{console.error(err);toast('操作未完成：'+err.message)};try{Promise.resolve(a(b.dataset.id||'',b)).catch(fail)}catch(err){fail(err)}}return}let remove=e.target.closest('.remove-row');if(remove){remove.closest('.bp-row,.lab-row').remove();modalDirty=true;calcForm()}});
function previewAppearance(){let f=$('#appearance-form'),pr=$('#appearance-preview');if(!f||!pr)return;let tt=THEMES.find(t=>t[0]===f.elements.theme.value)||THEMES[0];pr.style.background=tt[3];pr.querySelector('h2').textContent=f.elements.hideTitle.checked?'':f.elements.title.value;pr.querySelector('small').textContent=f.elements.hideSubtitle.checked?'':f.elements.subtitle.value}
document.addEventListener('keydown',e=>{if(e.target.id==='history-search'&&e.key==='Enter'){e.preventDefault();historyQuery=e.target.value;render()}});
document.addEventListener('input',e=>{if(e.target.closest('#print-form')){clearVisitPreview();modalDirty=false;return}if(dialog.contains(e.target)){modalDirty=true;syncBPPeriod(e.target);calcForm();previewAppearance()}});
document.addEventListener('change',async e=>{let t=e.target;syncBPPeriod(t);if(t.hasAttribute('data-focus-visible'))updateFocusChoice(t);if(t.id==='profile-select'){if(t.value==='__add'){t.value=store.selected||'';profileForm('')}else{store.selected=t.value;await persist().catch(()=>{});render()}return}if(t.id==='history-type'){historyType=t.value;render()}if(t.id==='history-from'){historyFrom=t.value;render()}if(t.id==='history-to'){historyTo=t.value;render()}if(t.id==='trend-key'){trendKey=t.value;render()}if(t.dataset.lab==='name'){let a=[...LABS,...S().labCustom.map(x=>[x.name,x.unit])].find(x=>x[0]===t.value),u=t.closest('.lab-row').querySelector('[data-lab=unit]');if(a&&!u.value)u.value=a[1]}if(t.id==='attachments'){attachmentBusy=true;let files=[...t.files],f=$('#record-form'),token=viewToken;try{for(let file of files){if(formAttachments.length+formNewAttachments.length>=8){toast('每筆最多 8 份附件');break}let a=await prepareAttachment(file);if(f!==$('#record-form')||token!==viewToken)break;formNewAttachments.push(a);modalDirty=true;showAttachments()}}catch(err){toast(err.message)}finally{attachmentBusy=false;t.value=''}}if(t.id==='restore-file'){let f=t.files[0];t.value='';if(!f)return;try{const d=validateBackup(JSON.parse(await f.text()));if(!confirm('將備份合併到目前'+(user?'登入帳號':'本機空間')+'？相同 ID 的備份內容會取代目前內容；其他紀錄會保留。建議先備份現有資料。'))return;for(let[id,x]of Object.entries(d))touch(store,id,x.payload,x.deleted);ensureProfile(store);await commit('備份已匯入')}catch(err){toast('匯入失敗：'+err.message)}}previewAppearance()});
document.addEventListener('submit',e=>{let fn={'calendar-link-form':saveCalendarLink,'record-form':saveRecord,'profile-form':saveProfile,'appearance-form':saveAppearance,'category-form':saveCategories,'body-settings-form':saveBodySettings,'lab-settings-form':saveLabSettings,'reminder-form':saveReminder,'print-form':e=>{e.preventDefault();previewVisit()},'accessibility-form':saveAccessibility,'annual-form':renderAnnual,'lab-compare-form':renderLabCompare,'emergency-form':printEmergency}[e.target.id];if(fn){e.preventDefault();let buttons=[...e.target.querySelectorAll('button[type=submit]')];if(buttons.some(b=>b.disabled))return;buttons.forEach(b=>b.disabled=true);Promise.resolve(fn(e)).catch(err=>toast('操作未完成：'+err.message)).finally(()=>buttons.forEach(b=>b.disabled=false))}});
dialog.addEventListener('cancel',e=>{e.preventDefault();close()});window.addEventListener('popstate',handleBack);window.addEventListener('online',()=>{scheduleCalendar(true);if(user&&cloud&&!readyRemote)onUser(user);else if(!cloud)connect();else scheduleSync()});window.addEventListener('offline',()=>setStatus('離線 · 本機紀錄'));window.addEventListener('resize',()=>view==='trend'&&drawChart());window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});setInterval(()=>{if(view==='home'&&!dialog.open&&booted)render();checkNotifications().catch(()=>{});checkCalendarExpiry()},30000);
async function boot(){try{let remembered=localStorage.getItem('healthy-life-account');if(remembered){account='google:'+remembered;store=await loadStore(account);user={uid:remembered,displayName:'已記住的 Google 帳號'};cloudState='本機帳號快取 · 等待登入確認'}else store=await loadStore('guest');ensureProfile(store);await persist();booted=true;routeInit();render();scheduleCalendar();connect();prepareCalendar().catch(()=>{});checkNotifications().catch(()=>{});if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(e=>console.warn('PWA 快取:',e))}catch(e){booted=true;main.innerHTML='<div class="notice">無法開啟本機健康資料：'+esc(e.message)+'</div>'}}
boot();
