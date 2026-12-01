import { createClient } from 'npm:@supabase/supabase-js@2';

const headers={ 'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS' };
Deno.serve(async request=>{
  if(request.method==='OPTIONS')return new Response('ok',{headers});
  if(request.method!=='POST')return Response.json({error:'Method not allowed'},{status:405,headers});
  const token=request.headers.get('Authorization')?.replace(/^Bearer\s+/i,'');if(!token)return Response.json({error:'تسجيل الدخول مطلوب.'},{status:401,headers});
  try{
    const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error}=await admin.auth.getUser(token);if(error||!data.user)return Response.json({error:'الجلسة غير صالحة.'},{status:401,headers});
    const deleted=await admin.auth.admin.deleteUser(data.user.id);if(deleted.error)throw deleted.error;
    return Response.json({ok:true},{headers});
  }catch(error){return Response.json({error:error instanceof Error?error.message:'تعذر حذف الحساب.'},{status:500,headers});}
});
