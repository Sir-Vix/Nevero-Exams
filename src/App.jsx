import { BrowserRouter, Routes, Route, Link, useNavigate, useParams, useLocation } from "react-router-dom";
import { createContext, useContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./styles/Global.css";
import AuthGate from "./components/AuthGate.jsx";
import { supabase } from "./lib/supabase.js";

const Store = createContext(null);
const CORE_SUBJECTS = [
  { id: "arabic", name: "اللغة العربية", icon: "ع", tint: "rose" },
  { id: "english", name: "اللغة الإنجليزية", icon: "A", tint: "blue" },
  { id: "history", name: "التاريخ الوطني", icon: "⌛", tint: "gold" },
];
const SPECIALTY_OPTIONS = [
  { id: "programming", name: "البرمجة", icon: "</>", tint: "violet" },
  { id: "psychology", name: "علم النفس", icon: "◉", tint: "green" },
];
const subjectsFor = specialty => [...CORE_SUBJECTS, SPECIALTY_OPTIONS.find(s => s.id === specialty) || SPECIALTY_OPTIONS[0]];
const SUBJECT_DESIGNS = {
 arabic:{eyebrow:"اللغة والبيان",motto:"مساحة للكلمة والمعنى",motif:"مخطوطات · خط عربي · زخارف هندسية",fact:"تجمع اللغة العربية بين النحو والبلاغة والأدب وفنون التعبير.",featureTitle:"بلاغة وتعبير",featureText:"تعرّف على أساليب البيان والصور البلاغية وبناء الجملة العربية.",mark:"۞",pattern:"arabic"},
 english:{eyebrow:"LANGUAGE & LITERATURE",motto:"Words open new worlds",motif:"Books · Letters · Literature",fact:"تطوّر المادة مهارات القراءة والمفردات والقواعد والكتابة باللغة الإنجليزية.",featureTitle:"كلمة ومعنى",featureText:"اربط المفردات بسياقها وتدرّب على القراءة والقواعد والتعبير.",mark:"Aa",pattern:"english"},
 history:{eyebrow:"الذاكرة والتاريخ",motto:"حكايات الماضي تصنع فهم الحاضر",motif:"وثائق · خرائط · خط زمني",fact:"تدرس التاريخ من خلال الأحداث والشخصيات والأسباب والنتائج وتسلسل الزمن.",featureTitle:"خط زمني",featureText:"رتّب الأحداث واربط بين أسبابها ونتائجها لفهم الصورة التاريخية.",mark:"⌖",pattern:"history"},
 programming:{eyebrow:"CODE / LOGIC / BUILD",motto:"حوّل الفكرة إلى شيء يعمل",motif:"أكواد · شبكات · دوائر رقمية",fact:"تعتمد البرمجة على التفكير المنطقي والخوارزميات وكتابة تعليمات واضحة للحاسوب.",featureTitle:"كود برمجي",featureText:"حوّل المشكلة إلى خطوات منطقية ثم اكتب كودًا ينفّذ الحل.",mark:"{ }",pattern:"programming"},
 psychology:{eyebrow:"MIND & BEHAVIOR",motto:"افهم التفكير… تفهم السلوك",motif:"العقل · الإدراك · السلوك",fact:"يهتم علم النفس بفهم التفكير والانفعالات والتعلّم والسلوك الإنساني.",featureTitle:"العقل والسلوك",featureText:"اكتشف كيف تؤثر الذاكرة والانتباه والدوافع في تصرفات الإنسان.",mark:"◉",pattern:"psychology"}
};
const subjectDesign=id=>SUBJECT_DESIGNS[id]||SUBJECT_DESIGNS.arabic;
const TYPES = [
  ["multiple-choice","اختيار من متعدد"],["multiple-select","اختيار متعدد"],["true-false","صح أو خطأ"],
  ["short-answer","إجابة قصيرة"],["essay","مقالي"],["numeric","إجابة رقمية"],
  ["matching","توصيل"],["ordering","ترتيب"],["drawing","حل بالرسم"]
];
let activeStorageKey = "nevero-data";
function setActiveStorageUser(userId) {
  if (!userId) return;
  const key = `nevero-data:${userId}`;
  if (!localStorage.getItem(key) && !localStorage.getItem("nevero-data-owner")) {
    const legacy = localStorage.getItem("nevero-data");
    if (legacy) localStorage.setItem(key, legacy);
    localStorage.setItem("nevero-data-owner", userId);
  }
  activeStorageKey = key;
}
const seed = { questions: [], exams: [], attempts: [], drafts: [], sharedExams: [], lessons: {}, profile: null, settings: { theme: "light", onboardingComplete: false, notifications: { results: true, grading: true } } };
const readStore = () => { try { const saved=JSON.parse(localStorage.getItem(activeStorageKey) || "{}"); return { ...seed, ...saved, questions:Array.isArray(saved.questions)?saved.questions:[], exams:Array.isArray(saved.exams)?saved.exams:[], attempts:Array.isArray(saved.attempts)?saved.attempts:[], drafts:Array.isArray(saved.drafts)?saved.drafts:[], settings:{...seed.settings,...saved.settings,notifications:{...seed.settings.notifications,...saved.settings?.notifications}}, lessons:saved.lessons&&typeof saved.lessons==="object"?saved.lessons:{} }; } catch { return seed; } };
function AppProvider({children, userId, initialProfile}) {
  setActiveStorageUser(userId);
  const [data,setData] = useState(() => ({...readStore(), profile: initialProfile}));
  const latestData = useRef(data);
  latestData.current = data;
  const initialLocalSnapshot = useRef((()=>{const snapshot={...data};delete snapshot.profile;return JSON.stringify(snapshot);})());
  const [syncStatus,setSyncStatus] = useState("loading");
  const [syncTick,setSyncTick] = useState(0);
  const [appMode,setAppMode] = useState("student");
  const lastObservedData = useRef(data);
  const hydrated = useRef(false);
  const cloudWritable = useRef(false);
  const cloudUpdatedAt = useRef(null);
  const localChangedWhileOffline = useRef(localStorage.getItem(`nevero-sync-conflict:${userId}`) === "1");
  const saveDraft=useCallback(draft=>setData(d=>({...d,drafts:[{...draft,updatedAt:Date.now()},...d.drafts.filter(x=>x.examId!==draft.examId)]})),[]);
  const deleteDraft=useCallback(examId=>setData(d=>({...d,drafts:d.drafts.filter(x=>x.examId!==examId)})),[]);
  useEffect(()=>{const retrySync=()=>setSyncTick(value=>value+1);window.addEventListener("online",retrySync);return()=>window.removeEventListener("online",retrySync);},[]);

  useEffect(()=>{setData(current=>({...current,profile:initialProfile}));},[initialProfile]);

  // Load this account's cloud snapshot first. If no snapshot exists, migrate its
  // account-scoped local data once. The profile/role always comes from AuthGate.
  useEffect(()=>{
    let alive=true;
    if(cloudWritable.current)return;
    (async()=>{
      setSyncStatus(syncTick===0?"loading":"retrying");
      const {data:row,error}=await supabase.from("user_app_state").select("data, updated_at").eq("user_id",userId).maybeSingle();
      if(!alive)return;
      if(error){
        hydrated.current=true;
        cloudWritable.current=false;
        setSyncStatus("error");
        return;
      }
      // Never overwrite a cloud snapshot after an offline fetch failure if the user
      // has since changed local data. Keep both copies intact and require review.
      if(localChangedWhileOffline.current && row?.data && typeof row.data==="object"){
        hydrated.current=true;
        cloudWritable.current=false;
        localStorage.setItem(activeStorageKey,JSON.stringify(latestData.current));
        setSyncStatus("conflict");
        return;
      }
      if(row?.data && typeof row.data==="object"){
        const cloud=row.data;
        cloudUpdatedAt.current=row.updated_at;
        const merged={...seed,...cloud,profile:initialProfile,
          questions:Array.isArray(cloud.questions)?cloud.questions:[],
          exams:Array.isArray(cloud.exams)?cloud.exams:[],
          attempts:Array.isArray(cloud.attempts)?cloud.attempts:[],
          drafts:Array.isArray(cloud.drafts)?cloud.drafts:[],
          sharedExams:Array.isArray(cloud.sharedExams)?cloud.sharedExams:[],
          lessons:cloud.lessons&&typeof cloud.lessons==="object"?cloud.lessons:{},
          settings:{...seed.settings,...cloud.settings,notifications:{...seed.settings.notifications,...cloud.settings?.notifications}}
        };
        setData(merged);
        localStorage.setItem(activeStorageKey,JSON.stringify(merged));
      } else {
        const firstSnapshot={...latestData.current};
        delete firstSnapshot.profile;
        const {data:savedAt,error:insertError}=await supabase.rpc("save_user_app_state",{p_data:firstSnapshot,p_expected_updated_at:null});
        if(!alive)return;
        if(insertError){hydrated.current=true;cloudWritable.current=false;localChangedWhileOffline.current=true;localStorage.setItem(`nevero-sync-conflict:${userId}`,"1");setSyncStatus("error");return;}
        cloudUpdatedAt.current=savedAt;
      }
      hydrated.current=true;
      cloudWritable.current=true;
      localChangedWhileOffline.current=false;
      localStorage.removeItem(`nevero-sync-conflict:${userId}`);
      setSyncStatus("saved");
    })();
    return ()=>{alive=false;};
  },[userId,syncTick]);

  useEffect(()=>{
    document.documentElement.dataset.theme=data.settings.theme||"light";
    const dataChangedSinceLastEffect = lastObservedData.current !== data;
    lastObservedData.current = data;
    if(!hydrated.current){
      const localSnapshot={...data};delete localSnapshot.profile;
      if(JSON.stringify(localSnapshot)!==initialLocalSnapshot.current){localChangedWhileOffline.current=true;localStorage.setItem(`nevero-sync-conflict:${userId}`,"1");}
      return;
    }
    localStorage.setItem(activeStorageKey,JSON.stringify(data));
    if(!cloudWritable.current){
      if(dataChangedSinceLastEffect && (syncStatus==="error" || syncStatus==="conflict")){localChangedWhileOffline.current=true;localStorage.setItem(`nevero-sync-conflict:${userId}`,"1");}
      return;
    }
    setSyncStatus("saving");
    const timer=window.setTimeout(async()=>{
      const snapshot={...data};
      delete snapshot.profile;
      const {data:savedAt,error}=await supabase.rpc("save_user_app_state",{p_data:snapshot,p_expected_updated_at:cloudUpdatedAt.current});
      if(error){cloudWritable.current=false;localChangedWhileOffline.current=true;localStorage.setItem(`nevero-sync-conflict:${userId}`,"1");setSyncStatus("conflict");}
      else {cloudUpdatedAt.current=savedAt;setSyncStatus("saved");}
    },700);
    return ()=>window.clearTimeout(timer);
  },[data,userId,syncTick]);
  const value = useMemo(()=>({
    ...data,
    syncStatus,
    appMode,
    toggleAppMode:()=>setAppMode(m=>m==="student"?"admin":"student"),
    resolveSyncConflict:async()=>{if(syncStatus!=="conflict")return;const snapshot={...data};delete snapshot.profile;const {data:latest,error:readError}=await supabase.from("user_app_state").select("updated_at").eq("user_id",userId).maybeSingle();if(readError){setSyncStatus("error");return;}const {data:savedAt,error}=await supabase.rpc("save_user_app_state",{p_data:snapshot,p_expected_updated_at:latest?.updated_at??null});if(error){setSyncStatus("conflict");return;}cloudUpdatedAt.current=savedAt;localStorage.removeItem(`nevero-sync-conflict:${userId}`);localChangedWhileOffline.current=false;cloudWritable.current=true;setSyncStatus("saved");},
    addQuestion:q=>setData(d=>({...d,questions:[{...q,id:crypto.randomUUID(),createdAt:Date.now()},...d.questions]})),
    updateQuestion:q=>setData(d=>({...d,questions:d.questions.map(x=>x.id===q.id?q:x)})),
    deleteQuestion:id=>setData(d=>({...d,questions:d.questions.filter(q=>q.id!==id),exams:d.exams.map(e=>({...e,questionIds:e.questionIds.filter(qid=>qid!==id)}))})),
    addExam:e=>setData(d=>({...d,exams:[{...e,id:crypto.randomUUID(),createdAt:Date.now(),ownerId:d.profile?.id||"local-owner",ownerName:d.profile?.name||"المستخدم"},...d.exams]})),
    deleteExam:id=>setData(d=>{const exam=d.exams.find(item=>item.id===id);const copiedIds=exam?.sharedCopy?exam.questionIds:[];return {...d,exams:d.exams.filter(e=>e.id!==id),questions:d.questions.filter(q=>!copiedIds.includes(q.id)),drafts:d.drafts.filter(draft=>draft.examId!==id)};}),
    addAttempt:a=>setData(d=>({...d,attempts:[{...a,id:crypto.randomUUID(),createdAt:Date.now()},...d.attempts]})),
    copySharedExam:shared=>setData(d=>{const questions=(shared.questions||[]).map(q=>({...q,sharedCopy:true,remoteQuestionId:q.id,id:crypto.randomUUID()}));const examId=crypto.randomUUID();return {...d,questions:[...questions,...d.questions],exams:[{id:examId,title:shared.title,subject:shared.subject,lesson:shared.lesson||"",duration:shared.duration,questionIds:questions.map(q=>q.id),createdAt:Date.now(),ownerId:d.profile?.id,ownerName:d.profile?.name,sharedCopy:true,remoteExamId:shared.id},...d.exams]};}),
    saveDraft,
    deleteDraft,
    updateAttempt:a=>setData(d=>({...d,attempts:d.attempts.map(x=>x.id===a.id?a:x)})),
    setProfile:profile=>setData(d=>({...d,profile:{...profile,id:d.profile?.id||crypto.randomUUID(),role:"student"},settings:{...d.settings,onboardingComplete:false}})),
    updateProfile:profile=>setData(d=>({...d,profile:{...d.profile,...profile}})),
    updateSettings:settings=>setData(d=>({...d,settings:{...d.settings,...settings}})),
    saveLessons:(subject,lessons)=>setData(d=>({...d,lessons:{...d.lessons,[subject]:lessons}})),
    exportBackup:()=>JSON.stringify(data,null,2),
    importBackup:backup=>setData({...seed,...backup,profile:initialProfile,questions:Array.isArray(backup.questions)?backup.questions:[],exams:Array.isArray(backup.exams)?backup.exams:[],attempts:Array.isArray(backup.attempts)?backup.attempts:[],drafts:Array.isArray(backup.drafts)?backup.drafts:[],lessons:backup.lessons&&typeof backup.lessons==="object"?backup.lessons:{},settings:{...seed.settings,...backup.settings,notifications:{...seed.settings.notifications,...backup.settings?.notifications}}})
  }),[data,saveDraft,deleteDraft,syncStatus,appMode,userId]);
  if(syncStatus==="loading") return <div className="setup-screen" dir="rtl"><div className="setup-card"><h2>جاري تحميل بيانات حسابك...</h2><p>بنجهّز بياناتك المحلية والسحابية قبل فتح التطبيق.</p></div></div>;
  return <Store.Provider value={value}>{children}</Store.Provider>;
}
const useStore=()=>useContext(Store);
const subjectName=id=>subjectsFor(readStore().profile?.specialty).find(s=>s.id===id)?.name||SPECIALTY_OPTIONS.find(s=>s.id===id)?.name||"كل المواد";
function Shell({children,title,subtitle,actions}) {
  const location=useLocation(),store=useStore(),navigate=useNavigate();
  const isAdmin=store.profile?.role==="admin";
  const lastAttempt=store.attempts[0];
  const lastDraft=store.drafts[0];
  const draftExam=lastDraft&&store.exams.find(e=>e.id===lastDraft.examId);
  const lastExam=store.exams[0];
  const activity=lastDraft&&draftExam?{label:`استكمال ${draftExam.title}`,to:`/take/${draftExam.id}`,meta:"محاولة غير مكتملة"}:lastAttempt?{label:lastAttempt.title,to:`/attempts/${lastAttempt.id}`,meta:lastAttempt.pending?"بانتظار التصحيح":"آخر امتحان تم تسليمه"}:lastExam?{label:lastExam.title,to:`/exams/${lastExam.id}`,meta:"آخر امتحان أُنشئ"}:null;
  const pending=store.attempts.filter(a=>a.pending).length;
  return <div className="app-shell" dir="rtl">
    <aside className="sidebar">
      <Link to="/" className="brand"><span className="brand-mark">N</span><span>NEVERO<small>EXAMS</small></span></Link>
      <div className="side-label">التنقل</div>
      <Link className={location.pathname==="/"?"nav-link active":"nav-link"} to="/"><i>⌂</i> الرئيسية</Link>
      <Link className={location.pathname==="/statistics"?"nav-link active":"nav-link"} to="/statistics"><i>▥</i> التقدم والإحصائيات</Link>
      <Link className={location.pathname.startsWith("/mistakes")?"nav-link active":"nav-link"} to="/mistakes"><i>↻</i> الأخطاء والمراجعة</Link>
      <Link className={location.pathname==="/shared"?"nav-link active":"nav-link"} to="/shared"><i>⇄</i> الامتحانات المشتركة</Link>
      <details className="sidebar-notifications"><summary className="nav-link"><i>♧</i> الإشعارات <span className="side-count">{pending}</span></summary><div className="sidebar-popover"><b>مركز الإشعارات</b><p>{pending?`${pending} محاولة بانتظار التصحيح اليدوي.`:"مفيش إشعارات جديدة حاليًا."}</p><small>سيظهر هنا تنبيه النتائج والمزامنة والتصحيح.</small></div></details>
      {isAdmin&&store.appMode==="admin"&&<><div className="side-label side-label-spaced">إدارة النظام</div><Link className={location.pathname.startsWith("/grading")?"nav-link active":"nav-link"} to="/grading/latest"><i>✓</i> تصحيح الإجابات <span className="side-count">{pending}</span></Link></>}<div className="side-label side-label-spaced">متابعتك</div>
      <div className="sidebar-activity">{activity?<><small>{activity.meta}</small><Link to={activity.to}>{activity.label} ←</Link></>:<><small>آخر نشاط</small><span>ابدأ أول امتحان وهيظهر نشاطك هنا.</span></>}</div>
      <div className="sidebar-sync"><span className={`sync-dot ${store.syncStatus==="error"?"sync-error":""}`}/><div><b>{store.syncStatus==="loading"?"جاري تحميل بياناتك":store.syncStatus==="saving"?"جاري المزامنة":store.syncStatus==="error"?"تعذرت المزامنة":"متزامن مع السحابة"}</b><small>{store.syncStatus==="error"?"بياناتك المحلية ما زالت محفوظة":"حفظ محلي ونسخة سحابية"}</small></div></div>
      <div className="sidebar-utility"><Link to="/settings" className="nav-link"><i>⚙</i> الإعدادات والحساب</Link><Link to="/help" className="nav-link"><i>?</i> المساعدة</Link><button type="button" className="nav-link auth-logout" onClick={async()=>{await supabase.auth.signOut();}}><i>↪</i> تسجيل الخروج</button></div>
      <div className="sidebar-bottom"><div className="profile-avatar">{store.profile?.name?.[0]||"م"}</div><div><b>{store.profile?.name||"حساب محلي"}</b><small>حسابك على هذا الجهاز</small></div><span className="online-dot"/></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="crumb"><button className="back-link" onClick={()=>window.history.length>1?navigate(-1):navigate("/")}>← رجوع</button> NEVERO <span>/</span> {title||"الرئيسية"}</div><div className="top-actions">{isAdmin&&<button type="button" className={`mode-toggle ${store.appMode==='admin'?'admin-active':''}`} onClick={store.toggleAppMode}>{store.appMode==="admin"?"Admin Mode · الرجوع للطالب":"Student Mode · تفعيل الإدارة"}</button>}<span className="local-pill"><i/> {store.syncStatus==="loading"?"تحميل البيانات":store.syncStatus==="saving"?"مزامنة...":store.syncStatus==="error"?"مزامنة متوقفة":store.syncStatus==="conflict"?"تعارض مزامنة — احتفظ بنسخة احتياطية":store.syncStatus==="retrying"?"إعادة الاتصال بالسحابة...":"متزامن سحابيًا"}</span><div className="mini-avatar">{store.profile?.name?.[0]||"م"}</div></div></header>
      <div className={`page-wrap ${isAdmin&&store.appMode==="admin"?"admin-mode-active":""}`}>{isAdmin&&store.appMode==="admin"&&<div className="admin-mode-banner"><b>Admin Mode</b><span>أنت تستخدم صلاحيات المسؤول. التحقق من الصلاحيات يتم من قاعدة البيانات.</span></div>}{(title||subtitle||actions)&&<div className="page-heading"><div>{title&&<h1>{title}</h1>}{subtitle&&<p>{subtitle}</p>}</div>{actions}</div>}{children}</div>
      <footer>NEVERO EXAMS <span>منصة الاختبارات والتقييم</span></footer>
    </main>
  </div>;
}
function Button({to,onClick,children,variant="primary",type="button",disabled=false}) {
  return to?<Link className={`btn ${variant}`} to={to}>{children}</Link>:<button className={`btn ${variant}`} type={type} onClick={onClick} disabled={disabled}>{children}</button>;
}
function Stat({label,value,icon,tint}) { return <div className="stat-card"><div className={`stat-icon ${tint||""}`}>{icon}</div><div><small>{label}</small><strong>{value}</strong></div></div>; }
function Home() {
 const store=useStore();
 const {questions,exams,attempts}=store;
 return <Shell title="الرئيسية" subtitle="كل أدواتك للامتحانات والتقييم في مكان واحد.">
   <Tour/>
   <section className="welcome-panel"><div><span className="eyebrow">مساحة الامتحانات والتقييم</span><h2>{new Date().getHours()<12?"صباح النشاط":new Date().getHours()<18?"يومك الدراسي ماشي إزاي؟":"مساء الإنجاز"} في <em>Nevero</em></h2><p>{attempts.length?`آخر إنجاز ليك: ${attempts[0].title}. كمّل تقدمك وراجع نتائجك.`:"ابدأ ببناء بنك أسئلتك، وجهّز أول امتحان، وخلي تقدمك يظهر قدامك."}</p><div className="welcome-actions"><Button to="#subjects" onClick={()=>document.getElementById("subjects")?.scrollIntoView({behavior:"smooth"})}>اختار مادة وابدأ</Button><Button to="/statistics" variant="light">متابعة التقدم</Button></div></div><div className="welcome-art"><div className="art-sheet"><b>EXAM</b><span>✓</span><span>✓</span><span>•••</span></div><div className="art-orbit">N</div></div></section>

   <div className="section-head"><div><h2>المواد الدراسية</h2><p>اختار المادة عشان تدخل على أدواتها.</p></div></div>
   <div className="subject-grid" id="subjects">{subjectsFor(store.profile?.specialty).map(s=><Link to={`/subject/${s.id}`} className={`subject-tile subject-tile-${s.id}`} key={s.id}><div className={`subject-icon ${s.tint}`}>{s.icon}</div><div className="subject-tile-copy"><b>{s.name}</b><small>{questions.filter(q=>q.subject===s.id).length} سؤال في البنك</small><em>{subjectDesign(s.id).fact}</em></div><SubjectMotif subject={s.id} compact/><span className="tile-arrow">←</span></Link>)}</div>
   <div className="home-followup-grid"><section className="detail-panel"><h3>كمّل من حيث توقفت</h3>{store.drafts[0]&&store.exams.find(e=>e.id===store.drafts[0].examId)?<><p className="muted">عندك محاولة محفوظة تقدر ترجع لها في أي وقت.</p><Button to={`/take/${store.drafts[0].examId}`}>استكمال الامتحان ←</Button></>:<><p className="muted">ادخل على أي مادة لعرض بنك أسئلتها وامتحاناتها ومكتبتها.</p><Button to="/statistics" variant="soft">عرض تقدمي</Button></>}</section><section className="detail-panel"><h3>آخر نشاط</h3>{attempts[0]?<><b>{attempts[0].title}</b><p className="muted">{attempts[0].pending?"بانتظار التصحيح":"تم تسليم الامتحان"}</p><Button to={`/attempts/${attempts[0].id}`} variant="outline">عرض المحاولة</Button></>:<p className="muted">لسه مفيش نشاط. أول محاولة هتظهر هنا.</p>}</section></div>
 </Shell>;
}
function SubjectMotif({subject,compact=false}){const d=subjectDesign(subject);return <div className={`subject-motif motif-${d.pattern} ${compact?"compact":""}`} aria-hidden="true"><span className="motif-mark">{d.mark}</span><span className="motif-caption">{d.motif}</span><i/><i/><i/></div>}
function Subject() {
 const {subjectName:id}=useParams(); const store=useStore(); const {questions,exams}=store; const s=subjectsFor(store.profile?.specialty).find(x=>x.id===id);const d=subjectDesign(id);
 if(!s)return <NotFound/>;
 const subjectQuestions=questions.filter(q=>q.subject===id),subjectExams=exams.filter(e=>e.subject===id);
 return <Shell title={s.name} subtitle="مساحة مستقلة بتصميم وأدوات تناسب طبيعة المادة.">
   <section className={`subject-hub subject-theme-${id}`}>
    <div className="subject-hub-copy"><span className="subject-eyebrow">{d.eyebrow}</span><div className="subject-hub-title"><span className={`subject-icon large ${s.tint}`}>{s.icon}</span><div><h2>{s.name}</h2><p>{d.motto}</p></div></div><div className="subject-hub-stats"><span><b>{subjectQuestions.length}</b> سؤال في البنك</span><span><b>{subjectExams.length}</b> امتحان</span></div><div className="subject-hub-actions"><Link to={`/questions?subject=${id}`}>افتح بنك الأسئلة <b>←</b></Link><Link to={`/exams?subject=${id}`}>تصفح الامتحانات <b>←</b></Link><Link to={`/subject/${id}/library`}>مكتبة الامتحانات <b>←</b></Link></div></div>
    <SubjectMotif subject={id}/>
   </section>
   <div className="subject-section-label"><span>مساحة المادة</span><small>كل جزء واخد نفس الهوية البصرية</small></div>
   <div className={`quick-grid subject-quick-grid subject-theme-${id}`}>
    <Quick subject={id} to={`/questions?subject=${id}`} icon="▤" title="بنك الأسئلة" text="أنشئ الأسئلة ونظّمها حسب الدروس"/>
    <Quick subject={id} to={`/exams?subject=${id}`} icon="▣" title="الامتحانات" text="جهّز امتحان جديد أو ابدأ الحل"/>
    <Quick subject={id} to={`/mistakes?subject=${id}`} icon="↻" title="الأخطاء والمراجعة" text="ارجع للأسئلة اللي محتاجة مراجعة"/><Quick subject={id} to={`/subject/${id}/library`} icon="▧" title="مكتبة الامتحانات" text="محاولاتك ونتائجك في المادة دي"/>
    <Quick subject={id} to="/statistics" icon="▥" title="الأداء والإحصائيات" text="تابع تطور مستواك ونتائجك"/>
   </div>
   <div className={`subject-note subject-theme-${id}`}><SubjectMotif subject={id} compact/><div><b>{d.featureTitle}</b><p>{d.featureText}</p></div></div>
 </Shell>;
}
function Quick({to,icon,title,text,subject=""}){return <Link className={`quick-card ${subject?`subject-quick-${subject}`:""}`} to={to}><span>{icon}</span><div><b>{title}</b><small>{text}</small></div><i>←</i></Link>}
function Empty({title,text,action}){return <div className="empty-state"><div className="empty-symbol">◇</div><h3>{title}</h3><p>{text}</p>{action}</div>}
function ExamRow({exam}){return <div className={`list-row subject-exam-row subject-exam-row-${exam.subject}`}><div className="row-icon">{subjectsFor(readStore().profile?.specialty).find(s=>s.id===exam.subject)?.icon||"▣"}</div><div className="row-main"><b>{exam.title} {exam.sharedCopy&&<span className="type-chip">نسخة مستوردة</span>}</b><small>{subjectName(exam.subject)} · {exam.lesson?`${exam.lesson} · `:""}{exam.questionIds.length} سؤال · {exam.duration} دقيقة {exam.sharedCopy?`· من ${exam.ownerName||"مستخدم آخر"}`:""}</small></div><Button to={`/exams/${exam.id}`} variant="outline">فتح الامتحان</Button></div>}
function Questions() {
 const store=useStore(),loc=useLocation(),params=new URLSearchParams(loc.search),[subject,setSubject]=useState(params.get("subject")||"all"),[type,setType]=useState("all"),[lessonFilter,setLessonFilter]=useState("all"),[query,setQuery]=useState("");
 useEffect(()=>setSubject(params.get("subject")||"all"),[loc.search]);
 if(subject==="all")return <NotFound/>;
 const list=store.questions.filter(q=>(subject==="all"||q.subject===subject)&&(type==="all"||q.type===type)&&(lessonFilter==="all"||q.lesson===lessonFilter)&&q.text.toLowerCase().includes(query.toLowerCase()));
 const subjectInfo=subjectsFor(store.profile?.specialty).find(x=>x.id===subject);if(!subjectInfo)return <NotFound/>;return <Shell title="بنك الأسئلة" subtitle="أنشئ أسئلتك ونظّمها واستخدمها في امتحاناتك." actions={<Button to={`/questions/new?subject=${subject}`}>＋ سؤال جديد</Button>}>
  {subjectInfo&&<div className={`subject-context-strip subject-theme-${subject}`}><SubjectMotif subject={subject} compact/><div><b>{subjectInfo.name} · بنك الأسئلة</b><small>{subjectDesign(subject).motif}</small></div><span>{list.length} سؤال</span></div>}
  <div className={`filter-bar ${subjectInfo?`subject-filter-${subject}`:""}`}><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ابحث في نص السؤال..."/><input value={subjectInfo?.name||subjectName(subject)} readOnly aria-label="المادة"/><select value={type} onChange={e=>setType(e.target.value)}><option value="all">كل الأنواع</option>{TYPES.map(t=><option key={t[0]} value={t[0]}>{t[1]}</option>)}</select><select value={lessonFilter} onChange={e=>setLessonFilter(e.target.value)}><option value="all">كل الدروس</option>{[...new Set(store.questions.filter(q=>q.subject===subject).map(q=>q.lesson).filter(Boolean))].map(x=><option key={x} value={x}>{x}</option>)}</select></div>
  <div className="result-caption">عرض {list.length} من {store.questions.filter(q=>q.subject===subject).length} سؤال</div>
  <div className={`question-list ${subjectInfo?`subject-question-list subject-theme-${subject}`:""}`}>{list.map(q=><div className={`question-card ${subjectInfo?`question-card-${subject}`:""}`} key={q.id}><div className="question-card-top"><span className="type-chip">{TYPES.find(t=>t[0]===q.type)?.[1]}</span><span className="marks-chip">{q.marks} درجات</span></div><h3>{q.text}</h3><div className="question-meta"><span>{subjectName(q.subject)}</span><span>{q.lesson||"بدون درس محدد"}</span></div><div className="card-actions">{q.sharedCopy?<span className="type-chip">سؤال من نسخة مشتركة</span>:<><Button to={`/questions/${q.id}/edit`} variant="ghost">تعديل</Button><ConfirmAction label="حذف" message="متأكد إنك عايز تحذف السؤال؟" onConfirm={()=>store.deleteQuestion(q.id)} variant="danger"/></>}</div></div>)}
  {!list.length&&<Empty title="مفيش أسئلة مطابقة" text="ابدأ بإضافة سؤال جديد أو غيّر خيارات البحث." action={<Button to={`/questions/new?subject=${subject}`}>＋ إنشاء سؤال</Button>}/>}</div>
 </Shell>;
}
function QuestionEditor() {
 const store=useStore(),nav=useNavigate(),loc=useLocation(),{questionId}=useParams(),old=store.questions.find(q=>q.id===questionId),originSubject=new URLSearchParams(loc.search).get("subject")||old?.subject||"arabic";
 const [type,setType]=useState(old?.type||"multiple-choice"),[subject,setSubject]=useState(old?.subject||originSubject),[text,setText]=useState(old?.text||""),[marks,setMarks]=useState(old?.marks||1),[lesson,setLesson]=useState(old?.lesson||""),[partial,setPartial]=useState(old?.partial??true),[error,setError]=useState("");
 const [options,setOptions]=useState(old?.options||[{text:"",correct:true},{text:"",correct:false}]),[answer,setAnswer]=useState(old?.answer ?? (old?.type==="true-false"?"true":"")),[tolerance,setTolerance]=useState(old?.tolerance||0),[pairs,setPairs]=useState(old?.pairs||[{left:"",right:""},{left:"",right:""}]),[items,setItems]=useState(old?.items||["","",""]);
 function save(e){e.preventDefault();setError("");if(!text.trim())return setError("اكتب نص السؤال.");if(!lesson.trim())return setError("اختار عنوان الدرس المرتبط بالسؤال.");if(!marks||marks<1)return setError("حدد درجة صحيحة للسؤال.");
 if(["multiple-choice","multiple-select"].includes(type)){if(options.filter(x=>x.text.trim()).length<2||!options.some(x=>x.correct))return setError("أضف اختيارين على الأقل وحدد الإجابة الصحيحة.");if(type==="multiple-choice"&&options.filter(x=>x.correct).length!==1)return setError("اختار إجابة صحيحة واحدة.");}
 if(type==="matching"&&pairs.some(x=>!x.left.trim()||!x.right.trim()))return setError("أكمل عناصر التوصيل.");
 if(type==="ordering"&&items.filter(x=>x.trim()).length<2)return setError("أضف عنصرين على الأقل.");
 if(["short-answer","essay","numeric"].includes(type)&&!String(answer).trim())return setError("أضف الإجابة النموذجية.");
 const q={id:old?.id,type,subject,text:text.trim(),marks:Number(marks),lesson:lesson.trim(),grading:"admin",partial,options:options.filter(x=>x.text.trim()),answer,tolerance:Number(tolerance),pairs,items:items.filter(x=>x.trim())};
 old?store.updateQuestion(q):store.addQuestion(q);if(lesson.trim()&&!((store.lessons[subject]||[]).includes(lesson.trim())))store.saveLessons(subject,[...(store.lessons[subject]||[]),lesson.trim()]);nav(`/questions?subject=${subject}`);
 }
 if(old?.sharedCopy)return <Shell title="نسخة سؤال مشتركة" subtitle="الأسئلة المنسوخة من امتحان طالب آخر لا تعدّل النسخة الأصلية."><div className="detail-panel"><h3>السؤال محفوظ كجزء من نسخة امتحان</h3><p className="muted">تقدر تستخدمه في حل النسخة، لكن تعديل السؤال من بنك الأسئلة غير متاح حتى لا تتأثر نسخة الامتحان المنقولة.</p><Button to={`/shared`}>العودة للامتحانات المشتركة</Button></div></Shell>;
 const changeOption=(i,k,v)=>setOptions(a=>a.map((x,j)=>j===i?{...x,[k]:v}:x));
 return <Shell title={old?"تعديل السؤال":"إنشاء سؤال جديد"} subtitle="أدخل بيانات السؤال وحدد إجابته ودرجته.">
 <form className={`form-panel subject-editor-form subject-theme-${subject}`} onSubmit={save}>
  <div className="subject-editor-preview"><SubjectMotif subject={subject} compact/><div><b>{subjectName(subject)}</b><small>{subjectDesign(subject).motto}</small></div><span>هوية السؤال</span></div>
  <div className="form-grid"><label>المادة<input value={subjectName(subject)} readOnly/></label><label>نوع السؤال<select value={type} onChange={e=>{setType(e.target.value);setAnswer(e.target.value==="true-false"?"true":"")}}>{TYPES.map(t=><option key={t[0]} value={t[0]}>{t[1]}</option>)}</select></label><label className="span-2">نص السؤال<textarea rows="3" value={text} onChange={e=>setText(e.target.value)} placeholder="اكتب السؤال بوضوح..."/></label><label>الدرجة<input type="number" min="1" value={marks} onChange={e=>setMarks(e.target.value)}/></label><label>عنوان الدرس<input list="lesson-options" value={lesson} onChange={e=>setLesson(e.target.value)} placeholder="اختار درسًا أو اكتب عنوانًا جديدًا"/><datalist id="lesson-options">{(store.lessons[subject]||[]).map(x=><option key={x} value={x}/>)}</datalist></label></div>
  {["multiple-choice","multiple-select"].includes(type)&&<div className="dynamic-fields"><h3>الاختيارات</h3><p>حدد الإجابة الصحيحة من الدائرة أو المربع.</p>{options.map((o,i)=><div className="option-edit" key={i}><input type={type==="multiple-choice"?"radio":"checkbox"} name="correct" checked={o.correct} onChange={()=>changeOption(i,"correct",type==="multiple-choice"?true:!o.correct)}/><input value={o.text} onChange={e=>changeOption(i,"text",e.target.value)} placeholder={`الاختيار ${i+1}`}/><button type="button" className="icon-btn" onClick={()=>setOptions(a=>a.filter((_,j)=>i!==j))}>×</button></div>)}<Button variant="soft" onClick={()=>setOptions(a=>[...a,{text:"",correct:false}])}>＋ إضافة اختيار</Button></div>}
  {type==="true-false"&&<label className="field-label">الإجابة الصحيحة<select value={answer} onChange={e=>setAnswer(e.target.value)}><option value="true">صح</option><option value="false">خطأ</option></select></label>}
  {["short-answer","essay","numeric"].includes(type)&&<div className="dynamic-fields"><label>{type==="numeric"?"الإجابة الرقمية": "الإجابة النموذجية"}{type==="essay"?<textarea rows="3" value={answer} onChange={e=>setAnswer(e.target.value)}/>:<input value={answer} onChange={e=>setAnswer(e.target.value)}/>}</label>{type==="numeric"&&<label>هامش الخطأ المقبول<input type="number" min="0" step="any" value={tolerance} onChange={e=>setTolerance(e.target.value)}/></label>}</div>}
  {type==="matching"&&<div className="dynamic-fields"><h3>عناصر التوصيل</h3>{pairs.map((p,i)=><div className="pair-row" key={i}><input value={p.left} onChange={e=>setPairs(a=>a.map((x,j)=>i===j?{...x,left:e.target.value}:x))} placeholder="العنصر"/><span>↔</span><input value={p.right} onChange={e=>setPairs(a=>a.map((x,j)=>i===j?{...x,right:e.target.value}:x))} placeholder="المقابل"/><button type="button" className="icon-btn" onClick={()=>setPairs(a=>a.filter((_,j)=>i!==j))}>×</button></div>)}<Button variant="soft" onClick={()=>setPairs(a=>[...a,{left:"",right:""}])}>＋ إضافة زوج</Button></div>}
  {type==="ordering"&&<div className="dynamic-fields"><h3>العناصر بالترتيب الصحيح</h3>{items.map((v,i)=><div className="option-edit" key={i}><b>{i+1}</b><input value={v} onChange={e=>setItems(a=>a.map((x,j)=>i===j?e.target.value:x))} placeholder={`العنصر ${i+1}`}/><button type="button" className="icon-btn" onClick={()=>setItems(a=>a.filter((_,j)=>i!==j))}>×</button></div>)}<Button variant="soft" onClick={()=>setItems(a=>[...a,""])}>＋ إضافة عنصر</Button></div>}
  {type==="drawing"&&<label className="field-label">نموذج الإجابة / وصف الرسم المتوقع<textarea rows="3" value={answer} onChange={e=>setAnswer(e.target.value)} placeholder="اكتب العناصر أو الخطوات الأساسية التي يجب أن تظهر في الرسم..."/></label>}
  {(type==="essay"||type==="drawing")&&<p className="muted">سيتم تصحيح هذا السؤال يدويًا بواسطة المسؤول (Admin)، مع إمكانية منح درجات جزئية.</p>}
  <label className="check-line"><input type="checkbox" checked={partial} onChange={e=>setPartial(e.target.checked)}/> السماح بالدرجات الجزئية</label>
  {error&&<p className="form-error" role="alert">{error}</p>}<div className="form-actions"><Button variant="outline" to={`/questions?subject=${subject}`}>إلغاء</Button><Button type="submit">حفظ السؤال</Button></div>
 </form></Shell>;
}
function Exams(){const store=useStore(),loc=useLocation(),subject=new URLSearchParams(loc.search).get("subject")||"all";const list=store.exams.filter(e=>e.subject===subject),info=subjectsFor(store.profile?.specialty).find(x=>x.id===subject);if(!info)return <NotFound/>;return <Shell title="الامتحانات" subtitle="أنشئ امتحانات من بنك الأسئلة أو ابدأ حل امتحان جاهز." actions={<Button to={`/exams/new?subject=${subject}`}>＋ إنشاء امتحان</Button>}>{info&&<div className={`subject-context-strip subject-theme-${subject}`}><SubjectMotif subject={subject} compact/><div><b>{info.name} · مكتبة الامتحانات</b><small>{subjectDesign(subject).motto}</small></div><span>{list.length} امتحان</span></div>}<div className={`simple-list ${info?`subject-exam-list subject-theme-${subject}`:""}`}>{list.map(e=><ExamRow key={e.id} exam={e}/>) }{!list.length&&<Empty title="لسه مفيش امتحانات" text="أنشئ مجموعة أسئلة أولًا، وبعدها جهّز امتحانك." action={<Button to={`/exams/new?subject=${subject}`}>إنشاء امتحان</Button>}/>}</div></Shell>}
function ExamEditor(){const store=useStore(),nav=useNavigate(),loc=useLocation();const initialSubject=new URLSearchParams(loc.search).get("subject")||"arabic";const [title,setTitle]=useState(""),[subject,setSubject]=useState(initialSubject),[lessonFilter,setLessonFilter]=useState("all"),[duration,setDuration]=useState(30),[selected,setSelected]=useState([]),[random,setRandom]=useState(false),[error,setError]=useState("");
 useEffect(()=>{setSubject(initialSubject);setSelected([]);setLessonFilter("all")},[initialSubject]);
 const qs=store.questions.filter(q=>!q.sharedCopy&&q.subject===subject&&(lessonFilter==="all"||q.lesson===lessonFilter));
 function save(e){e.preventDefault();setError("");if(!title.trim())return setError("اكتب اسم الامتحان.");if(!selected.length)return setError("اختار سؤال واحد على الأقل.");const ordered=random?[...selected].sort(()=>Math.random()-.5):selected;store.addExam({title,subject,lesson:lessonFilter==="all"?"":lessonFilter,duration:Number(duration),questionIds:ordered});nav(`/exams?subject=${subject}`);}
 return <Shell title="إنشاء امتحان" subtitle="اختار المادة والأسئلة وحدد وقت الامتحان."><form className={`form-panel subject-editor-form subject-theme-${subject}`} onSubmit={save}><div className="subject-editor-preview"><SubjectMotif subject={subject} compact/><div><b>{subjectName(subject)}</b><small>{subjectDesign(subject).motto}</small></div><span>تصميم ورقة الامتحان</span></div><div className="form-grid"><label>اسم الامتحان<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="مثال: اختبار الوحدة الأولى"/></label><label>المادة<input value={subjectName(subject)} readOnly/></label><label>الدرس<select value={lessonFilter} onChange={e=>{setLessonFilter(e.target.value);setSelected([])}}><option value="all">كل دروس المادة</option>{(store.lessons[subject]||[]).map(x=><option key={x} value={x}>{x}</option>)}</select></label><label>المدة بالدقائق<input type="number" min="1" value={duration} onChange={e=>setDuration(e.target.value)}/></label><label className="check-line"><input type="checkbox" checked={random} onChange={e=>setRandom(e.target.checked)}/> ترتيب الأسئلة عشوائيًا</label></div><div className="dynamic-fields"><div className="section-head"><div><h3>اختيار الأسئلة</h3><p>حدد الأسئلة اللي هتدخل في الامتحان ({selected.length} مختار).</p></div><Button variant="soft" onClick={()=>setSelected(qs.map(q=>q.id))}>اختيار الكل</Button></div>{qs.map(q=><label className="select-question" key={q.id}><input type="checkbox" checked={selected.includes(q.id)} onChange={e=>setSelected(a=>e.target.checked?[...a,q.id]:a.filter(x=>x!==q.id))}/><span><b>{q.text}</b><small>{TYPES.find(t=>t[0]===q.type)?.[1]} · {q.marks} درجات</small></span></label>)}{!qs.length&&<p className="muted">مفيش أسئلة للمادة دي. أضف أسئلة الأول من بنك الأسئلة.</p>}</div>{error&&<p className="form-error" role="alert">{error}</p>}<div className="form-actions"><Button to={`/exams?subject=${subject}`} variant="outline">إلغاء</Button><Button type="submit" disabled={!selected.length}>إنشاء الامتحان</Button></div></form></Shell>;
}
function ExamDetail(){const {examId}=useParams(),store=useStore(),nav=useNavigate(),exam=store.exams.find(e=>e.id===examId),paperRef=useRef(null);if(!exam)return <NotFound/>;const qs=exam.questionIds.map(id=>store.questions.find(q=>q.id===id)).filter(Boolean);return <Shell title={exam.title} subtitle={`${subjectName(exam.subject)} · ${qs.length} سؤال · ${exam.duration} دقيقة`}><div className={`detail-panel subject-detail-panel subject-theme-${exam.subject}`}><div className="subject-context-strip"><SubjectMotif subject={exam.subject} compact/><div><b>{subjectName(exam.subject)}</b><small>{subjectDesign(exam.subject).motif}</small></div></div><div className="detail-stats"><Stat label="عدد الأسئلة" value={qs.length} icon="▤"/><Stat label="المدة" value={`${exam.duration} د`} icon="◷"/><Stat label="الدرجة الكلية" value={qs.reduce((a,q)=>a+Number(q.marks),0)} icon="✦"/></div><h3>محتويات الامتحان</h3>{qs.map((q,i)=><div className="select-question" key={q.id}><b>{i+1}.</b><span>{q.text}<small>{TYPES.find(t=>t[0]===q.type)?.[1]} · {q.marks} درجات</small></span></div>)}<div className="form-actions"><ConfirmAction label="حذف الامتحان" message="حذف الامتحان نهائيًا؟" onConfirm={()=>{store.deleteExam(exam.id);nav(`/exams?subject=${exam.subject}`)}} variant="danger"/><Button to={`/take/${exam.id}`}>ابدأ الامتحان ←</Button></div></div></Shell>}
function DrawPad({value,onChange}){
 const store=useStore(),darkMode=store.settings.theme==="dark";
 const canvas=useRef(null),drawing=useRef(false),startPoint=useRef(null),baseFrame=useRef(null);const [tool,setTool]=useState("pen"),[color,setColor]=useState("#27334a"),[width,setWidth]=useState(3),[zoom,setZoom]=useState(1),[history,setHistory]=useState([]),[redo,setRedo]=useState([]);
 useEffect(()=>{const c=canvas.current;if(!c)return;const ctx=c.getContext("2d");ctx.clearRect(0,0,c.width,c.height);ctx.fillStyle=darkMode?"#30313a":"#fffdf8";ctx.fillRect(0,0,c.width,c.height);if(value){const img=new Image();img.onload=()=>ctx.drawImage(img,0,0);img.src=value;}},[value,darkMode]);
 function pos(e){const r=canvas.current.getBoundingClientRect();return {x:(e.clientX-r.left)*canvas.current.width/r.width,y:(e.clientY-r.top)*canvas.current.height/r.height}}
 function start(e){e.preventDefault();const c=canvas.current,ctx=c.getContext("2d");history.length<30&&setHistory(h=>[...h.slice(-29),c.toDataURL()]);setRedo([]);drawing.current=true;startPoint.current=pos(e);baseFrame.current=ctx.getImageData(0,0,c.width,c.height);ctx.beginPath();ctx.moveTo(startPoint.current.x,startPoint.current.y);ctx.lineCap="round";ctx.lineJoin="round";ctx.lineWidth=tool==="highlighter"?width*3:width;ctx.strokeStyle=color;ctx.globalAlpha=tool==="highlighter"?0.28:1;ctx.globalCompositeOperation="source-over";if(tool==="eraser")ctx.strokeStyle=darkMode?"#30313a":"#fffdf8";c.setPointerCapture?.(e.pointerId)}
 function move(e){if(!drawing.current)return;const p=pos(e),ctx=canvas.current.getContext("2d");if(["line","rect","circle","arrow"].includes(tool)){ctx.putImageData(baseFrame.current,0,0);ctx.beginPath();if(tool==="line"){ctx.moveTo(startPoint.current.x,startPoint.current.y);ctx.lineTo(p.x,p.y);ctx.stroke()}else if(tool==="rect"){ctx.strokeRect(startPoint.current.x,startPoint.current.y,p.x-startPoint.current.x,p.y-startPoint.current.y)}else if(tool==="circle"){const rx=(p.x-startPoint.current.x)/2,ry=(p.y-startPoint.current.y)/2;ctx.ellipse(startPoint.current.x+rx,startPoint.current.y+ry,Math.abs(rx),Math.abs(ry),0,0,Math.PI*2);ctx.stroke()}else{const a=Math.atan2(p.y-startPoint.current.y,p.x-startPoint.current.x);ctx.moveTo(startPoint.current.x,startPoint.current.y);ctx.lineTo(p.x,p.y);ctx.stroke();ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-14*Math.cos(a-.45),p.y-14*Math.sin(a-.45));ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-14*Math.cos(a+.45),p.y-14*Math.sin(a+.45));ctx.stroke()}}else{ctx.lineTo(p.x,p.y);ctx.stroke()}}
 function end(){if(!drawing.current)return;drawing.current=false;const c=canvas.current,ctx=c.getContext("2d");ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";onChange(c.toDataURL("image/jpeg",0.72))}
 function restore(image){const c=canvas.current,ctx=c.getContext("2d");ctx.clearRect(0,0,c.width,c.height);ctx.fillStyle=darkMode?"#30313a":"#fffdf8";ctx.fillRect(0,0,c.width,c.height);if(image){const img=new Image();img.onload=()=>{ctx.drawImage(img,0,0);onChange(c.toDataURL("image/jpeg",0.72))};img.src=image}else onChange("")}
 function undo(){if(!history.length)return;const current=canvas.current.toDataURL("image/jpeg",0.72),previous=history[history.length-1];setHistory(h=>h.slice(0,-1));setRedo(r=>[...r,current]);restore(previous)}
 function redoDraw(){if(!redo.length)return;const current=canvas.current.toDataURL("image/jpeg",0.72),next=redo[redo.length-1];setRedo(r=>r.slice(0,-1));setHistory(h=>[...h,current]);restore(next)}
 return <div className="draw-wrap"><div className="draw-toolbar"><div className="draw-tools"><button type="button" className={tool==="pen"?"selected":""} onClick={()=>setTool("pen")}>قلم</button><button type="button" className={tool==="highlighter"?"selected":""} onClick={()=>setTool("highlighter")}>تمييز</button><button type="button" className={tool==="eraser"?"selected":""} onClick={()=>setTool("eraser")}>ممحاة</button><button type="button" className={tool==="line"?"selected":""} onClick={()=>setTool("line")}>خط</button><button type="button" className={tool==="rect"?"selected":""} onClick={()=>setTool("rect")}>مستطيل</button><button type="button" className={tool==="circle"?"selected":""} onClick={()=>setTool("circle")}>دائرة</button><button type="button" className={tool==="arrow"?"selected":""} onClick={()=>setTool("arrow")}>سهم</button></div><label>اللون<input aria-label="لون القلم" type="color" value={color} onChange={e=>setColor(e.target.value)}/></label><label>السمك<input aria-label="سمك القلم" type="range" min="1" max="12" value={width} onChange={e=>setWidth(Number(e.target.value))}/></label><button type="button" onClick={undo} disabled={!history.length}>تراجع</button><button type="button" onClick={redoDraw} disabled={!redo.length}>إعادة</button><button type="button" onClick={()=>setZoom(z=>Math.min(1.5,Number((z+.1).toFixed(1))))}>تكبير</button><button type="button" onClick={()=>setZoom(z=>Math.max(.7,Number((z-.1).toFixed(1))))}>تصغير</button><button type="button" onClick={()=>{history.length<30&&setHistory(h=>[...h,canvas.current.toDataURL()]);setRedo([]);restore("")}}>مسح الكل</button></div><canvas ref={canvas} width="900" height="300" style={{transform:`scale(${zoom})`,transformOrigin:"top center"}} onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerLeave={end}/></div>;
}
function parseAnnotationValue(value){
 if(!value)return {strokes:[],legacyImage:""};
 try{const parsed=JSON.parse(value);if(parsed&&parsed.version===2)return {strokes:Array.isArray(parsed.strokes)?parsed.strokes:[],legacyImage:parsed.legacyImage||""};}catch{}
 return {strokes:[],legacyImage:typeof value==="string"&&value.startsWith("data:image/")?value:""};
}
function annotationPath(stroke){
 const pts=stroke.points||[];if(!pts.length)return "";
 if(stroke.shape==="rect"&&pts.length>1){const a=pts[0],b=pts.at(-1);return `M ${a.x} ${a.y} L ${b.x} ${a.y} L ${b.x} ${b.y} L ${a.x} ${b.y} Z`;}
 if(stroke.shape==="circle"&&pts.length>1){const a=pts[0],b=pts.at(-1),rx=Math.abs(b.x-a.x)/2,ry=Math.abs(b.y-a.y)/2,cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;return `M ${cx-rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx+rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx-rx} ${cy}`;}
 const line=pts.map((p,i)=>`${i?"L":"M"} ${p.x} ${p.y}`).join(" ");
 if(stroke.shape==="arrow"&&pts.length>1){const a=pts[0],b=pts.at(-1),ang=Math.atan2(b.y-a.y,b.x-a.x),size=18;return `${line} M ${b.x} ${b.y} L ${b.x-size*Math.cos(ang-.48)} ${b.y-size*Math.sin(ang-.48)} M ${b.x} ${b.y} L ${b.x-size*Math.cos(ang+.48)} ${b.y-size*Math.sin(ang+.48)}`;}
 return line;
}
function distanceToStroke(stroke,p){let pts=stroke.points||[];if(!pts.length)return Infinity;const q={x:(p.x-(stroke.tx||0))/(stroke.scale||1),y:(p.y-(stroke.ty||0))/(stroke.scale||1)};if(stroke.shape==="rect"&&pts.length>1){const a=pts[0],b=pts.at(-1);pts=[a,{x:b.x,y:a.y},b,{x:a.x,y:b.y},a];}else if(stroke.shape==="circle"&&pts.length>1){const a=pts[0],b=pts.at(-1),rx=Math.abs(b.x-a.x)/2,ry=Math.abs(b.y-a.y)/2,cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;pts=Array.from({length:49},(_,i)=>({x:cx+rx*Math.cos(i/48*Math.PI*2),y:cy+ry*Math.sin(i/48*Math.PI*2)}));}let best=Infinity;for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[Math.min(i+1,pts.length-1)],dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((q.x-a.x)*dx+(q.y-a.y)*dy)/(dx*dx+dy*dy||1))),x=a.x+t*dx,y=a.y+t*dy;best=Math.min(best,Math.hypot(q.x-x,q.y-y));}return best;}
function AnnotationArtwork({value}){
 const model=parseAnnotationValue(value),svgRef=useRef(null),[viewHeight,setViewHeight]=useState(2600);
 useEffect(()=>{const el=svgRef.current;if(!el)return;const update=()=>{const r=el.getBoundingClientRect();if(r.width>0)setViewHeight(1200*r.height/r.width);};update();const observer=new ResizeObserver(update);observer.observe(el);return()=>observer.disconnect();},[]);
 if(!model.legacyImage&&!model.strokes.length)return null;
 return <svg ref={svgRef} className="annotation-artwork" viewBox={`0 0 1200 ${viewHeight}`} preserveAspectRatio="none" aria-label="رسومات وتعليقات الطالب">
  {model.legacyImage&&<image href={model.legacyImage} x="0" y="0" width="1200" height={viewHeight} preserveAspectRatio="none"/>}
  {model.strokes.map(stroke=><g key={stroke.id||annotationPath(stroke)} transform={`translate(${stroke.tx||0} ${stroke.ty||0}) translate(${stroke.cx||0} ${stroke.cy||0}) scale(${stroke.scale||1}) translate(${-((stroke.cx)||0)} ${-((stroke.cy)||0)})`}><path d={annotationPath(stroke)} fill="none" stroke={stroke.color||"#e24f5a"} strokeWidth={stroke.width||3} strokeOpacity={stroke.opacity??1} strokeLinecap="round" strokeLinejoin="round"/></g>)}
 </svg>;
}
function PaperAnnotations({value,onChange}){
 const initial=parseAnnotationValue(value),[viewHeight,setViewHeight]=useState(2600),[strokes,setStrokes]=useState(initial.strokes),[legacyImage,setLegacyImage]=useState(initial.legacyImage),[active,setActive]=useState(false),[tool,setTool]=useState("pen"),[color,setColor]=useState("#e24f5a"),[width,setWidth]=useState(3),[selected,setSelected]=useState(null),[history,setHistory]=useState([]),[redo,setRedo]=useState([]),svgRef=useRef(null),gesture=useRef(null),snapshot=useRef(initial.strokes);
 useEffect(()=>{const parsed=parseAnnotationValue(value);setStrokes(parsed.strokes);setLegacyImage(parsed.legacyImage);snapshot.current=parsed.strokes;},[value]);
 useEffect(()=>{const el=svgRef.current;if(!el)return;const update=()=>{const r=el.getBoundingClientRect();if(r.width>0)setViewHeight(1200*r.height/r.width);};update();const observer=new ResizeObserver(update);observer.observe(el);return()=>observer.disconnect();},[]);
 const save=(next,legacy=legacyImage)=>{setStrokes(next);snapshot.current=next;onChange(JSON.stringify({version:2,legacyImage:legacy,strokes:next}));};
 const point=e=>{const r=svgRef.current.getBoundingClientRect();return{x:(e.clientX-r.left)*1200/r.width,y:(e.clientY-r.top)*1200/r.width};};
 const beginHistory=()=>{setHistory(h=>[...h.slice(-29),JSON.stringify({strokes,legacyImage})]);setRedo([]);};
 const nearest=p=>{let id=null,best=36;for(const item of strokes){const d=distanceToStroke(item,p);if(d<best){best=d;id=item.id;}}return id;};
 function start(e){if(!active)return;e.preventDefault();const p=point(e),svg=svgRef.current;svg.setPointerCapture?.(e.pointerId);
  if(tool==="select"){const id=nearest(p);setSelected(id);if(id){beginHistory();const item=strokes.find(x=>x.id===id);gesture.current={kind:"move",id,start:p,tx:item.tx||0,ty:item.ty||0};}return;}
  if(tool==="eraser"){const id=nearest(p);if(id){beginHistory();save(strokes.filter(x=>x.id!==id));setSelected(null);}return;}
  beginHistory();const shape=["line","rect","circle","arrow"].includes(tool)?tool:"path",item={id:crypto.randomUUID(),shape,points:[p,p],color,width:tool==="highlighter"?width*4:width,opacity:tool==="highlighter"?.28:1,tx:0,ty:0,scale:1,cx:p.x,cy:p.y};gesture.current={kind:"draw",id:item.id};setStrokes(prev=>[...prev,item]);setSelected(item.id);
 }
 function move(e){if(!gesture.current)return;const p=point(e),g=gesture.current;
  if(g.kind==="move"){setStrokes(prev=>prev.map(x=>x.id===g.id?{...x,tx:g.tx+p.x-g.start.x,ty:g.ty+p.y-g.start.y}:x));return;}
  setStrokes(prev=>prev.map(x=>x.id===g.id?{...x,points:x.shape==="path"?[...x.points,p]:[x.points[0],p],cx:(x.points[0].x+p.x)/2,cy:(x.points[0].y+p.y)/2}:x));
 }
 function end(){if(!gesture.current)return;gesture.current=null;save(strokes);}
 function undo(){if(!history.length)return;const current=JSON.stringify({strokes,legacyImage}),prev=JSON.parse(history.at(-1));setRedo(r=>[current,...r].slice(0,30));setHistory(h=>h.slice(0,-1));setStrokes(prev.strokes);setLegacyImage(prev.legacyImage||"");snapshot.current=prev.strokes;onChange(JSON.stringify({version:2,legacyImage:prev.legacyImage||"",strokes:prev.strokes}));}
 function redoAction(){if(!redo.length)return;const next=JSON.parse(redo[0]);setHistory(h=>[...h,JSON.stringify({strokes,legacyImage})]);setRedo(r=>r.slice(1));setStrokes(next.strokes);setLegacyImage(next.legacyImage||"");snapshot.current=next.strokes;onChange(JSON.stringify({version:2,legacyImage:next.legacyImage||"",strokes:next.strokes}));}
 function zoomSelected(factor){if(!selected)return;beginHistory();const next=strokes.map(x=>x.id===selected?{...x,scale:Math.max(.25,Math.min(4,(x.scale||1)*factor))}:x);save(next);}
 function clear(){beginHistory();setLegacyImage("");save([],"");setSelected(null);}
 return <><div className={`paper-annotation-tools ${active?"is-active":""}`}><div className="annotation-toolbar"><b>التعليق على ورقة الامتحان</b><button type="button" className={active?"selected":""} onClick={()=>setActive(x=>!x)}>{active?"إيقاف الكتابة":"تفعيل القلم"}</button><button type="button" className={tool==="pen"?"selected":""} onClick={()=>setTool("pen")}>قلم</button><button type="button" className={tool==="highlighter"?"selected":""} onClick={()=>setTool("highlighter")}>هايلايتر</button><button type="button" className={tool==="eraser"?"selected":""} onClick={()=>setTool("eraser")}>ممحاة عنصر</button><button type="button" className={tool==="line"?"selected":""} onClick={()=>setTool("line")}>خط</button><button type="button" className={tool==="rect"?"selected":""} onClick={()=>setTool("rect")}>مستطيل</button><button type="button" className={tool==="circle"?"selected":""} onClick={()=>setTool("circle")}>دائرة</button><button type="button" className={tool==="arrow"?"selected":""} onClick={()=>setTool("arrow")}>سهم</button><button type="button" className={tool==="select"?"selected":""} onClick={()=>setTool("select")}>تحديد وتحريك</button><label>اللون<input aria-label="لون التعليق" type="color" value={color} onChange={e=>setColor(e.target.value)}/></label><label>السمك<input aria-label="سمك القلم" type="range" min="1" max="14" value={width} onChange={e=>setWidth(Number(e.target.value))}/></label><button type="button" disabled={!selected} onClick={()=>zoomSelected(1.2)}>تكبير المحدد</button><button type="button" disabled={!selected} onClick={()=>zoomSelected(1/1.2)}>تصغير المحدد</button><button type="button" disabled={!history.length} onClick={undo}>تراجع</button><button type="button" disabled={!redo.length} onClick={redoAction}>إعادة</button><button type="button" onClick={clear}>مسح الكل</button></div></div><svg ref={svgRef} className={`paper-annotation-canvas ${active?"drawing-active":""}`} viewBox={`0 0 1200 ${viewHeight}`} preserveAspectRatio="none" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
  {legacyImage&&<image href={legacyImage} x="0" y="0" width="1200" height={viewHeight} preserveAspectRatio="none"/>}
  {strokes.map(item=><g key={item.id} transform={`translate(${item.tx||0} ${item.ty||0}) translate(${item.cx||0} ${item.cy||0}) scale(${item.scale||1}) translate(${-((item.cx)||0)} ${-((item.cy)||0)})`}><path d={annotationPath(item)} fill="none" stroke={item.id===selected?"#48a8ff":item.color} strokeWidth={item.id===selected?(item.width||3)+2:(item.width||3)} strokeOpacity={item.opacity??1} strokeLinecap="round" strokeLinejoin="round"/></g>)}
 </svg></>;
}
function TakeExam(){
 const {examId}=useParams(),store=useStore(),nav=useNavigate(),exam=store.exams.find(e=>e.id===examId),paperRef=useRef(null);
 const qs=useMemo(()=>exam?.questionIds.map(id=>store.questions.find(q=>q.id===id)).filter(Boolean)||[],[exam,store.questions]);
 const savedDraft=store.drafts.find(d=>d.examId===examId);
 const [answers,setAnswers]=useState(()=>savedDraft?.answers||Object.fromEntries(qs.filter(q=>q.type==="ordering").map(q=>[q.id,[...q.items].sort(()=>Math.random()-.5)]))),[seconds,setSeconds]=useState(savedDraft?.seconds??(exam?.duration||1)*60),[submitted,setSubmitted]=useState(false);
 function set(qid,v){setAnswers(a=>({...a,[qid]:v,__touched:[...new Set([...(a.__touched||[]),qid])]}))}
 const [navigatorOpen,setNavigatorOpen]=useState(true);
 const [currentQuestion,setCurrentQuestion]=useState(0);
 const reviewIds=Array.isArray(answers.__review)?answers.__review:[];
 const touchedIds=Array.isArray(answers.__touched)?answers.__touched:[];
 const isAnswered=q=>{
  const a=answers[q.id];
  if(q.type==="ordering")return touchedIds.includes(q.id);
  if(a===undefined||a===null||a==="")return false;
  if(Array.isArray(a))return a.length>0;
  if(typeof a==="object")return Object.values(a).some(v=>v!==""&&v!==undefined&&v!==null);
  return String(a).trim().length>0;
 };
 const answeredCount=qs.filter(isAnswered).length;
 const unansweredCount=qs.length-answeredCount;
 function jumpToQuestion(index){setCurrentQuestion(index);document.getElementById(`take-question-${index}`)?.scrollIntoView({behavior:"smooth",block:"start"});}
 function toggleReview(id){setAnswers(a=>({...a,__review:(a.__review||[]).includes(id)?a.__review.filter(x=>x!==id):[...(a.__review||[]),id]}))}
 const submit=useCallback(async()=>{
  if(submitted||!exam)return;
  setSubmitted(true);
  if(exam.remoteExamId){
   const remoteAnswers=Object.fromEntries(qs.map(q=>[q.remoteQuestionId||q.id,answers[q.id]]).filter(([,value])=>value!==undefined));
   const {data:graded,error}=await supabase.rpc("submit_shared_exam",{p_exam_id:exam.remoteExamId,p_answers:remoteAnswers});
   if(error){window.alert(`تعذر تسليم الامتحان المشترك: ${error.message}. إجاباتك محفوظة كمسودة؛ أعد فتح الامتحان وحاول مرة أخرى.`);return;}
   const localIdByRemote=Object.fromEntries(qs.map(q=>[q.remoteQuestionId||q.id,q.id]));
   const details=(graded.details||[]).map(d=>({...d,questionId:localIdByRemote[d.questionId]||d.questionId}));const mistakes=details.filter(d=>!d.correct&&!d.manual).map(d=>d.questionId);
   store.addAttempt({examId:exam.id,remoteAttemptId:graded.attemptId,title:exam.title,subject:exam.subject,score:Number(graded.score||0),total:Number(graded.total||0),mistakes,details,pending:Boolean(graded.pending),answers:{...answers},questionSnapshot:qs.map(q=>({...q})),serverGraded:true});
   store.deleteDraft(exam.id);nav("/results/latest");return;
  }
  let score=0,total=qs.reduce((a,q)=>a+Number(q.marks),0),mistakes=[];
  const detail=qs.map(q=>{
   const a=answers[q.id],max=Number(q.marks);let correct=false,earned=0,manual=false,partialEarned=0;
   if(q.type==="multiple-choice")correct=String(a)===String(q.options.find(x=>x.correct)?.text);
   else if(q.type==="multiple-select"){
    const expected=q.options.filter(x=>x.correct).map(x=>x.text),got=Array.isArray(a)?a:[];
    correct=expected.length===got.length&&expected.every(x=>got.includes(x));
    const hits=got.filter(x=>expected.includes(x)).length,wrong=got.filter(x=>!expected.includes(x)).length;
    partialEarned=expected.length?Math.max(0,(hits-wrong)/expected.length*max):0;
   }
   else if(q.type==="true-false")correct=String(a)===String(q.answer);
   else if(q.type==="numeric")correct=a!==undefined&&String(a).trim()!==""&&Math.abs(Number(a)-Number(q.answer))<=Number(q.tolerance||0);
   else if(q.type==="short-answer")correct=String(a||"").trim().toLowerCase()===String(q.answer).trim().toLowerCase();
   else if(q.type==="matching"){
    const hits=q.pairs.filter((p,i)=>String(a?.[i]||"")===String(p.right)).length;
    correct=hits===q.pairs.length;partialEarned=q.pairs.length?(hits/q.pairs.length)*max:0;
   }
   else if(q.type==="ordering"){
    const expected=q.items||[],got=Array.isArray(a)?a:[];const hits=expected.filter((v,i)=>got[i]===v).length;
    correct=hits===expected.length;partialEarned=expected.length?(hits/expected.length)*max:0;
   }
   else if(["essay","drawing"].includes(q.type)){manual=true}
   if(manual)earned=null;
   else if(correct)earned=max;
   else if(q.partial&&(q.type==="multiple-select"||q.type==="matching"||q.type==="ordering"))earned=Number(partialEarned.toFixed(2));
   else earned=0;
   if(!correct&&!manual)mistakes.push(q.id);if(earned!==null)score+=earned;
   return {questionId:q.id,answer:a,correct,earned,manual};
  });
  store.addAttempt({examId:exam.id,title:exam.title,subject:exam.subject,score,total,mistakes,details:detail,pending:detail.some(x=>x.manual),answers:{...answers},paperWidth:paperRef.current?.getBoundingClientRect().width||null,questionSnapshot:qs.map(q=>({...q}))});store.deleteDraft(exam.id);
  nav("/results/latest");
 },[submitted,exam,qs,answers,store,nav]);
 useEffect(()=>{if(!exam||submitted)return;store.saveDraft({examId,answers,seconds});},[exam,examId,answers,seconds,submitted,store.saveDraft]);
 useEffect(()=>{if(!exam||submitted)return;const t=setInterval(()=>setSeconds(s=>{if(s<=1){clearInterval(t);return 0}return s-1}),1000);return()=>clearInterval(t)},[exam,submitted]);
 useEffect(()=>{if(seconds===0&&!submitted){const id=setTimeout(()=>submit(),0);return()=>clearTimeout(id)}},[seconds,submitted,submit]);
 if(!exam)return <NotFound/>;
 const mm=String(Math.floor(seconds/60)).padStart(2,"0"),ss=String(seconds%60).padStart(2,"0");
 return <Shell title={exam.title} subtitle={`${subjectName(exam.subject)} · امتحان جاري`}><div className="timer-bar"><span>الوقت المتبقي</span><strong>{mm}:{ss}</strong><span>{qs.length} سؤال</span></div><div className="exam-layout">
 <div ref={paperRef} className={`take-list take-paper subject-paper-${exam.subject}`}><PaperAnnotations value={answers.__paperAnnotations||""} onChange={v=>set("__paperAnnotations",v)}/><div className="exam-paper-content"><div className="paper-subject-ornament"><SubjectMotif subject={exam.subject} compact/><span>{subjectDesign(exam.subject).eyebrow}</span><b>{subjectDesign(exam.subject).mark}</b></div><div className="paper-heading"><b>{exam.title}</b><span>{subjectName(exam.subject)}</span><span>اسم الطالب: {store.profile?.name||""}</span></div>{qs.map((q,i)=><div className="take-card" id={`take-question-${i}`} key={q.id} onMouseEnter={()=>setCurrentQuestion(i)}><div className="take-title"><span>السؤال {i+1}</span><b>{q.marks} درجات</b><button type="button" className={`mark-review-btn ${reviewIds.includes(q.id)?"active":""}`} onClick={()=>toggleReview(q.id)}>{reviewIds.includes(q.id)?"★ للمراجعة":"☆ علّم للمراجعة"}</button></div><h3>{q.text}</h3>
 {q.type==="multiple-choice"&&q.options.map((o,j)=><label className="answer-option" key={j}><input type="radio" name={q.id} checked={answers[q.id]===o.text} onChange={()=>set(q.id,o.text)}/>{o.text}</label>)}
 {q.type==="multiple-select"&&q.options.map((o,j)=><label className="answer-option" key={j}><input type="checkbox" checked={(answers[q.id]||[]).includes(o.text)} onChange={e=>set(q.id,e.target.checked?[...(answers[q.id]||[]),o.text]:(answers[q.id]||[]).filter(x=>x!==o.text))}/>{o.text}</label>)}
 {q.type==="true-false"&&<div className="answer-row">{["true","false"].map(v=><label className="answer-option" key={v}><input type="radio" name={q.id} checked={answers[q.id]===v} onChange={()=>set(q.id,v)}/>{v==="true"?"صح":"خطأ"}</label>)}</div>}
 {["short-answer","numeric"].includes(q.type)&&<input className="answer-input" type={q.type==="numeric"?"number":"text"} value={answers[q.id]||""} onChange={e=>set(q.id,e.target.value)} placeholder="اكتب إجابتك هنا..."/>}
 {q.type==="essay"&&<textarea className="answer-input essay-paper" rows="5" value={answers[q.id]||""} onChange={e=>set(q.id,e.target.value)} placeholder="اكتب إجابتك..."/>}
 {q.type==="drawing"&&<DrawPad value={answers[q.id]} onChange={v=>set(q.id,v)}/>}
 {q.type==="matching"&&q.pairs.map((p,j)=><label className="match-row" key={j}><b>{p.left}</b><select value={answers[q.id]?.[j]||""} onChange={e=>set(q.id,{...(answers[q.id]||{}),[j]:e.target.value})}><option value="">اختار المقابل</option>{(q.matchOptions||q.pairs.map(x=>x.right)).map((option,k)=><option key={k} value={option}>{option}</option>)}</select></label>)}
 {q.type==="ordering"&&<div className="ordering-answer">{(answers[q.id]||q.items).map((v,j)=><div className="order-choice" key={j}>{v}<button type="button" onClick={()=>{const a=[...(answers[q.id]||q.items)];if(j>0)[a[j-1],a[j]]=[a[j],a[j-1]];set(q.id,a)}}>↑</button><button type="button" onClick={()=>{const a=[...(answers[q.id]||q.items)];if(j<a.length-1)[a[j+1],a[j]]=[a[j],a[j+1]];set(q.id,a)}}>↓</button></div>)}</div>}
 </div>)}<div className="paper-subject-footer"><span>{subjectDesign(exam.subject).motif}</span><b>NEVERO EXAMS · {subjectName(exam.subject)}</b><span>{subjectDesign(exam.subject).mark}</span></div><div className="submit-area"><p>تم حل {answeredCount} من {qs.length} سؤال. {unansweredCount?`لسه عندك ${unansweredCount} سؤال بدون إجابة.`:"كل الأسئلة عليها إجابات."} {reviewIds.length?`علّمت ${reviewIds.length} سؤال للمراجعة.`:""} راجع إجاباتك قبل التسليم.</p><ConfirmAction label="تسليم الامتحان" message="متأكد إنك عايز تسلّم الامتحان؟ مش هتقدر تعدّل الإجابات بعد التسليم." onConfirm={submit} variant="primary"/></div></div></div>
 <section className="exam-progress-panel"><div className="exam-progress-head"><div><b>متابعة الامتحان</b><small>تابع إجاباتك وتنقّل بين الأسئلة</small></div><button type="button" className="exam-nav-toggle" onClick={()=>setNavigatorOpen(v=>!v)}>{navigatorOpen?"إخفاء القائمة":"عرض قائمة الأسئلة"}</button></div>
 <div className="exam-progress-stats"><span><b>{qs.length}</b> إجمالي</span><span className="is-done"><b>{answeredCount}</b> محلول</span><span className="is-empty"><b>{unansweredCount}</b> بدون إجابة</span><span className="is-review"><b>{reviewIds.length}</b> للمراجعة</span></div>
 <div className="exam-progress-track"><span style={{width:`${qs.length?answeredCount/qs.length*100:0}%`}}/></div><div className="exam-progress-actions"><button type="button" disabled={!unansweredCount} onClick={()=>{const start=(currentQuestion+1)%Math.max(qs.length,1);const offset=qs.slice(start).findIndex(q=>!isAnswered(q));const index=offset>=0?start+offset:qs.findIndex(q=>!isAnswered(q));if(index>=0)jumpToQuestion(index)}}>اذهب لأول سؤال غير محلول</button><button type="button" disabled={!reviewIds.length} onClick={()=>{const index=qs.findIndex(q=>reviewIds.includes(q.id));if(index>=0)jumpToQuestion(index)}}>اذهب لأول سؤال للمراجعة</button></div>
 {navigatorOpen&&<div className="exam-question-grid">{qs.map((q,i)=><button type="button" key={q.id} onClick={()=>jumpToQuestion(i)} className={`exam-question-jump ${currentQuestion===i?"current":""} ${isAnswered(q)?"answered":"unanswered"} ${reviewIds.includes(q.id)?"marked-review":""}`} title={`السؤال ${i+1}`}>{i+1}</button>)}</div>}
 <div className="exam-progress-legend"><span><i className="legend-answered"/> محلول</span><span><i className="legend-unanswered"/> بدون إجابة</span><span><i className="legend-review"/> للمراجعة</span></div></section></div></Shell>;
}
function modelAnswer(q){if(!q)return "غير متاح";if(q.type==="multiple-choice"||q.type==="multiple-select")return q.options?.filter(o=>o.correct).map(o=>o.text).join("، ")||"غير محددة";if(q.type==="true-false")return q.answer==="true"?"صح":"خطأ";if(q.type==="matching")return q.pairs?.map(p=>`${p.left} ← ${p.right}`).join("، ");if(q.type==="ordering")return q.items?.join(" ← ");return q.answer||"تُراجع يدويًا";}
function LatestResult(){
 const store=useStore(),attempt=store.attempts[0];
 useEffect(()=>{if(!attempt?.serverGraded||!attempt.remoteAttemptId)return;let alive=true;(async()=>{const {data,error}=await supabase.rpc("get_shared_attempt_result",{p_attempt_id:attempt.remoteAttemptId});if(!alive||error||!data)return;store.updateAttempt({...attempt,score:Number(data.score||0),total:Number(data.total||0),pending:Boolean(data.pending),details:(data.details||[]).map(d=>({...d,questionId:attempt.questionSnapshot?.find(q=>q.remoteQuestionId===d.questionId)?.id||d.questionId}))});})();return()=>{alive=false};},[attempt?.remoteAttemptId,attempt?.pending]);
 if(!attempt)return <NotFound/>;
 return <Shell title="نتيجة الامتحان" subtitle={attempt.title}><div className={`subject-result-wrap subject-theme-${attempt.subject}`}><div className="subject-context-strip"><SubjectMotif subject={attempt.subject} compact/><div><b>{subjectName(attempt.subject)} · نتيجة الامتحان</b><small>{subjectDesign(attempt.subject).motto}</small></div></div><div className={`result-hero ${attempt.pending?"result-pending":""}`}>{attempt.pending?<div><span className="eyebrow">حالة النتيجة</span><h2>جاري التصحيح</h2><p>تم تصحيح {attempt.details.filter(d=>!d.manual).length} من {attempt.details.length} سؤال. {attempt.serverGraded?"النتيجة هتتحدث بعد تصحيح المسؤول.":"الدرجة النهائية هتظهر بعد اكتمال التصحيح."}</p></div>:<><div className="score-circle"><strong>{attempt.score}</strong><small>من {attempt.total}</small></div><div><span className="eyebrow">نتيجتك النهائية</span><h2>{attempt.total?Math.round(attempt.score/attempt.total*100):0}%</h2><p>اكتمل تصحيح جميع الأسئلة.</p></div></>}</div><div className="detail-panel subject-result-details"><h3>تفاصيل الإجابات</h3>{attempt.details.map((d)=>{const q=attempt.questionSnapshot?.find(x=>x.id===d.questionId)||store.questions.find(x=>x.id===d.questionId);return <div className="result-line" key={d.questionId}><span className={d.manual?"pending-dot":d.correct||d.graded?"correct-dot":"wrong-dot"}>{d.manual?"…":d.correct||d.graded?"✓":"×"}</span><div><b>{q?.text||"سؤال محذوف"}</b><small>{d.manual?"بانتظار التصحيح":d.graded?"تم التصحيح اليدوي":d.correct?"إجابة صحيحة":"إجابة غير صحيحة"} · {attempt.serverGraded?"التصحيح محفوظ على السيرفر":"الإجابة النموذجية: "+modelAnswer(q)} · {d.earned??"—"} / {q?.marks??"—"}</small></div></div>})}<div className="form-actions">{attempt.pending&&!attempt.serverGraded&&<Button to={`/grading/${attempt.id}`} variant="soft">تصحيح الإجابات المعلقة</Button>}{attempt.serverGraded&&<Button variant="outline" onClick={()=>window.location.reload()}>تحديث النتيجة</Button>}<Button to="/mistakes" variant="outline">مراجعة الأخطاء</Button><Button to={`/subject/${attempt.subject}`}>العودة للمادة</Button></div></div></div></Shell>
}
function ModelAnswer({question}){
 const q=question;
 if(["multiple-choice","multiple-select"].includes(q.type)){
  const correct=(q.options||[]).filter(o=>o.correct).map(o=>o.text).filter(Boolean);
  return correct.length?<ul className="model-answer-list">{correct.map((item,i)=><li key={`${item}-${i}`}>{item}</li>)}</ul>:<p className="muted">لم يتم تحديد اختيار صحيح لهذا السؤال.</p>;
 }
 if(q.type==="true-false")return <p>{q.answer==="true"?"صح":q.answer==="false"?"خطأ":"لم يتم تحديد الإجابة الصحيحة."}</p>;
 if(q.type==="matching")return <ul className="model-answer-list">{(q.pairs||[]).map((pair,i)=><li key={i}>{pair.left} ← {pair.right}</li>)}</ul>;
 if(q.type==="ordering")return <ol className="model-answer-list">{(q.items||[]).map((item,i)=><li key={`${item}-${i}`}>{item}</li>)}</ol>;
 const answer=q.answer??q.modelAnswer??"";
 if(typeof answer==="string"&&answer.startsWith("data:image/"))return <img className="model-answer-image" src={answer} alt="نموذج الإجابة"/>;
 return String(answer).trim()?<p className="model-answer-text">{String(answer)}</p>:<p className="muted">لم يتم تسجيل نموذج إجابة لهذا السؤال بعد.</p>;
}
function ManualGrading(){
 const {attemptId}=useParams();const store=useStore(),nav=useNavigate(),attempt=store.attempts.find(a=>a.id===attemptId)||store.attempts[0],[scores,setScores]=useState({});
 if(store.profile?.role!=="admin"||store.appMode!=="admin")return <Shell title="التصحيح اليدوي" subtitle="هذه الوظيفة متاحة للمسؤول داخل Admin Mode فقط."><div className="detail-panel"><h3>صلاحية المسؤول مطلوبة</h3><p className="muted">فعّل Admin Mode من الشريط العلوي بحساب المسؤول الأساسي للوصول إلى التصحيح.</p></div></Shell>;
 if(!attempt)return <NotFound/>;
 const qs=attempt.questionSnapshot||attempt.details.map(d=>store.questions.find(q=>q.id===d.questionId)).filter(Boolean);
 const detailById=Object.fromEntries(attempt.details.map(d=>[d.questionId,d]));
 const total=qs.reduce((sum,q)=>sum+Number(q.marks||0),0);
 const currentScore=qs.reduce((sum,q)=>{const d=detailById[q.id];const raw=scores[q.id]??(d?.manual?"":String(d?.earned??(d?.correct?Number(q.marks||0):0)));return sum+(raw===""?0:(Number(raw)||0));},0);
 const reviewIds=attempt.answers?.__review||[];
 const answeredCount=attempt.details.filter(d=>{const a=d.answer;if(a===undefined||a===null||a==="")return false;if(Array.isArray(a))return a.length>0;if(typeof a==="object")return Object.values(a).some(v=>v!==""&&v!==undefined&&v!==null);return String(a).trim().length>0;}).length;
 function save(){
  const missing=qs.find(q=>scores[q.id]===undefined&&detailById[q.id]?.manual);
  if(missing){window.alert(`أدخل درجة السؤال: ${qs.findIndex(q=>q.id===missing.id)+1}`);return;}
  for(const q of qs){const d=detailById[q.id];const raw=scores[q.id]??(d?.manual?"":String(d?.earned??(d?.correct?Number(q.marks||0):0)));const value=Number(raw),max=Number(q.marks||0);if(raw===""||!Number.isFinite(value)||value<0||value>max){window.alert(`درجة السؤال ${qs.findIndex(x=>x.id===q.id)+1} لازم تكون من 0 إلى ${max} فقط.`);return;}}
  const details=qs.map(q=>{const d=detailById[q.id]||{questionId:q.id,answer:attempt.answers?.[q.id]};const raw=scores[q.id]??String(d.earned??(d.correct?Number(q.marks||0):0));const earned=Number(raw);return {...d,manual:false,earned,graded:true};});
  const score=details.reduce((sum,d)=>sum+Number(d.earned||0),0);
  const mistakes=details.filter(d=>{const q=qs.find(x=>x.id===d.questionId);return Number(d.earned||0)<Number(q?.marks||0);}).map(d=>d.questionId);
  store.updateAttempt({...attempt,score,total,pending:false,details,mistakes});nav(`/attempts/${attempt.id}`);
 }
 return <Shell title="تصحيح ورقة الطالب" subtitle="راجع ورقة الطالب الأصلية، ثم استخدم نموذج الإجابة والدرجات في قسم التصحيح أسفلها.">
  <div className={`detail-panel subject-grade-panel subject-theme-${attempt.subject}`}>
   <div className="subject-context-strip"><SubjectMotif subject={attempt.subject} compact/><div><b>{subjectName(attempt.subject)} · {attempt.title}</b><small>الورقة الأصلية كما تم تسليمها — الرسومات محفوظة على نفس مساحة الورقة</small></div></div>
   <div className="grade-summary"><div><small>الدرجة الحالية</small><strong>{currentScore.toLocaleString("ar-EG")} / {total.toLocaleString("ar-EG")}</strong></div><div><small>الأسئلة</small><strong>{qs.length.toLocaleString("ar-EG")}</strong></div></div>
  </div>
   <div className={`take-list take-paper attempt-paper subject-paper-${attempt.subject}`} style={{width:`min(100%, ${attempt.paperWidth||900}px)`,margin:"0 auto"}}>
    {attempt.answers?.__paperAnnotations&&<AnnotationArtwork value={attempt.answers.__paperAnnotations}/>}
    <div className="exam-paper-content">
     <div className="paper-subject-ornament"><SubjectMotif subject={attempt.subject} compact/><span>{subjectDesign(attempt.subject).eyebrow}</span><b>{subjectDesign(attempt.subject).mark}</b></div>
     <div className="paper-heading"><b>{attempt.title}</b><span>{subjectName(attempt.subject)}</span><span>اسم الطالب: {attempt.studentName||store.profile?.name||""}</span></div>
     {qs.map((q,i)=>{const d=detailById[q.id],answer=d?.answer;return <div className="take-card" key={q.id}><div className="take-title"><span>السؤال {i+1}</span><b>{q.marks} درجات</b><span className={`mark-review-btn ${reviewIds.includes(q.id)?"active":""}`}>{reviewIds.includes(q.id)?"★ للمراجعة":"☆ علّم للمراجعة"}</span></div><h3>{q.text}</h3><AttemptAnswer question={q} answer={answer}/></div>})}
     <div className="paper-subject-footer"><span>{subjectDesign(attempt.subject).motif}</span><b>NEVERO EXAMS · {subjectName(attempt.subject)}</b><span>{subjectDesign(attempt.subject).mark}</span></div>
     <div className="submit-area"><p>تم حل {answeredCount} من {qs.length} سؤال. {qs.length-answeredCount?`لسه عندك ${qs.length-answeredCount} سؤال بدون إجابة.`:"كل الأسئلة عليها إجابات."} {reviewIds.length?`علّمت ${reviewIds.length} سؤال للمراجعة.`:""} راجع إجاباتك قبل التسليم.</p><span className="btn primary">تم تسليم الامتحان</span></div>
    </div>
   </div>
   <section className="grading-review-list">
    <div className="grading-review-heading"><h3>نموذج الإجابة وتقدير الدرجات</h3><p className="muted">قارن إجابة الطالب في الورقة أعلاه بالنموذج، ثم أدخل الدرجة المناسبة لكل سؤال.</p></div>
    {qs.map((q,i)=>{const d=detailById[q.id];const max=Number(q.marks||0);const initial=d?.manual?"":String(d?.earned??(d?.correct?max:0));const value=scores[q.id]??initial;return <article className="grading-review-card" key={q.id}>
     <div className="grading-review-card-head"><b>السؤال {i+1}</b><span>الدرجة القصوى: {max}</span></div>
     <h4>{q.text}</h4>
     <div className="model-answer-block"><b>نموذج الإجابة</b><ModelAnswer question={q}/></div>
     <div className="grade-score-control"><label htmlFor={`grade-score-${q.id}`}>درجة الطالب</label><div className="grade-score-input"><input id={`grade-score-${q.id}`} aria-label={`درجة السؤال ${i+1}`} type="number" min="0" max={max} step="any" value={value} onChange={e=>setScores(all=>({...all,[q.id]:e.target.value}))} placeholder="0"/><span>من {max}</span></div>{Number(value)>max&&<small className="form-error">لا يمكن منح أكثر من {max} درجات.</small>}</div>
    </article>})}
   </section>
   <div className="grade-summary grade-summary-bottom"><div><small>مجموع الدرجات المدخلة</small><strong>{currentScore.toLocaleString("ar-EG")} / {total.toLocaleString("ar-EG")}</strong></div><div><small>النسبة الحالية</small><strong>{total?Math.round(currentScore/total*100):0}%</strong></div></div>
   <div className="form-actions"><Button to={`/attempts/${attempt.id}`} variant="outline">رجوع للورقة</Button><Button onClick={save}>حفظ التصحيح النهائي</Button></div>
 </Shell>;
}
function Mistakes(){const store=useStore(),loc=useLocation(),subject=new URLSearchParams(loc.search).get("subject"),ids=[...new Set(store.attempts.filter(a=>!subject||a.subject===subject).flatMap(a=>a.mistakes||[]))],qs=ids.map(id=>store.questions.find(q=>q.id===id)).filter(q=>q&&(!subject||q.subject===subject));return <Shell title="الأخطاء والمراجعة" subtitle="الأسئلة اللي محتاجة ترجع تراجعها من محاولاتك."><div className="question-list">{qs.map(q=><div className={`question-card subject-review-card subject-theme-${q.subject}`} key={q.id}><SubjectMotif subject={q.subject} compact/><span className="type-chip">محتاج مراجعة</span><h3>{q.text}</h3><div className="question-meta">{subjectName(q.subject)} · الإجابة النموذجية: {q.answer||q.options?.filter(o=>o.correct).map(o=>o.text).join("، ")||"راجع عناصر السؤال"}</div></div>)}{!qs.length&&<Empty title="مفيش أخطاء مسجلة" text="بعد ما تحل امتحانات هتظهر هنا الأسئلة اللي محتاجة مراجعة."/>}</div></Shell>}
function PerformanceChart({attempts}){
 const points=[...attempts].filter(a=>!a.pending&&a.total>0).slice(0,8).reverse().map((a,i)=>({x:54+i*86,y:190-(a.score/a.total)*145,score:Math.round(a.score/a.total*100),title:a.title}));
 const path=points.map((p,i)=>`${i?"L":"M"}${p.x} ${p.y}`).join(" ");
 return <section className="detail-panel chart-panel"><div className="chart-head"><div><span className="eyebrow">PERFORMANCE TRACKER</span><h3>منحنى تطور الأداء</h3><p>كل نقطة بتمثل نتيجة امتحان مكتمل التصحيح.</p></div><span className="trend-chip">↗ متابعة التقدم</span></div>{points.length?<div className="chart-scroll"><svg className="performance-chart" viewBox="0 0 700 230" role="img" aria-label="رسم بياني لتطور درجات الامتحانات"><defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#8178ee" stopOpacity=".25"/><stop offset="100%" stopColor="#8178ee" stopOpacity="0"/></linearGradient></defs>{[45,90,135,180].map(y=><g key={y}><line x1="42" x2="680" y1={y} y2={y} className="chart-gridline"/><text x="30" y={y+4} className="chart-axis-label" textAnchor="end">{Math.round((190-y)/145*100)}%</text></g>)}<path d={`${path} L ${points.at(-1).x} 190 L ${points[0].x} 190 Z`} fill="url(#chartFill)"/><path d={path} className="chart-line" fill="none"/>{points.map((pt,i)=><g key={`${pt.title}-${i}`}><circle cx={pt.x} cy={pt.y} r="5" className="chart-point"/><text x={pt.x} y={Math.max(18,pt.y-13)} className="chart-value" textAnchor="middle">{pt.score}%</text><text x={pt.x} y="213" className="chart-axis-label" textAnchor="middle">{i+1}</text></g>)}</svg></div>:<Empty title="الرسم البياني لسه مستني أول نتيجة" text="بعد ما تكمّل امتحان ويتصحح بالكامل، هنبدأ نرسم تطور مستواك هنا." action={<Button to="/">العودة للمواد</Button>}/>}</section>;
}
function Statistics(){const {questions,exams,attempts}=useStore(),completed=attempts.filter(x=>!x.pending&&x.total>0),avg=completed.length?Math.round(completed.reduce((a,x)=>a+(x.score/Math.max(1,x.total))*100,0)/completed.length):0;return <Shell title="الأداء والإحصائيات" subtitle="ملخص نشاطك ونتائج محاولاتك."><div className="subject-stats-grid">{subjectsFor(readStore().profile?.specialty).map(sub=>{const own=completed.filter(a=>a.subject===sub.id),score=own.length?Math.round(own.reduce((sum,a)=>sum+(a.score/Math.max(1,a.total))*100,0)/own.length):0;return <div className={`subject-stat-card subject-theme-${sub.id}`} key={sub.id}><SubjectMotif subject={sub.id} compact/><div><b>{sub.name}</b><strong>{own.length?`${score}%`:"—"}</strong><small>{own.length} نتيجة مكتملة</small></div></div>})}</div><div className="stats-grid"><Stat label="الأسئلة" value={questions.length} icon="▤"/><Stat label="الامتحانات" value={exams.length} icon="▣"/><Stat label="المحاولات المكتملة" value={completed.length} icon="↗"/><Stat label="متوسط الأداء" value={completed.length?`${avg}%`:"—"} icon="％"/></div><PerformanceChart attempts={completed}/><div className="detail-panel"><h3>سجل المحاولات</h3>{attempts.map(a=><div className={`list-row subject-exam-row subject-exam-row-${a.subject}`} key={a.id}><div className="row-icon">{a.pending?"…":"✓"}</div><div className="row-main"><b>{a.title}</b><small>{subjectName(a.subject)} · {new Date(a.createdAt).toLocaleString("ar-EG")} · {a.pending?"جاري التصحيح":"مكتمل"}</small></div><strong>{a.pending?"بانتظار التصحيح":`${a.score}/${a.total}`}</strong></div>)}{!attempts.length&&<Empty title="لسه مفيش نتائج" text="حل أول امتحان عشان تبدأ تشوف إحصائياتك." action={<Button to="/">العودة للمواد</Button>}/>}</div></Shell>}

function ConfirmAction({label,message,onConfirm,variant="primary"}){
 const [open,setOpen]=useState(false);
 return <><Button variant={variant} onClick={()=>setOpen(true)}>{label}</Button>{open&&<div className="modal-backdrop" role="presentation"><div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="confirm-title"><h3 id="confirm-title">تأكيد العملية</h3><p>{message}</p><div className="form-actions"><Button variant="outline" onClick={()=>setOpen(false)}>إلغاء</Button><Button variant={variant} onClick={()=>{setOpen(false);onConfirm()}}>تأكيد</Button></div></div></div>}</>;
}
function AccountSetup(){
 const store=useStore(),nav=useNavigate();const [name,setName]=useState(""),[specialty,setSpecialty]=useState(""),[tour,setTour]=useState("yes"),[error,setError]=useState("");
 function save(e){e.preventDefault();if(!name.trim())return setError("اكتب اسم الحساب.");if(!specialty)return setError("اختار مادة التخصص عشان نكمل إنشاء الحساب.");store.setProfile({name:name.trim(),specialty,role:"student"});store.updateSettings({onboardingComplete:tour==="no"});nav("/");}
 return <div className="setup-screen" dir="rtl"><form className="setup-card" onSubmit={save}><div className="brand setup-brand"><span className="brand-mark">N</span><span>NEVERO<small>EXAMS</small></span></div><span className="eyebrow">أول خطوة</span><h1>جهّز حسابك</h1><p>هنستخدم البيانات دي لتخصيص تجربة الامتحانات على الجهاز ده.</p><label>اسم المستخدم<input value={name} onChange={e=>setName(e.target.value)} placeholder="اكتب اسمك" autoComplete="name"/></label><label>مادة التخصص <span className="required-mark">*</span><select required value={specialty} onChange={e=>setSpecialty(e.target.value)}><option value="">اختار مادة التخصص</option>{SPECIALTY_OPTIONS.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><fieldset><legend>تحب نعملك جولة تعريفية في التطبيق؟</legend><label className="radio-line"><input type="radio" checked={tour==="yes"} onChange={()=>setTour("yes")}/> أيوه، ابدأ الجولة</label><label className="radio-line"><input type="radio" checked={tour==="no"} onChange={()=>setTour("no")}/> لأ، تخطّي دلوقتي</label></fieldset>{error&&<p className="form-error">{error}</p>}<Button type="submit" block>إنشاء الملف الشخصي والدخول</Button><small className="setup-note">دي بيانات ملف محلي على الجهاز، وليست حسابًا سحابيًا بعد.</small></form></div>;
}
function Tour(){
 const store=useStore(),[step,setStep]=useState(0);const steps=[{title:"أهلًا بيك في Nevero Exams",text:"من هنا تقدر تتابع بنك الأسئلة والامتحانات والنتائج."},{title:"بنك الأسئلة",text:"أنشئ الأسئلة بأنواعها التسعة، واربط كل سؤال بعنوان الدرس."},{title:"الامتحانات المشتركة",text:"شارك الامتحانات مع الطلاب بعد تفعيل نظام المشاركة السحابي الآمن."},{title:"النتائج والمراجعة",text:"راجع أخطاءك وتابع درجاتك، والمقالي والرسم ينتظران التصحيح اليدوي."}];
 if(store.settings.onboardingComplete)return null;
 const finish=()=>store.updateSettings({onboardingComplete:true});
 return <div className="modal-backdrop"><div className="modal-card tour-card"><span className="eyebrow">الجولة التعريفية · {step+1} من {steps.length}</span><h2>{steps[step].title}</h2><p>{steps[step].text}</p><div className="tour-dots">{steps.map((x,i)=><span key={x.title} className={i===step?"active":""}/>)}</div><div className="form-actions"><Button variant="ghost" onClick={finish}>تخطي الجولة</Button>{step>0&&<Button variant="outline" onClick={()=>setStep(x=>x-1)}>السابق</Button>}<Button onClick={()=>step===steps.length-1?finish():setStep(x=>x+1)}>{step===steps.length-1?"إنهاء":"التالي"}</Button></div></div></div>;
}
function SharedExams(){
 const store=useStore();
 const [catalog,setCatalog]=useState([]),[pending,setPending]=useState([]),[manualScores,setManualScores]=useState({}),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const own=store.exams.filter(e=>!e.sharedCopy),received=store.exams.filter(e=>e.sharedCopy);
 const load=useCallback(async()=>{
  setBusy(true);setNotice("");const {data,error}=await supabase.rpc("list_shared_exams");
  if(error){setNotice(`تعذر تحميل مكتبة المشاركة: ${error.message}. تأكد من تشغيل SUPABASE_SHARED_EXAMS.sql.`);setBusy(false);return;}
  setCatalog(Array.isArray(data)?data:[]);
  if(store.profile?.role==="admin"&&store.appMode==="admin") {const result=await supabase.rpc("list_shared_pending_attempts");if(!result.error)setPending(Array.isArray(result.data)?result.data:[]);}
  setBusy(false);
 },[store.profile?.role,store.appMode]);
 useEffect(()=>{load()},[load]);
 async function publish(exam){const questions=exam.questionIds.map(id=>store.questions.find(q=>q.id===id)).filter(Boolean);if(!questions.length){setNotice("الامتحان لا يحتوي على أسئلة متاحة.");return;}setBusy(true);const {error}=await supabase.rpc("publish_shared_exam",{p_exam:{sourceExamId:exam.id,title:exam.title,subject:exam.subject,lesson:exam.lesson||"",duration:exam.duration},p_questions:questions});setBusy(false);if(error){setNotice(`تعذر نشر الامتحان: ${error.message}`);return;}setNotice("تم نشر الامتحان في المكتبة المشتركة بأمان.");load();}
 async function unpublish(id){setBusy(true);const {error}=await supabase.rpc("unpublish_shared_exam",{p_exam_id:id});setBusy(false);if(error){setNotice(error.message);return;}setNotice("تم إلغاء نشر الامتحان.");load();}
 async function grade(attempt){const scores=manualScores[attempt.id]||{};for(const d of attempt.details.filter(x=>x.manual)){if(scores[d.questionId]===undefined||scores[d.questionId]===""){setNotice("أدخل درجة لكل سؤال يدوي قبل الحفظ.");return;}}setBusy(true);const {error}=await supabase.rpc("grade_shared_attempt",{p_attempt_id:attempt.id,p_scores:Object.fromEntries(Object.entries(scores).map(([id,value])=>[id,Number(value)||0]))});setBusy(false);if(error){setNotice(`تعذر حفظ التصحيح: ${error.message}`);return;}setNotice("تم حفظ التصحيح اليدوي على السيرفر.");load();}
 return <Shell title="الامتحانات المشتركة" subtitle="انشر امتحاناتك أو حل امتحانات الطلاب الآخرين.">
  {notice&&<p className={notice.startsWith("تم")?"success-note":"form-error"}>{notice}</p>}
  <section className="detail-panel"><div className="section-head"><div><h3>مكتبة الامتحانات المنشورة</h3><p>كل الطلاب يقدروا يشوفوا الامتحانات المنشورة ويحلّوها أو يحتفظوا بنسخة خاصة. الإجابات الصحيحة لا تُرسل للمتصفح.</p></div><Button variant="outline" onClick={load} disabled={busy}>تحديث</Button></div>
   {busy&&<p className="muted">جارٍ تحميل البيانات...</p>}
   {catalog.map(exam=><div className="list-row" key={exam.id}><div className="row-main"><b>{exam.title}</b><small>{subjectName(exam.subject)} · {exam.questions?.length||0} سؤال · {exam.duration} دقيقة · بواسطة {exam.ownerName||"طالب"}</small></div><Button variant="soft" disabled={busy||exam.isOwner} onClick={()=>{store.copySharedExam(exam);setNotice("تم إنشاء نسخة خاصة في حسابك. الأصل يظل ملك صاحبه.");}}>إنشاء نسخة وحلها</Button>{exam.isOwner&&<Button variant="danger" disabled={busy} onClick={()=>unpublish(exam.id)}>إلغاء النشر</Button>}</div>)}
   {!catalog.length&&!busy&&<Empty title="مفيش امتحانات منشورة" text="انشر أول امتحان من قسم امتحاناتك بالأسفل."/>}
  </section>
  <section className="detail-panel"><h3>امتحاناتك</h3>{own.map(exam=><div className="list-row" key={exam.id}><div className="row-main"><b>{exam.title}</b><small>{subjectName(exam.subject)} · {exam.questionIds.length} سؤال</small></div><Button variant="outline" disabled={busy||catalog.some(shared=>shared.sourceExamId===exam.id)} onClick={()=>publish(exam)}>{catalog.some(shared=>shared.sourceExamId===exam.id)?"منشور بالفعل":"نشر للطلاب"}</Button></div>)}{!own.length&&<Empty title="مفيش امتحانات لسه" text="أنشئ امتحانًا من إحدى المواد وسيظهر هنا." action={<Button to="/">اختيار مادة</Button>}/>}</section>
  <section className="detail-panel"><h3>نسخك الخاصة</h3>{received.map(exam=><ExamRow key={exam.id} exam={exam}/>)}{!received.length&&<p className="muted">أي امتحان تنشئ له نسخة من المكتبة هيظهر هنا.</p>}</section>
  {store.profile?.role==="admin"&&store.appMode==="admin"&&<section className="detail-panel"><h3>التصحيح اليدوي للمحاولات المشتركة</h3>{pending.map(attempt=><div className="manual-grade" key={attempt.id}><b>{attempt.title} · {attempt.studentName||"طالب"}</b>{attempt.details.filter(d=>d.manual).map(d=>{const q=attempt.answerKey.find(item=>item.id===d.questionId);const answer=attempt.answers?.[d.questionId];return <div className="manual-grade" key={d.questionId}><h4>{q?.text||"سؤال"}</h4><p>إجابة الطالب: {typeof answer==="string"&&answer.startsWith("data:image")?"إجابة بالرسم":String(answer??"لم تتم الإجابة")}</p>{typeof answer==="string"&&answer.startsWith("data:image")&&<img className="answer-drawing" src={answer} alt="إجابة الطالب بالرسم"/>}<p className="muted">معيار التصحيح: {q?.answer||"راجع الإجابة وفق تقديرك."}</p><label>الدرجة المستحقة (من {q?.marks||0})<input type="number" min="0" max={q?.marks||0} step="any" value={manualScores[attempt.id]?.[d.questionId]??""} onChange={e=>setManualScores(all=>({...all,[attempt.id]:{...all[attempt.id],[d.questionId]:e.target.value}}))}/></label></div>})}<Button onClick={()=>grade(attempt)} disabled={busy}>حفظ تصحيح المحاولة</Button></div>)}{!pending.length&&<p className="muted">لا توجد محاولات مشتركة بانتظار التصحيح.</p>}</section>}
 </Shell>;
}
function SettingsPage(){
 const store=useStore(),navigate=useNavigate();const [name,setName]=useState(store.profile?.name||""),[specialty,setSpecialty]=useState(store.profile?.specialty||""),[lessonSubject,setLessonSubject]=useState("arabic"),[lesson,setLesson]=useState(""),[notice,setNotice]=useState("");
 function addLesson(e){e.preventDefault();const value=lesson.trim();if(!value)return;const current=store.lessons[lessonSubject]||[];if(current.includes(value)){setNotice("عنوان الدرس موجود بالفعل.");return;}store.saveLessons(lessonSubject,[...current,value]);setLesson("");setNotice("تم حفظ عنوان الدرس.");}
 function backup(){const blob=new Blob([store.exportBackup()],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="nevero-backup.json";a.click();URL.revokeObjectURL(url);}
 function restore(e){const file=e.target.files?.[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const data=JSON.parse(reader.result);if(!Array.isArray(data.questions)||!Array.isArray(data.exams))throw new Error();store.importBackup(data);setNotice("تم استيراد النسخة الاحتياطية.");}catch{setNotice("ملف النسخة الاحتياطية غير صالح.");}};reader.readAsText(file);e.target.value="";}
 async function saveProfile(e){e.preventDefault();if(!name.trim()||!specialty)return;const {error}=await supabase.from("profiles").update({display_name:name.trim(),specialty,updated_at:new Date().toISOString()}).eq("user_id",store.profile.id);if(error){setNotice(`تعذر حفظ بيانات الحساب على السحابة: ${error.message}`);return;}store.updateProfile({name:name.trim(),specialty});setNotice("تم حفظ بيانات الحساب على Supabase.");}
 return <Shell title="الإعدادات" subtitle="إدارة ملفك الشخصي والمظهر وعناوين الدروس والنسخ الاحتياطي."><div className="settings-grid"><section className="detail-panel"><h3>الحساب ومادة التخصص</h3><form onSubmit={saveProfile} className="settings-form"><label>اسم الحساب<input value={name} onChange={e=>setName(e.target.value)}/></label><label>مادة التخصص<select value={specialty} onChange={e=>setSpecialty(e.target.value)}>{SPECIALTY_OPTIONS.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><Button type="submit">حفظ البيانات</Button></form><p className="muted">بيانات التطبيق تُحفظ محليًا وتُزامن مع مساحة حسابك السحابية. حالة المزامنة الحالية: {store.syncStatus==="saved"?"مكتمل":store.syncStatus==="saving"?"جارٍ الحفظ":store.syncStatus==="loading"?"جارٍ التحميل":store.syncStatus==="conflict"?"يوجد تعديل محلي لم تتم مزامنته؛ صدّر نسخة احتياطية قبل المتابعة.":store.syncStatus==="retrying"?"جارٍ إعادة الاتصال بالسحابة":"تحتاج مراجعة إعدادات قاعدة البيانات"}.</p></section><section className="detail-panel account-security-panel"><h3>الأمان وإدارة الحساب</h3><p className="muted">الحساب: {store.profile?.role==="admin"?"مسؤول النظام":"طالب"} · الصلاحيات لا يمكن تغييرها من هذه الشاشة.</p><ConfirmAction label="حذف حسابي نهائيًا" variant="danger" message="سيتم حذف حسابك وبياناته السحابية المرتبطة به نهائيًا، ولا يمكن التراجع عن ذلك. هل أنت متأكد؟" onConfirm={async()=>{const {error}=await supabase.rpc("delete_my_account");if(error){setNotice(`تعذر حذف الحساب: ${error.message}. تأكد من تشغيل تحديث قاعدة البيانات.`);return;}localStorage.removeItem(`nevero-data:${store.profile.id}`);localStorage.removeItem(`nevero-profile:${store.profile.id}`);localStorage.removeItem(`nevero-sync-conflict:${store.profile.id}`);if(localStorage.getItem("nevero-data-owner")===store.profile.id){localStorage.removeItem("nevero-data-owner");localStorage.removeItem("nevero-data");}await supabase.auth.signOut();}}/><small className="muted">لحماية الحساب، عملية الحذف تنفذ من قاعدة البيانات وتزيل البيانات التابعة له.</small></section><section className="detail-panel"><h3>المظهر</h3><div className="settings-row"><span>الوضع الداكن</span><label className="switch-line"><input type="checkbox" checked={store.settings.theme==="dark"} onChange={e=>store.updateSettings({theme:e.target.checked?"dark":"light"})}/> تفعيل</label></div></section><section className="detail-panel"><h3>الإشعارات</h3><p className="muted">تُحفظ تفضيلاتك، وسيتم تفعيل التنبيهات عند ربط خدمة الحسابات والإشعارات.</p><div className="settings-row"><span>إشعار ظهور النتائج</span><input type="checkbox" checked={store.settings.notifications?.results!==false} onChange={e=>store.updateSettings({notifications:{...store.settings.notifications,results:e.target.checked}})}/></div><div className="settings-row"><span>إشعار اكتمال التصحيح اليدوي</span><input type="checkbox" checked={store.settings.notifications?.grading!==false} onChange={e=>store.updateSettings({notifications:{...store.settings.notifications,grading:e.target.checked}})}/></div></section><section className="detail-panel"><h3>عناوين الدروس</h3><p className="muted">أضف عناوين الدروس لكل مادة. هتظهر كاقتراحات عند إنشاء السؤال.</p><form className="settings-form" onSubmit={addLesson}><label>المادة<select value={lessonSubject} onChange={e=>setLessonSubject(e.target.value)}>{subjectsFor(store.profile?.specialty).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>عنوان الدرس<input value={lesson} onChange={e=>setLesson(e.target.value)} placeholder="مثال: الدرس الأول"/></label><Button type="submit">إضافة عنوان</Button></form><ul className="lesson-list">{(store.lessons[lessonSubject]||[]).map(x=><li key={x}>{x}<button type="button" onClick={()=>store.saveLessons(lessonSubject,(store.lessons[lessonSubject]||[]).filter(y=>y!==x))}>حذف</button></li>)}</ul></section><section className="detail-panel"><h3>البيانات والنسخ الاحتياطي</h3><p className="muted">احتفظ بنسخة من بياناتك أو استعد نسخة سابقة.</p><div className="settings-actions"><Button onClick={backup}>تصدير نسخة احتياطية</Button><label className="btn outline file-button">استيراد نسخة احتياطية<input type="file" accept="application/json,.json" onChange={restore}/></label></div>{store.syncStatus==="conflict"&&<div className="sync-conflict-panel"><p className="form-error">فيه بيانات محلية اتعدلت أثناء انقطاع الاتصال، والنسخة السحابية مختلفة. صدّر نسخة احتياطية أولًا ثم اختر إن كنت تريد استبدال النسخة السحابية بالبيانات المحلية.</p><ConfirmAction label="استبدال النسخة السحابية بالنسخة المحلية" variant="danger" message="سيتم رفع البيانات المحلية الحالية واستبدال النسخة السحابية بالكامل. صدّر نسخة احتياطية أولًا. هل تريد المتابعة؟" onConfirm={store.resolveSyncConflict}/></div>}<p className="muted">إعادة الجولة التعريفية متاحة من هنا.</p><Button variant="soft" onClick={()=>{store.updateSettings({onboardingComplete:false});navigate("/")}}>إعادة الجولة التعريفية</Button></section></div>{notice&&<p className="success-note">{notice}</p>}</Shell>;
}

function AttemptsLibrary(){const {subjectId}=useParams(),store=useStore(),subject=subjectsFor(store.profile?.specialty).find(s=>s.id===subjectId);if(!subject)return <NotFound/>;const drafts=store.drafts.filter(d=>store.exams.find(e=>e.id===d.examId)?.subject===subjectId),attempts=store.attempts.filter(a=>a.subject===subjectId);return <Shell title="مكتبة الامتحانات" subtitle={`محاولاتك ونتائجك في ${subject.name} فقط.`}><div className="simple-list">{drafts.map(d=>{const exam=store.exams.find(e=>e.id===d.examId);if(!exam)return null;return <div className={`list-row subject-exam-row subject-exam-row-${exam.subject}`} key={d.examId}><div className="row-icon">◷</div><div className="row-main"><b>{exam.title}</b><small>محاولة محفوظة تلقائيًا · {Math.ceil(d.seconds/60)} دقيقة متبقية</small></div><Button to={`/take/${exam.id}`}>استكمال المحاولة</Button></div>})}{attempts.map(a=><div className={`list-row subject-exam-row subject-exam-row-${a.subject}`} key={a.id}><div className="row-icon">✓</div><div className="row-main"><b>{a.title}</b><small>{subjectName(a.subject)} · {new Date(a.createdAt).toLocaleString("ar-EG")} · {a.pending?"بانتظار التصحيح":"تم التسليم"}</small></div><strong>{a.pending?"بانتظار التصحيح":`${a.score}/${a.total}`}</strong><Button to={`/attempts/${a.id}`} variant="outline">عرض الورقة</Button></div>)}{!drafts.length&&!attempts.length&&<Empty title="لسه مفيش محاولات" text="أي امتحان تبدأه أو تسلّمه هيظهر هنا."/>}</div></Shell>}
function AttemptAnswer({question,answer}){
 const q=question;
 if(q.type==="multiple-choice")return q.options.map((o,i)=><label className="answer-option" key={i}><input type="radio" disabled checked={answer===o.text} readOnly/>{o.text}</label>);
 if(q.type==="multiple-select")return q.options.map((o,i)=><label className="answer-option" key={i}><input type="checkbox" disabled checked={(answer||[]).includes(o.text)} readOnly/>{o.text}</label>);
 if(q.type==="true-false")return <div className="answer-row">{["true","false"].map(v=><label className="answer-option" key={v}><input type="radio" disabled checked={answer===v} readOnly/>{v==="true"?"صح":"خطأ"}</label>)}</div>;
 if(["short-answer","numeric"].includes(q.type))return <input className="answer-input" disabled value={answer??""} placeholder="لم تتم الإجابة"/>;
 if(q.type==="essay")return <textarea className="answer-input essay-paper" rows="5" disabled value={answer??""} placeholder="لم تتم الإجابة"/>;
 if(q.type==="drawing")return <div className="draw-wrap"><div className="draw-toolbar">{["قلم","تمييز","ممحاة","خط","مستطيل","دائرة","سهم"].map(label=><button type="button" key={label} disabled>{label}</button>)}<label>اللون<input type="color" disabled defaultValue="#27334a"/></label><label>السمك<input type="range" disabled defaultValue="3"/></label><button type="button" disabled>تراجع</button><button type="button" disabled>إعادة</button></div>{typeof answer==="string"&&answer.startsWith("data:image/")?<img className="answer-drawing" src={answer} alt="رسم إجابة الطالب"/>:<div className="draw-answer-placeholder"/>}</div>;
 if(q.type==="matching")return q.pairs.map((pair,i)=><label className="match-row" key={i}><b>{pair.left}</b><select disabled value={answer?.[i]||""}><option value="">لم يتم الاختيار</option>{(q.matchOptions||q.pairs.map(item=>item.right)).map((item,j)=><option key={j} value={item}>{item}</option>)}</select></label>);
 if(q.type==="ordering")return <div className="ordering-answer">{(Array.isArray(answer)?answer:q.items||[]).map((item,i)=><div className="order-choice" key={`${item}-${i}`}>{item}<span><button type="button" disabled>↑</button><button type="button" disabled>↓</button></span></div>)}</div>;
 return <p>{answer==null||answer===""?"لم تتم الإجابة":String(answer)}</p>;
}
function AttemptDetail(){
 const {attemptId}=useParams(),store=useStore(),attempt=store.attempts.find(a=>a.id===attemptId);
 useEffect(()=>{if(!attempt?.serverGraded||!attempt.remoteAttemptId)return;let alive=true;(async()=>{const {data,error}=await supabase.rpc("get_shared_attempt_result",{p_attempt_id:attempt.remoteAttemptId});if(!alive||error||!data)return;store.updateAttempt({...attempt,score:Number(data.score||0),total:Number(data.total||0),pending:Boolean(data.pending),details:(data.details||[]).map(d=>({...d,questionId:attempt.questionSnapshot?.find(q=>q.remoteQuestionId===d.questionId)?.id||d.questionId}))});})();return()=>{alive=false};},[attempt?.remoteAttemptId,attempt?.pending]);
 if(!attempt)return <NotFound/>;
 const qs=attempt.questionSnapshot||attempt.details.map(d=>store.questions.find(q=>q.id===d.questionId)).filter(Boolean),reviewIds=attempt.answers?.__review||[],answeredCount=attempt.details.filter(d=>{const a=d.answer;if(a===undefined||a===null||a==="")return false;if(Array.isArray(a))return a.length>0;if(typeof a==="object")return Object.values(a).some(v=>v!==""&&v!==undefined&&v!==null);return String(a).trim().length>0;}).length;
 return <Shell title="ورقة الإجابة المحفوظة" subtitle={`${attempt.title} · ${new Date(attempt.createdAt).toLocaleString("ar-EG")}`}>
  <div className={`take-list take-paper attempt-paper subject-paper-${attempt.subject}`} style={{width:`min(100%, ${attempt.paperWidth||900}px)`,margin:"0 auto"}}>
   {attempt.answers?.__paperAnnotations&&<AnnotationArtwork value={attempt.answers.__paperAnnotations}/>}
   <div className="exam-paper-content">
    <div className="paper-subject-ornament"><SubjectMotif subject={attempt.subject} compact/><span>{subjectDesign(attempt.subject).eyebrow}</span><b>{subjectDesign(attempt.subject).mark}</b></div>
    <div className="paper-heading"><b>{attempt.title}</b><span>{subjectName(attempt.subject)}</span><span>اسم الطالب: {store.profile?.name||""}</span></div>
    {qs.map((q,i)=>{const d=attempt.details.find(x=>x.questionId===q.id),answer=d?.answer;return <div className="take-card" key={q.id}><div className="take-title"><span>السؤال {i+1}</span><b>{q.marks} درجات</b><span className={`mark-review-btn ${reviewIds.includes(q.id)?"active":""}`}>{reviewIds.includes(q.id)?"★ للمراجعة":"☆ علّم للمراجعة"}</span></div><h3>{q.text}</h3><AttemptAnswer question={q} answer={answer}/></div>})}
    <div className="paper-subject-footer"><span>{subjectDesign(attempt.subject).motif}</span><b>NEVERO EXAMS · {subjectName(attempt.subject)}</b><span>{subjectDesign(attempt.subject).mark}</span></div>
    <div className="submit-area"><p>تم حل {answeredCount} من {qs.length} سؤال. {qs.length-answeredCount?`لسه عندك ${qs.length-answeredCount} سؤال بدون إجابة.`:"كل الأسئلة عليها إجابات."} {reviewIds.length?`علّمت ${reviewIds.length} سؤال للمراجعة.`:""} راجع إجاباتك قبل التسليم.</p><span className="btn primary">تم تسليم الامتحان</span></div>
   </div>
  </div>
  <div className="detail-panel attempt-score-panel"><b>{attempt.pending?"حالة التصحيح: لم يكتمل بعد — الدرجة النهائية هتظهر بعد تصحيح كل الأسئلة.":`الدرجة النهائية: ${attempt.score} من ${attempt.total}`}</b><div className="form-actions"><Button to={`/subject/${attempt.subject}/library`} variant="outline">رجوع للمكتبة</Button>{attempt.pending&&!attempt.serverGraded&&<Button to={`/grading/${attempt.id}`}>استكمال التصحيح</Button>}{attempt.pending&&attempt.serverGraded&&<span className="muted">في انتظار تصحيح المسؤول</span>}</div></div>
 </Shell>;
}
function HelpPage(){return <Shell title="المساعدة" subtitle="إرشادات سريعة لاستخدام Nevero."><div className="settings-grid"><section className="detail-panel"><h3>ابدأ من المادة</h3><p className="muted">اختار المادة من الصفحة الرئيسية. هتلاقي داخلها بنك الأسئلة والامتحانات ومكتبة المحاولات الخاصة بيها.</p><Button to="/">الذهاب للرئيسية</Button></section><section className="detail-panel"><h3>حل الامتحان والرسم</h3><p className="muted">احفظ إجاباتك تلقائيًا، واستخدم أدوات الرسم والتعليق داخل ورقة الامتحان. تقدر ترجع للمحاولة غير المكتملة من قسم آخر نشاط.</p></section><section className="detail-panel"><h3>النتائج والتصحيح</h3><p className="muted">الأسئلة الموضوعية تُصحح تلقائيًا، أما المقالي والرسم فيحتاجان تصحيحًا يدويًا. الدرجة النهائية لا تظهر إلا بعد اكتمال التصحيح.</p></section><section className="detail-panel"><h3>النسخ الاحتياطي</h3><p className="muted">من الإعدادات تقدر تصدّر نسخة احتياطية من بياناتك أو تستعيد نسخة سابقة.</p><Button to="/settings" variant="outline">فتح الإعدادات</Button></section></div></Shell>}
function NotFound(){return <Shell title="الصفحة غير موجودة"><Empty title="مش لاقيين الصفحة دي" text="ممكن تكون الصفحة اتحذفت أو الرابط غير صحيح." action={<Button to="/">الرجوع للرئيسية</Button>}/></Shell>}
function Router(){const store=useStore();if(!store.profile)return <AccountSetup/>;return <Routes><Route path="/" element={<Home/>}/><Route path="/subject/:subjectName" element={<Subject/>}/><Route path="/questions" element={<Questions/>}/><Route path="/questions/new" element={<QuestionEditor/>}/><Route path="/questions/:questionId/edit" element={<QuestionEditor/>}/><Route path="/exams" element={<Exams/>}/><Route path="/shared" element={<SharedExams/>}/><Route path="/attempts" element={<NotFound/>}/><Route path="/subject/:subjectId/library" element={<AttemptsLibrary/>}/><Route path="/attempts/:attemptId" element={<AttemptDetail/>}/><Route path="/settings" element={<SettingsPage/>}/><Route path="/help" element={<HelpPage/>}/><Route path="/exams/new" element={<ExamEditor/>}/><Route path="/exams/:examId" element={<ExamDetail/>}/><Route path="/take/:examId" element={<TakeExam/>}/><Route path="/results/latest" element={<LatestResult/>}/><Route path="/grading/latest" element={<ManualGrading/>}/><Route path="/grading/:attemptId" element={<ManualGrading/>}/><Route path="/mistakes" element={<Mistakes/>}/><Route path="/statistics" element={<Statistics/>}/><Route path="*" element={<NotFound/>}/></Routes>}
export default function App(){return <AuthGate>{(user,profile)=><AppProvider key={user.id} userId={user.id} initialProfile={profile}><BrowserRouter><Router/></BrowserRouter></AppProvider>}</AuthGate>}
