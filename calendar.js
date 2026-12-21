import {config} from './cloud.js';
const BASE='https://www.googleapis.com/calendar/v3';
const scopes=['https://www.googleapis.com/auth/calendar.calendarlist.readonly','https://www.googleapis.com/auth/calendar.events.owned'];
let sdk;
export function prepareCalendar(){
 return sdk||= (async()=>{
  const base='https://www.gstatic.com/firebasejs/10.14.1/';
  const [a,b]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js')]);
  const app=a.getApps().find(x=>x.name==='healthyLifeCalendar')||a.initializeApp(config,'healthyLifeCalendar');
  const auth=b.getAuth(app);await b.setPersistence(auth,b.inMemoryPersistence);
  return {b,auth};
 })().catch(e=>{sdk=null;throw e});
}
export async function authorizeCalendar(){
 const {b,auth}=await prepareCalendar(),provider=new b.GoogleAuthProvider();
 for(const scope of scopes)provider.addScope(scope);
 provider.setCustomParameters({prompt:'select_account consent'});
 const result=await b.signInWithPopup(auth,provider),token=b.GoogleAuthProvider.credentialFromResult(result)?.accessToken;
 const google=result.user.providerData.find(p=>p.providerId==='google.com');
 if(!token||!google?.uid)throw Error('未取得行事曆授權');
 const session={token,subject:google.uid,email:google.email||'',expires:Date.now()+50*60000};
 await b.signOut(auth).catch(()=>{});
 return session;
}
export function calendarActive(s){return !!s?.token&&Date.now()<s.expires}
export function calendarRule(r){
 const f={daily:'DAILY',weekly:'WEEKLY',monthly:'MONTHLY',yearly:'YEARLY'}[r.repeat];if(!f)return '';
 let rule='RRULE:FREQ='+f+';INTERVAL='+(r.interval||1),[,m,d]=r.date.split('-').map(Number);
 if(f==='MONTHLY'||f==='YEARLY'){if(f==='YEARLY')rule+=';BYMONTH='+m;rule+=';BYMONTHDAY='+(d>28?Array.from({length:d-27},(_,i)=>28+i).join(',')+';BYSETPOS=-1':d)}
 if(r.end)rule+=';UNTIL='+r.end.replaceAll('-','')+'T155959Z';
 return rule;
}
async function hash(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')}
export async function calendarEvent(r,link){
 const start=r.date+'T'+r.time+':00+08:00',date=new Date(start);
 if(!Number.isFinite(date.getTime()))throw Error('提醒日期無效');
 const end=new Date(date.getTime()+5*60000).toISOString();
 const rule=calendarRule(r);
 let event={summary:link.privateTitle!==false?'健康提醒':r.title,start:{dateTime:start,timeZone:'Asia/Taipei'},end:{dateTime:end,timeZone:'Asia/Taipei'},recurrence:rule?[rule]:[],visibility:'private',transparency:'transparent',reminders:{useDefault:false,overrides:[{method:'popup',minutes:0}]}};
 event.extendedProperties={private:{healthyLifeLink:link.linkKey,healthyLifeReminder:r.id,healthyLifeSignature:await hash(JSON.stringify(event))}};
 return event;
}
async function request(session,path,{method='GET',body,signal}={}){
 if(!calendarActive(session))throw Object.assign(Error('授權已過期，請重新連結'),{status:401});
 const res=await fetch(BASE+path,{method,headers:{Authorization:'Bearer '+session.token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal});
 if(!res.ok){let data=await res.json().catch(()=>({}));throw Object.assign(Error(data.error?.message||'Google 行事曆操作未完成'),{status:res.status})}
 return res.status===204?null:res.json();
}
async function list(session,path,params,signal){
 let out=[],page;do{let q=new URLSearchParams({...params,...(page?{pageToken:page}:{})});let result=await request(session,path+'?'+q,{signal});out.push(...(result.items||[]));page=result.nextPageToken}while(page);return out;
}
export async function listCalendars(session){return (await list(session,'/users/me/calendarList',{minAccessRole:'owner',showHidden:'false',maxResults:'250'})).filter(c=>c.accessRole==='owner'&&!c.deleted)}
const owned=(event,link,id)=>event?.status!=='cancelled'&&event?.extendedProperties?.private?.healthyLifeLink===link.linkKey&&typeof event.extendedProperties.private.healthyLifeReminder==='string'&&(id===undefined||event.extendedProperties.private.healthyLifeReminder===id);
export async function reconcileCalendar(session,link,reminders,{signal}={}){
 if(session.subject!==link.subject)throw Error('請使用原本連結的 Google 帳號');
 if(!link.linkKey||!link.calendarId)throw Error('尚未選擇行事曆');
 const base='/calendars/'+encodeURIComponent(link.calendarId)+'/events',call=(path,params={})=>request(session,path,{...params,signal});
 const remote=(await list(session,base,{privateExtendedProperty:'healthyLifeLink='+link.linkKey,singleEvents:'false',showDeleted:'false',maxResults:'2500'},signal)).filter(e=>owned(e,link));
 const desired=new Map(reminders.filter(r=>r.calendarSync&&r.enabled!==false).map(r=>[r.id,r]));
 let changed=0;
 async function remove(e){try{await call(base+'/'+encodeURIComponent(e.id),{method:'DELETE'});changed++}catch(err){if(![404,410].includes(err.status))throw err}}
 for(const [id,r] of desired){
  const matches=remote.filter(e=>owned(e,link,id)),body=await calendarEvent(r,link);
  if(matches.length){
   const e=matches[0];if(e.extendedProperties.private.healthyLifeSignature!==body.extendedProperties.private.healthyLifeSignature){await call(base+'/'+encodeURIComponent(e.id),{method:'PATCH',body});changed++}
   for(const duplicate of matches.slice(1))await remove(duplicate);
  }else{
   let inserted=false;
   for(let attempt=0;attempt<12;attempt++){
    const eventId='h'+await hash([link.linkKey,id,r.calendarGeneration||'',attempt].join('|'));
    try{await call(base,{method:'POST',body:{...body,id:eventId}});changed++;inserted=true;break}
    catch(err){if(err.status!==409)throw err;let existing;try{existing=await call(base+'/'+eventId)}catch(e){if(![404,410].includes(e.status))throw e}
     if(owned(existing,link,id)){if(existing.extendedProperties.private.healthyLifeSignature!==body.extendedProperties.private.healthyLifeSignature){await call(base+'/'+eventId,{method:'PATCH',body});changed++}inserted=true;break}
     if(existing&&existing.status!=='cancelled')throw Error('行事曆活動識別衝突，未修改其他活動');
    }
   }
   if(!inserted)throw Error('無法建立提醒，請稍後重試');
  }
 }
 for(const e of remote)if(!desired.has(e.extendedProperties.private.healthyLifeReminder))await remove(e);
 return changed;
}
