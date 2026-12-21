export const config={apiKey:'AIzaSyCgNAxk9RaTDu7lVP79aVmy6qCOgZyqlpM',authDomain:'my-little-universe-e9327.firebaseapp.com',projectId:'my-little-universe-e9327',storageBucket:'my-little-universe-e9327.firebasestorage.app',messagingSenderId:'429347127588',appId:'1:429347127588:web:ed97f0e4e3b9a7274fb3b1'};
let promise;
export function initCloud(){return promise||=setup().catch(e=>{promise=null;throw e})}
async function setup(){
 const base='https://www.gstatic.com/firebasejs/10.14.1/';
 const [a,b,c]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
 const app=a.initializeApp(config,'healthyLife'),auth=b.getAuth(app),db=c.getFirestore(app);
 await b.setPersistence(auth,b.browserLocalPersistence);
 return {auth,listen:fn=>b.onAuthStateChanged(auth,fn),signIn:()=>b.signInWithPopup(auth,new b.GoogleAuthProvider()),signOut:()=>b.signOut(auth),
  watch:(user,fn,err)=>c.onSnapshot(c.collection(db,'healthyLife',user.uid,'items'),{includeMetadataChanges:true},s=>{if(!s.metadata.fromCache&&!s.metadata.hasPendingWrites)fn(Object.fromEntries(s.docs.map(d=>[d.id,d.data()])))},err),
  write:(user,id,doc,baseRev)=>c.runTransaction(db,async tx=>{if(auth.currentUser?.uid!==user.uid)throw Error('帳號已切換');const ref=c.doc(db,'healthyLife',user.uid,'items',id),s=await tx.get(ref),remote=s.exists()?s.data():null;if(remote?.rev===doc.rev)return {ok:true};if((remote?.rev??null)!==baseRev)return {ok:false,remote};if(auth.currentUser?.uid!==user.uid)throw Error('帳號已切換');tx.set(ref,doc);return {ok:true}})};
}
