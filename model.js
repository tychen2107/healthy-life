import {EXTRA, EXTRA_IDS, extraValues, extraMetadata} from './extra.js?v=1.2.6';
export const MODULES=[
{id:'bp',name:'血壓與心率',icon:'bp',tone:0,desc:'血壓、脈搏'},
{id:'body',name:'身體數值',icon:'body',tone:1,desc:'體重、身高、體組成'},
{id:'lab',name:'健檢存摺',icon:'lab',tone:2,desc:'檢查數值與報告'},
{id:'talk',name:'身體有話說',icon:'talk',tone:4,desc:'想記就記'},
{id:'visit',name:'就醫紀錄',icon:'visit',tone:3,desc:'看診與回診'},
{id:'med',name:'用藥紀錄',icon:'med',tone:1,desc:'藥品與提醒'},
{id:'cycle',name:'生理週期',icon:'cycle',tone:4,desc:'週期與感受'},
{id:'profile',name:'個人健康檔案',icon:'profile',tone:0,desc:'過敏、病史、疫苗'},...EXTRA];
// Independent, per-member home highlights. Stable keys are stored in settings.
export const HOME_FOCUS_OPTIONS=[
 ...MODULES.flatMap(m=>m.id==='body'?[{id:'weight',name:'體重',icon:'body'},{id:'composition',name:'身體組成',icon:'composition'},m]:[m]),
 {id:'vaccine',name:'疫苗接種',icon:'vaccine'}
];
export const HOME_FOCUS_DEFAULT=['bp','weight','talk'];
export function normalizeHomeFocus(ids){return Array.isArray(ids)?[...new Set(ids.filter(id=>HOME_FOCUS_OPTIONS.some(m=>m.id===id)))]:[]}
export function homeFocusFor(settings,profileId){
 const map=settings.homeFocusByProfile;
 if(map&&Object.hasOwn(map,profileId)&&Array.isArray(map[profileId]))return normalizeHomeFocus(map[profileId]);
 return HOME_FOCUS_DEFAULT.filter(id=>!settings.hidden.includes(id==='weight'?'body':id));
}
export const BODY=[
['height','身高','cm'],['weight','體重','kg'],['fat','體脂率','%'],['muscle','肌肉量','kg'],['muscleRate','肌肉率','%'],['skeletal','骨骼肌量','kg'],['skeletalRate','骨骼肌率','%'],['bone','骨量','kg'],['visceral','內臟脂肪等級','級'],['subfat','皮下脂肪率','%'],['water','身體水分率','%'],['waterMass','身體水分重量','kg'],['bmr','基礎代謝率','kcal'],['bodyAge','身體年齡','歲'],['chest','胸圍','cm'],['waist','腰圍','cm'],['hip','臀圍','cm'],['thigh','大腿圍','cm'],['arm','手臂圍','cm']];
export const DERIVED=[['bmi','BMI',''],['fatMass','體脂肪重量','kg'],['leanMass','瘦體重','kg'],['leanRate','瘦體重比例','%'],['whr','腰臀比','']];
export const BP=[['sys','收縮壓','mmHg'],['dia','舒張壓','mmHg'],['pulse','脈搏','bpm']];
export const LABS=[['空腹血糖','mg/dL'],['糖化血色素','%'],['總膽固醇','mg/dL'],['LDL-C','mg/dL'],['HDL-C','mg/dL'],['三酸甘油脂','mg/dL'],['AST（GOT）','U/L'],['ALT（GPT）','U/L'],['肌酸酐','mg/dL'],['eGFR','mL/min/1.73m²'],['尿酸','mg/dL'],['血紅素','g/dL'],['白血球','10³/μL'],['血小板','10³/μL']];
export const CATEGORIES=[['睡眠','sleep'],['精神','energy'],['腸胃','gut'],['疼痛','pain'],['皮膚','skin'],['生理','period'],['其他','other']];
export const THEMES=[['sage','鼠尾草綠','#6c876e','#e6eee1'],['blue','霧藍','#64889b','#e4edf2'],['pink','杏桃粉','#b47e77','#f5e6e1'],['lavender','淡藕紫','#8b7da4','#eee8f4'],['tea','奶茶色','#9b805e','#f3ece1']];
export const DEFAULTS={title:'健康人森',subtitle:'人生漫長，身體健康',hideTitle:false,hideSubtitle:false,theme:'sage',dateStyle:'roc',order:MODULES.map(m=>m.id),hidden:[...EXTRA_IDS],largeText:false,localNotify:false,privateNotify:true,categories:CATEGORIES.map(([name,icon])=>({name,icon,hidden:false})),bodyCustom:[],bodyHidden:[],bodyCommon:['height','weight','fat','muscle','bone','visceral','water'],labCustom:[],reminders:[],homeFocusByProfile:{}};
export const uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
export const clone=x=>JSON.parse(JSON.stringify(x));
export const localDate=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
export const localTime=(d=new Date())=>[String(d.getHours()).padStart(2,'0'),String(d.getMinutes()).padStart(2,'0')].join(':');
export const dateFmt=(s,style='roc')=>{if(!s)return '';const [y,m,d]=String(s).split('-');return d?(style==='roc'?Number(y)-1911:y)+'/'+m+'/'+d:s};
export const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&localDate(new Date(s+'T12:00:00'))===s;
export const number=v=>v==null||String(v).trim()===''?null:Number.isFinite(Number(v))?Number(v):null;
export const rounded=(v,d=1)=>Math.round(v*10**d)/10**d;
export function avgBP(readings=[]){let out={};for(const [key] of BP){let v=readings.map(r=>number(r[key])).filter(x=>x!==null);if(v.length)out[key]=rounded(v.reduce((a,b)=>a+b,0)/v.length,1)}return out}
export function derivedBody(values={},height=null){let v=Object.fromEntries(Object.entries(values).map(([k,x])=>[k,number(x)])),out={};let h=v.height??number(height);if(v.weight>0&&h>0)out.bmi=rounded(v.weight/(h/100)**2);if(v.weight>0&&v.fat>=0&&v.fat<=100&&v.fat!==null){out.fatMass=rounded(v.weight*v.fat/100);out.leanMass=rounded(v.weight*(1-v.fat/100));out.leanRate=rounded(100-v.fat)}if(v.waist>0&&v.hip>0)out.whr=rounded(v.waist/v.hip,2);return out}
export function settingsOf(store){let raw=store.docs.settings?.deleted?{}:store.docs.settings?.payload||{},s={...clone(DEFAULTS),...raw};let order=Array.isArray(raw.order)?raw.order.filter(id=>MODULES.some(m=>m.id===id)):DEFAULTS.order;let missing=MODULES.map(m=>m.id).filter(id=>!order.includes(id));s.order=[...new Set([...order,...missing])];s.hidden=[...new Set([...(Array.isArray(raw.hidden)?raw.hidden:DEFAULTS.hidden),...missing.filter(id=>EXTRA_IDS.includes(id))])];s.homeFocusByProfile=Object.fromEntries(Object.entries(raw.homeFocusByProfile&&typeof raw.homeFocusByProfile==='object'&&!Array.isArray(raw.homeFocusByProfile)?raw.homeFocusByProfile:{}).filter(([id,ids])=>Array.isArray(ids)).map(([id,ids])=>[id,normalizeHomeFocus(ids)]));return s}
export const itemsOf=(store,kind)=>Object.entries(store.docs).filter(([id,d])=>!d.deleted&&d.payload?.kind===kind).map(([id,d])=>({...d.payload,id,modified:d.modified}));
export function profilesOf(store){return itemsOf(store,'profile').sort((a,b)=>a.created-b.created)}
export function recordsOf(store,profileId,type){return itemsOf(store,'record').filter(x=>x.profileId===profileId&&(!type||x.type===type)).sort((a,b)=>(b.date+'T'+(b.time||'')).localeCompare(a.date+'T'+(a.time||''))||b.modified-a.modified)}
export function valuesOf(r){if(r.type==='bp')return avgBP(r.readings);if(r.type==='body')return {...r.values,...derivedBody(r.values,r.heightAtRecord)};if(r.type==='lab')return Object.fromEntries((r.tests||[]).filter(t=>number(t.value)!==null).map(t=>['lab:'+t.name+'|'+t.unit,number(t.value)]));return extraValues(r)}
export const blankStore=()=>({version:1,docs:{},dirty:{},conflicts:{},lastSync:null,selected:null});
let dbPromise;
function db(){return dbPromise||=new Promise((resolve,reject)=>{let req=indexedDB.open('healthy-life-local-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('accounts');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
export async function loadStore(key){let d=await db();return new Promise((res,rej)=>{let q=d.transaction('accounts','readonly').objectStore('accounts').get(key);q.onsuccess=()=>res(q.result||blankStore());q.onerror=()=>rej(q.error)})}
export async function saveStore(key,store){let d=await db();return new Promise((res,rej)=>{let tx=d.transaction('accounts','readwrite');tx.objectStore('accounts').put(clone(store),key);tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error||Error('儲存中斷'))})}
export function touch(store,id,payload,deleted=false){let prev=store.docs[id];if(!Object.hasOwn(store.dirty,id))store.dirty[id]=prev?.rev??null;store.docs[id]={payload:deleted?{}:clone(payload),rev:uid(),deleted,modified:Date.now()};delete store.conflicts[id];return id}
export const initialProfile=()=>({kind:'profile',name:'自己',created:Date.now(),birth:'',sex:'',blood:'',allergyDrug:'',allergyFood:'',allergyOther:'',history:'',surgery:'',familyHistory:'',emergencyName:'',emergencyPhone:'',notes:''});
export function ensureProfile(store){let p=profilesOf(store);if(!p.length){const id='profile-'+uid();touch(store,id,initialProfile());store.selected=id}else if(!p.some(x=>x.id===store.selected))store.selected=p[0].id;return store.selected}
export function metadataFor(settings){return [...BP,...BODY,...DERIVED,...extraMetadata(),...(settings.bodyCustom||[]).map(x=>[x.id,x.name,x.unit])]}
export function asDataUrl(file){return new Promise((res,rej)=>{const rd=new FileReader();rd.onload=()=>res(rd.result);rd.onerror=()=>rej(rd.error);rd.readAsDataURL(file)})}
export async function prepareAttachment(file){if(!file||!file.size)throw Error('檔案為空');let data,mime=file.type;if(mime.startsWith('image/')){let bmp=await createImageBitmap(file);let max=1600;let ratio=Math.min(1,max/Math.max(bmp.width,bmp.height));let c=document.createElement('canvas');c.width=Math.round(bmp.width*ratio);c.height=Math.round(bmp.height*ratio);let ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bmp,0,0,c.width,c.height);bmp.close();data=c.toDataURL('image/jpeg',.8);if(data.length>1400000)data=c.toDataURL('image/jpeg',.6);mime='image/jpeg'}else if(mime==='application/pdf'||file.name.toLowerCase().endsWith('.pdf')){if(file.size>5*1024*1024)throw Error('PDF 每份上限 5 MB');data=await asDataUrl(new Blob([file],{type:'application/pdf'}));mime='application/pdf'}else throw Error('只支援照片與 PDF');if(data.length>7400000)throw Error('檔案過大');const id='attachment-'+uid();let chunks=[];for(let i=0;i<data.length;i+=300000)chunks.push(data.slice(i,i+300000));return {meta:{id,name:file.name.slice(0,160),mime,count:chunks.length,size:Math.round(data.length*.75)},chunks}}
export function putAttachment(store,a){a.chunks.forEach((chunk,i)=>touch(store,a.meta.id+'-'+i,{kind:'chunk',data:chunk,attachmentId:a.meta.id,index:i}));return a.meta}
export function attachmentData(store,m){let parts=[];for(let i=0;i<m.count;i++){let d=store.docs[m.id+'-'+i];if(!d||d.deleted||d.payload?.kind!=='chunk')return null;parts.push(d.payload.data)}let data=parts.join('');return /^data:(image\/jpeg|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(data)?data:null}
export function deleteAttachment(store,m){for(let i=0;i<m.count;i++)touch(store,m.id+'-'+i,{},true)}
export function makeBackup(store){return {app:'healthy-life',version:1,exportedAt:new Date().toISOString(),docs:clone(store.docs)}}
export function validateBackup(b){if(b?.app!=='healthy-life'||b.version!==1||!b.docs||typeof b.docs!=='object'||Array.isArray(b.docs))throw Error('不是健康人森 v1 備份');let out={};for(let [id,d] of Object.entries(b.docs)){if(!/^[a-zA-Z0-9_-]{1,150}$/.test(id)||['__proto__','constructor','prototype'].includes(id)||!d||typeof d.payload!=='object'||typeof d.deleted!=='boolean'||typeof d.rev!=='string'||!Number.isInteger(d.modified))throw Error('備份項目格式錯誤');if(!d.deleted&&!['profile','record','chunk','settings'].includes(d.payload.kind))throw Error('未知項目類型');if(!d.deleted&&d.payload.kind==='record'&&(!validDate(d.payload.date)||!['bp','body','lab','talk','visit','med','cycle','vaccine',...EXTRA_IDS].includes(d.payload.type)))throw Error('日期或類型錯誤');if(!d.deleted&&d.payload.kind==='chunk'&&(typeof d.payload.data!=='string'||d.payload.data.length>300000))throw Error('附件分段錯誤');out[id]=clone(d)}return out}
