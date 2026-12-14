import { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const SPECIALTIES = [
  { id: 'programming', name: 'البرمجة' },
  { id: 'psychology', name: 'علم النفس' },
];

function AuthScreen() {
  const [mode, setMode] = useState('signin');
  const [name, setName] = useState('');
  const [specialty, setSpecialty] = useState('programming');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      if (mode === 'forgot') {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/` });
        if (resetError) throw resetError;
        setMessage('لو البريد مسجل، هتوصلك رسالة فيها رابط تعيين كلمة مرور جديدة. راجع صندوق الوارد والرسائل غير المرغوب فيها.');
      } else if (mode === 'signup') {
        if (!name.trim()) throw new Error('اكتب اسمك.');
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(), password,
          options: { data: { display_name: name.trim(), specialty } },
        });
        if (signUpError) throw signUpError;
        if (data.session && data.user) {
          const { error: profileError } = await supabase.from('profiles').update({
            display_name: name.trim(), specialty, updated_at: new Date().toISOString(),
          }).eq('user_id', data.user.id);
          if (profileError) throw profileError;
          setMessage('تم إنشاء الحساب. بنجهّز ملفك الشخصي...');
        } else {
          setMessage('تم إنشاء الحساب. افتح رسالة التأكيد في بريدك الإلكتروني، وبعدها ارجع وسجّل الدخول.');
          setMode('signin');
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (signInError) throw signInError;
      }
    } catch (err) {
      setError(err?.message || 'حصلت مشكلة. راجع البيانات وحاول تاني.');
    } finally { setBusy(false); }
  }

  return <div className="setup-screen" dir="rtl"><form className="setup-card auth-card" onSubmit={submit}>
    <div className="brand setup-brand"><span className="brand-mark">N</span><span>NEVERO<small>EXAMS</small></span></div>
    <span className="eyebrow">حساب Nevero</span>
    <h1>{mode === 'signup' ? 'إنشاء حساب جديد' : mode === 'forgot' ? 'استعادة كلمة المرور' : 'تسجيل الدخول'}</h1>
    <p>{mode === 'forgot' ? 'اكتب بريد حسابك وسنبعت لك رابطًا آمنًا لتعيين كلمة مرور جديدة.' : 'سجّل دخولك للوصول إلى بياناتك ومتابعة العمل على أجهزتك.'}</p>
    <div className="auth-switch"><button type="button" className={mode === 'signin' ? 'active' : ''} onClick={() => {setMode('signin');setError('');setMessage('');}}>تسجيل الدخول</button><button type="button" className={mode === 'signup' ? 'active' : ''} onClick={() => {setMode('signup');setError('');setMessage('');}}>حساب جديد</button></div>
    {mode === 'signup' && <><label>اسم المستخدم<input value={name} onChange={e=>setName(e.target.value)} autoComplete="name" required/></label><label>مادة التخصص<select value={specialty} onChange={e=>setSpecialty(e.target.value)}>{SPECIALTIES.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label></>}
    <label>البريد الإلكتروني<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required/></label>
    {mode !== 'forgot' && <label>كلمة المرور<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={6} required/></label>}
    {mode === 'signin' && <button type="button" className="auth-forgot" onClick={()=>{setMode('forgot');setError('');setMessage('');}}>نسيت كلمة المرور؟</button>}
    {error && <p className="form-error" role="alert">{error}</p>}{message && <p className="success-note" role="status">{message}</p>}
    <button className="btn primary auth-submit" type="submit" disabled={busy}>{busy?'لحظة واحدة...':mode === 'signup'?'إنشاء الحساب':mode === 'forgot'?'إرسال رابط الاستعادة':'دخول'}</button>
    <small className="setup-note">بيانات الحساب محمية بالمصادقة وسياسات قاعدة البيانات. لا تشارك كلمة المرور مع أي شخص.</small>
  </form></div>;
}

export default function AuthGate({ children, onProfile }) {
  const [state, setState] = useState({ loading: true, user: null, profile: null, error: '', recovery: false });
  const [newPassword, setNewPassword] = useState('');
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');
  const loadProfile = useCallback(async (user) => {
    if (!user) { setState({ loading: false, user: null, profile: null, error: '' }); return; }
    const { data, error } = await supabase.from('profiles')
      .select('user_id, display_name, specialty, role').eq('user_id', user.id).single();
    if (error) {
      try {
        const cached = JSON.parse(localStorage.getItem(`nevero-profile:${user.id}`) || "null");
        if (cached && cached.id === user.id) {
          const offlineProfile = { ...cached, role: "student", offline: true };
          onProfile?.(offlineProfile);
          setState({ loading: false, user, profile: offlineProfile, error: "" });
          return;
        }
      } catch { /* Ignore an invalid local profile cache. */ }
      setState({ loading: false, user, profile: null, error: `تعذر تحميل الملف الشخصي: ${error.message}` }); return;
    }
    let row = data;
    const requestedSpecialty = user.user_metadata?.specialty;
    if (['programming', 'psychology'].includes(requestedSpecialty) && row.specialty === 'programming' && requestedSpecialty !== row.specialty) {
      const { data: updated, error: updateError } = await supabase.from('profiles').update({ specialty: requestedSpecialty, updated_at: new Date().toISOString() }).eq('user_id', user.id).select('user_id, display_name, specialty, role').single();
      if (updateError) { setState({ loading: false, user, profile: null, error: `تعذر حفظ مادة التخصص: ${updateError.message}` }); return; }
      row = updated;
      await supabase.auth.updateUser({ data: { specialty: null } });
    }
    const profile = { id: row.user_id, name: row.display_name, specialty: row.specialty, role: row.role };
    localStorage.setItem(`nevero-profile:${user.id}`, JSON.stringify(profile));
    onProfile?.(profile);
    setState({ loading: false, user, profile, error: '' });
  }, [onProfile]);

  useEffect(() => {
    if (!isSupabaseConfigured) { setState({ loading: false, user: null, profile: null, error: '' }); return; }
    let alive = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return;
      if (error) setState({ loading: false, user: null, profile: null, error: error.message });
      else loadProfile(data.session?.user || null);
    });
    const recoveryInUrl = window.location.hash.includes('type=recovery');
    if (recoveryInUrl) setState(s => ({...s, recovery:true}));
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (alive && event === 'PASSWORD_RECOVERY') setState(s => ({...s, recovery:true}));
      if (alive) window.setTimeout(() => { if (alive && event !== 'PASSWORD_RECOVERY') loadProfile(session?.user || null); }, 0);
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, [loadProfile]);

  if (!isSupabaseConfigured) return <div className="setup-screen" dir="rtl"><div className="setup-card"><div className="brand setup-brand"><span className="brand-mark">N</span><span>NEVERO<small>EXAMS</small></span></div><h1>إعداد الاتصال بالسحابة</h1><p>قبل تسجيل الدخول، أضف رابط مشروع Supabase ومفتاح publishable/anon في ملف <code>.env.local</code> بجذر المشروع.</p><p className="auth-env-hint">VITE_SUPABASE_URL=رابط_المشروع<br/>VITE_SUPABASE_ANON_KEY=مفتاح_النشر</p><small className="setup-note">استخدم المفتاح العام publishable أو anon فقط. ممنوع وضع service_role أو كلمة مرور قاعدة البيانات داخل التطبيق.</small></div></div>;
  if (state.loading) return <div className="setup-screen" dir="rtl"><div className="setup-card"><h2>جاري التحقق من الحساب...</h2></div></div>;
  if (state.error) return <div className="setup-screen" dir="rtl"><div className="setup-card"><h2>تعذر تحميل الحساب</h2><p className="form-error">{state.error}</p><button className="btn outline" onClick={()=>supabase.auth.signOut()}>تسجيل الخروج</button></div></div>;
  if (state.recovery || window.location.hash.includes('type=recovery')) return <div className="setup-screen" dir="rtl"><form className="setup-card auth-card" onSubmit={async e=>{e.preventDefault();setRecoveryBusy(true);setRecoveryError('');const {error}=await supabase.auth.updateUser({password:newPassword});setRecoveryBusy(false);if(error){setRecoveryError(error.message);return;}window.history.replaceState({},document.title,window.location.pathname);setState(s=>({...s,recovery:false}));setNewPassword('');}}><div className="brand setup-brand"><span className="brand-mark">N</span><span>NEVERO<small>EXAMS</small></span></div><h1>تعيين كلمة مرور جديدة</h1><label>كلمة المرور الجديدة<input type="password" minLength={8} autoComplete="new-password" required value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></label>{recoveryError&&<p className="form-error">{recoveryError}</p>}<button className="btn primary auth-submit" disabled={recoveryBusy}>{recoveryBusy?'جارٍ الحفظ...':'حفظ كلمة المرور'}</button></form></div>;
  if (!state.user || !state.profile) return <AuthScreen/>;
  return children(state.user, state.profile);
}
