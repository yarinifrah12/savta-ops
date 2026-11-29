'use server';
import { redirect } from 'next/navigation';
import { logout, requestCode, verifyCode } from '@/lib/auth';

export type LoginState = { step: 'email' | 'code'; email: string; error?: string; info?: string };

export async function loginAction(prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get('email') || '');
  if (prev.step === 'email' || form.get('resend')) {
    try {
      const r = await requestCode(email);
      if (!r.ok) return { step: 'email', email, error: r.error };
    } catch {
      return { step: 'email', email, error: 'לא הצלחנו לשלוח קוד כרגע. נסו שוב בעוד כמה דקות.' };
    }
    return { step: 'code', email, info: 'אם הכתובת רשומה אצלנו, נשלח אליה קוד בן 6 ספרות. הקוד תקף ל־10 דקות.' };
  }
  const r = await verifyCode(email, String(form.get('code') || ''));
  if (!r.ok) return { step: 'code', email, error: r.error };
  redirect(r.role === 'CUSTOMER' ? '/' : '/admin');
}

export async function logoutAction() {
  await logout();
  redirect('/login');
}
