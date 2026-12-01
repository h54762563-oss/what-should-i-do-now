import { createClient } from 'npm:@supabase/supabase-js@2';

const headers = { 'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods':'POST, OPTIONS' };
const reply = (body:unknown,status=200) => new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json'}});

Deno.serve(async request => {
  if(request.method==='OPTIONS') return new Response('ok',{headers});
  if(request.method!=='POST') return reply({error:'Method not allowed'},405);
  try {
    const {username,password}=await request.json();
    if(typeof username!=='string'||typeof password!=='string'||username.length>24||password.length<1) return reply({error:'أدخل اسم المستخدم وكلمة المرور.'},400);
    const url=Deno.env.get('SUPABASE_URL')!, serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, anonKey=Deno.env.get('SUPABASE_ANON_KEY')!;
    const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:profile,error:profileError}=await admin.from('profiles').select('id').eq('username',username.toLowerCase()).maybeSingle();
    if(profileError||!profile) return reply({error:'بيانات الدخول غير صحيحة.'},401);
    const {data:userData,error:userError}=await admin.auth.admin.getUserById(profile.id);
    if(userError||!userData.user?.email) return reply({error:'تعذر تسجيل الدخول بهذا الحساب.'},401);
    const publicClient=createClient(url,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error}=await publicClient.auth.signInWithPassword({email:userData.user.email,password});
    if(error||!data.session) return reply({error:'بيانات الدخول غير صحيحة.'},401);
    return reply({session:data.session,user:data.user});
  } catch { return reply({error:'تعذر إكمال تسجيل الدخول. حاول مرة أخرى.'},400); }
});
