import { createClient } from 'npm:@supabase/supabase-js@2';

const headers = { 'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods':'POST, OPTIONS' };
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json'}});

Deno.serve(async request=>{
  if(request.method==='OPTIONS')return new Response('ok',{headers});
  if(request.method!=='POST')return reply({error:'Method not allowed'},405);
  try{
    const token=request.headers.get('Authorization')?.replace(/^Bearer\s+/i,'');if(!token)return reply({error:'تسجيل الدخول مطلوب.'},401);
    const url=Deno.env.get('SUPABASE_URL')!,serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:authData,error:authError}=await admin.auth.getUser(token);if(authError||!authData.user)return reply({error:'الجلسة غير صالحة.'},401);
    const actor=authData.user.id;const {data:actorProfile}=await admin.from('profiles').select('role').eq('id',actor).single();if(actorProfile?.role!=='admin')return reply({error:'ليس لديك صلاحية الإدارة.'},403);
    const body=await request.json();
    if(body.action==='list'){
      const query=String(body.query||'').trim().toLowerCase();const {data:profiles,error}=await admin.from('profiles').select('id,username,full_name,role,created_at').order('created_at',{ascending:false}).limit(100);if(error)throw error;
      const output=[];for(const p of profiles||[]){const {data:u}=await admin.auth.admin.getUserById(p.id);const email=u.user?.email||'';if(!query||`${p.username} ${p.full_name} ${email}`.toLowerCase().includes(query))output.push({...p,email,banned_until:u.user?.banned_until||null});}
      return reply({users:output});
    }
    const target=String(body.user_id||'');if(!target||target===actor)return reply({error:'لا يمكن تنفيذ هذا الإجراء على حسابك.'},400);
    const {data:targetProfile,error:targetError}=await admin.from('profiles').select('id,role').eq('id',target).single();if(targetError||!targetProfile)return reply({error:'المستخدم غير موجود.'},404);
    if(body.action==='role'){
      if(!['user','admin'].includes(body.role))return reply({error:'الدور المطلوب غير صالح.'},400);
      if(targetProfile.role==='admin'&&body.role!=='admin'){const {count}=await admin.from('profiles').select('*',{count:'exact',head:true}).eq('role','admin');if((count||0)<=1)return reply({error:'يجب أن يبقى مدير واحد على الأقل.'},409);}
      const {error}=await admin.from('profiles').update({role:body.role}).eq('id',target);if(error)throw error;return reply({ok:true});
    }
    if(body.action==='ban'){
      const {error}=await admin.auth.admin.updateUserById(target,{ban_duration:body.banned?'876000h':'none'});if(error)throw error;return reply({ok:true});
    }
    if(body.action==='delete'){
      if(targetProfile.role==='admin'){const {count}=await admin.from('profiles').select('*',{count:'exact',head:true}).eq('role','admin');if((count||0)<=1)return reply({error:'لا يمكن حذف المدير الوحيد.'},409);}
      const {error}=await admin.auth.admin.deleteUser(target);if(error)throw error;return reply({ok:true});
    }
    return reply({error:'الإجراء غير معروف.'},400);
  }catch(error){return reply({error:error instanceof Error?error.message:'حدث خطأ غير متوقع.'},500);}
});
