'use server';
import { redirect } from 'next/navigation';
import { activate, homeOf, logout, passwordLogin } from '@/lib/auth';

export type LoginState = { email: string; error?: string };

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get('email') || '').slice(0, 200);
  const r = await passwordLogin(email, String(form.get('password') || ''));
  if (!r.ok) return { email, error: r.error };
  redirect(homeOf(r.role!));
}

export type ActivateState = { error?: string };
export async function activateAction(_prev: ActivateState, form: FormData): Promise<ActivateState> {
  const pw = String(form.get('password') || '');
  if (pw !== String(form.get('confirm') || '')) return { error: 'שתי הסיסמאות לא זהות.' };
  const r = await activate(String(form.get('t') || ''), pw);
  if (!r.ok) return { error: r.error };
  redirect(homeOf(r.role!));
}

export async function logoutAction() {
  await logout();
  redirect('/login');
}
