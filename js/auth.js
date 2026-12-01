export async function signUp(client, { fullName, username, email, password }) {
  const { data, error } = await client.auth.signUp({ email, password, options: { data: { full_name: fullName, username: username.toLowerCase() } } });
  if (error) throw error;
  return data;
}

export async function signIn(client, { identifier, password, remember }) {
  let email = identifier.trim();
  if (!email.includes('@')) {
    const { data, error } = await client.functions.invoke('auth-with-username', { body: { username: email.toLowerCase(), password } });
    if (error || !data?.session) throw new Error(data?.error || 'تسجيل الدخول باسم المستخدم يتطلب نشر دالة auth-with-username؛ جرّب البريد الإلكتروني مؤقتًا.');
    const { error: sessionError } = await client.auth.setSession(data.session);
    if (sessionError) throw sessionError;
    return data.user;
  }
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user;
}

export async function requestPasswordReset(client, email, redirectTo) {
  const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw error;
}

export async function updatePassword(client, password) {
  const { error } = await client.auth.updateUser({ password });
  if (error) throw error;
}
