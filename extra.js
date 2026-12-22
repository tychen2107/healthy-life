// Optional modules. Fields are intentionally not mandatory unless needed for a calculation.
export const EXTRA=[
{id:'glucose',name:'血糖紀錄',icon:'glucose',tone:4,desc:'血糖與量測時段'},
{id:'vitals',name:'體溫與血氧',icon:'vitals',tone:0,desc:'體溫、血氧、心率'},
{id:'sleep',name:'睡眠數據',icon:'sleep',tone:2,desc:'入睡、起床、睡眠時數'},
{id:'vision',name:'視力紀錄',icon:'vision',tone:3,desc:'左右眼、度數、驗光'},
{id:'hearing',name:'聽力紀錄',icon:'hearing',tone:3,desc:'左右耳與檢查結果'},
{id:'dental',name:'牙齒紀錄',icon:'dental',tone:1,desc:'洗牙、牙齒治療'},
{id:'supplement',name:'營養補充品',icon:'supplement',tone:1,desc:'品名、服用紀錄'},
{id:'prescription',name:'慢性處方箋',icon:'prescription',tone:4,desc:'領藥次數、下次領藥'}];
export const EXTRA_IDS=EXTRA.map(m=>m.id);
export const STAGES=['未指定','空腹','飯前','飯後','睡前','其他'];
// key, label, unit, kind, optional min/max (format constraints, not diagnostic ranges).
export const EXTRA_FIELDS={
 glucose:[['glucose','血糖','mg/dL','number',0.01],['glucoseStage','量測時段','','stage'],['meal','餐別／飯後時間','','text']],
 vitals:[['temperature','體溫','°C','number',0.01],['temperatureSite','測量部位','','text'],['spo2','血氧飽和度','%','number',0.01,100],['oxygenPulse','脈搏','bpm','number',0.01]],
 sleep:[['sleepStart','入睡時間','','time'],['sleepEnd','起床時間','','time'],['sleepHours','實際睡眠時數','小時','number',0.01,24]],
 vision:[['leftSphere','左眼球面度數','D','number'],['rightSphere','右眼球面度數','D','number'],['leftCylinder','左眼散光度數','D','number'],['rightCylinder','右眼散光度數','D','number'],['leftAxis','左眼散光軸度','°','number',0,180],['rightAxis','右眼散光軸度','°','number',0,180],['leftVision','左眼視力／結果','','text'],['rightVision','右眼視力／結果','','text']],
 hearing:[['leftHearing','左耳結果','','text'],['rightHearing','右耳結果','','text'],['method','測試方式／頻率','','text']],
 dental:[['dentalType','項目（如洗牙、治療）','','text'],['tooth','牙齒／部位','','text']],
 supplement:[['product','品名','','text'],['amount','用量（照實記錄）','','text'],['frequency','頻率','','text'],['end','結束日期','','date']],
 prescription:[['prescriptionName','處方箋名稱／院所','','text'],['totalFills','總領藥次數','次','integer',1,999],['usedFills','已領次數','次','integer',0,999],['next','下次領藥日期','','date'],['end','有效期限','','date']]
};
const finite=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
const mins=s=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s||'')?Number(s.slice(0,2))*60+Number(s.slice(3)):null;
export function sleepDuration(a,b){let x=mins(a),y=mins(b);if(x===null||y===null||x===y)return null;return Math.round(((y-x+1440)%1440)/60*100)/100}
export function extraMetadata(){return [...Object.entries(EXTRA_FIELDS).flatMap(([type,fields])=>fields.filter(f=>['number','integer'].includes(f[3])&&f[0]!=='glucose').map(([k,n,u])=>[k,n,u])),...STAGES.map(s=>['glucose:'+s,'血糖（'+s+'）','mg/dL']),['remainingFills','剩餘領藥次數','次']]}
export function extraValues(r){
 if(!EXTRA_IDS.includes(r.type))return {};
 let out={};
 for(let [k,n,u,kind] of EXTRA_FIELDS[r.type])if(['number','integer'].includes(kind)&&finite(r[k])!==null)out[k]=finite(r[k]);
 if(r.type==='glucose'&&out.glucose!==undefined){out['glucose:'+(STAGES.includes(r.glucoseStage)?r.glucoseStage:'未指定')]=out.glucose;delete out.glucose}
 if(r.type==='sleep'&&out.sleepHours===undefined){let h=sleepDuration(r.sleepStart,r.sleepEnd);if(h!==null)out.sleepHours=h}
 if(r.type==='prescription'&&out.totalFills!==undefined&&out.usedFills!==undefined&&out.usedFills<=out.totalFills)out.remainingFills=out.totalFills-out.usedFills;
 return out;
}
export function validateExtra(type,raw,hasAttachments=false){
 const fields=EXTRA_FIELDS[type];if(!fields)throw Error('未支援紀錄類型');
 let r={};
 for(let[k,label,unit,kind,min,max]of fields){let v=raw[k];if(v==null||String(v).trim()==='')continue;
  if(kind==='number'||kind==='integer'){let n=finite(v);if(n===null||kind==='integer'&&!Number.isInteger(n)||min!==undefined&&n<min||max!==undefined&&n>max)throw Error(label+'：請確認輸入格式或單位');r[k]=n}
  else if(kind==='stage'){if(!STAGES.includes(v))throw Error('請確認測量時段');r[k]=v}
  else if(kind==='time'){if(mins(v)===null)throw Error('請確認時間');r[k]=v}
  else r[k]=String(v).trim();
 }
 if(type==='glucose'&&r.glucose===undefined)throw Error('請輸入血糖數值');
 if(type==='vitals'&&!['temperature','spo2','oxygenPulse'].some(k=>r[k]!==undefined))throw Error('請至少輸入一項測量數值');
 if(type==='sleep'){
  if((r.sleepStart&&!r.sleepEnd||r.sleepEnd&&!r.sleepStart)&&r.sleepHours===undefined)throw Error('請填寫起訖時間或實際睡眠時數');
  if(r.sleepHours===undefined){let h=sleepDuration(r.sleepStart,r.sleepEnd);if(h===null)throw Error('請填寫不同的起訖時間或實際睡眠時數')}
 }
 if(type==='prescription'){
  if(!r.prescriptionName)throw Error('請填寫處方箋名稱');
  if(r.totalFills!==undefined&&r.usedFills!==undefined&&r.usedFills>r.totalFills)throw Error('已領次數不可超過總次數');
  if(r.next&&r.end&&r.next>r.end)throw Error('下次領藥日期晚於有效期限，請確認');
 }
 if(type==='supplement'&&!r.product)throw Error('請填寫品名');
 if(!Object.keys(r).length&&!String(raw.note||'').trim()&&!hasAttachments)throw Error('請輸入紀錄內容或附件');
 if(raw.note?.trim())r.note=raw.note.trim();
 return r;
}
export function extraSummary(r){
 let vals=extraValues(r),fields=EXTRA_FIELDS[r.type]||[];
 let parts=fields.filter(([k])=>r[k]!==undefined&&r[k]!==null&&r[k]!=='').map(([k,n,u])=>n+' '+r[k]+(u?' '+u:''));
 if(r.type==='sleep'&&r.sleepHours===undefined&&vals.sleepHours!==undefined)parts.push('起訖間隔 '+vals.sleepHours+' 小時');
 if(r.type==='prescription'&&vals.remainingFills!==undefined)parts.push('剩餘 '+vals.remainingFills+' 次');
 if(r.note)parts.push(r.note);
 return parts.join(' · ');
}
function parseDate(s){let [y,m,d]=String(s).split('-').map(Number);return new Date(Date.UTC(y,m-1,d))}
function iso(d){return d.toISOString().slice(0,10)}
export function reminderOccurrence(r,today,now='23:59'){
 if(!r||r.enabled===false||!r.date||r.date>today||r.end&&r.end<today)return null;
 let base=parseDate(r.date),d=parseDate(today);if(!Number.isFinite(+base)||!Number.isFinite(+d))return null;
 let days=Math.round((d-base)/864e5),repeat=r.repeat||'once',interval=Math.max(1,Math.min(365,Number(r.interval)||1)),due=false,key=today;
 if(repeat==='once'){due=true;key=r.date}
 else if(repeat==='daily')due=days%interval===0;
 else if(repeat==='weekly')due=days%(7*interval)===0;
 else if(repeat==='monthly'||repeat==='yearly'){
  let months=(d.getUTCFullYear()-base.getUTCFullYear())*12+d.getUTCMonth()-base.getUTCMonth();
  let last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
  due=months%(interval*(repeat==='yearly'?12:1))===0&&d.getUTCDate()===Math.min(base.getUTCDate(),last);
 }
 if(!due||key===today&&r.time&&r.time>now||r.doneDate===key||r.doneDate===today)return null;
 return key;
}
// Most recent unpaid occurrence, or the next scheduled occurrence. Use
// calendar-day arithmetic (UTC dates only) so month-end and DST never drift.
export function reminderPreview(r,today,now='23:59'){
 const dateOk=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(+parseDate(s))&&iso(parseDate(s))===s;
 if(!r||r.enabled===false||!dateOk(r.date)||!dateOk(today)||r.end&&(!dateOk(r.end)||r.end<today))return null;
 const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.time||'')?r.time:'00:00';
 const repeat=r.repeat||'once',interval=Math.max(1,Math.min(365,Math.floor(Number(r.interval)||1))),base=parseDate(r.date);
 const done=dateOk(r.doneDate)?r.doneDate:'';
 const isDue=date=>date<today||date===today&&time<=now;
 const make=date=>date&&(!r.end||date<=r.end)?{date,time,due:isDue(date),overdue:date<today}:null;
 if(!['daily','weekly','monthly','yearly'].includes(repeat))return done>=r.date?null:make(r.date);
 const dayStep=interval*(repeat==='weekly'?7:1),monthStep=interval*(repeat==='yearly'?12:1),byMonth=repeat==='monthly'||repeat==='yearly';
 const at=n=>{
  if(n<0)return null;
  if(!byMonth)return iso(new Date(+base+n*dayStep*864e5));
  const m=base.getUTCMonth()+n*monthStep,y=base.getUTCFullYear(),last=new Date(Date.UTC(y,m+1,0)).getUTCDate();
  return iso(new Date(Date.UTC(y,m,Math.min(base.getUTCDate(),last))));
 };
 const index=date=>{
  const d=parseDate(date);
  return byMonth?Math.floor(((d.getUTCFullYear()-base.getUTCFullYear())*12+d.getUTCMonth()-base.getUTCMonth())/monthStep):Math.floor((d-base)/(dayStep*864e5));
 };
 let n=index(today);if(n>=0&&!isDue(at(n)))n--;
 const previous=at(n);
 if(previous&&previous>done)return make(previous);
 let next=Math.max(0,n+1);
 if(done&&done>=r.date){let lastDone=index(done);if(lastDone>=0&&at(lastDone)>done)lastDone--;next=Math.max(next,lastDone+1)}
 return make(at(next));
}
export function upcomingReminders(reminders,profileId,today,now){
 return (reminders||[]).filter(r=>r.profileId===profileId).flatMap(r=>{const occurrence=reminderPreview(r,today,now);return occurrence?[{r,...occurrence}]:[]})
 .sort((a,b)=>Number(b.due)-Number(a.due)||a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||String(a.r.id).localeCompare(String(b.r.id)));
}
export function yearSummary(records,year){let rows=records.filter(r=>r.date?.startsWith(String(year)+'-')),counts={};for(let r of rows)counts[r.type]=(counts[r.type]||0)+1;return {total:rows.length,counts,rows}}
export function searchRecords(records,q){let terms=String(q).trim().toLowerCase().split(/\s+/).filter(Boolean);return records.filter(r=>{let s=JSON.stringify(r).toLowerCase();return terms.every(t=>s.includes(t))})}

// A display grouping by clock time, not a diagnostic interpretation.
export function bpPeriodFor(time){
 if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time||''))return '';
 const hour=Number(time.slice(0,2));
 return hour<5?'凌晨':hour<12?'早晨':hour<18?'午間':'晚上';
}
