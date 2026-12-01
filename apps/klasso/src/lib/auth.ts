import 'server-only';
import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import { createServerClient } from '@supabase/ssr';

export type Session = { userId: string; email: string | null };

const DEV_COOKIE = 'klasso_dev';

/**
 * Modo de login de desenvolvimento (usuários fictícios do seed): só liga quando
 *  - KLASSO_AUTH_MODE=dev, E
 *  - KLASSO_DEV_SECRET tem 32+ caracteres, E
 *  - não é a produção da Vercel (VERCEL_ENV=production nunca aceita), E
 *  - fora do "next dev", exige também KLASSO_ALLOW_DEV_AUTH=true (usado pelos testes E2E).
 */
export function devAuthEnabled(): boolean {
  if (process.env.KLASSO_AUTH_MODE !== 'dev') return false;
  if (process.env.VERCEL_ENV === 'production') return false;
  if ((process.env.KLASSO_DEV_SECRET ?? '').length < 32) return false;
  if (process.env.NODE_ENV === 'production' && process.env.KLASSO_ALLOW_DEV_AUTH !== 'true') return false;
  return true;
}

const devKey = () => new TextEncoder().encode(process.env.KLASSO_DEV_SECRET);

export async function supabaseServer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Supabase não configurado (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).');
  const store = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // chamado de Server Component: o middleware renova os cookies
        }
      },
    },
  });
}

export async function getSession(): Promise<Session | null> {
  if (devAuthEnabled()) {
    const token = (await cookies()).get(DEV_COOKIE)?.value;
    if (!token) return null;
    try {
      const { payload } = await jwtVerify(token, devKey(), { issuer: 'klasso-dev' });
      return { userId: String(payload.sub), email: (payload.email as string) ?? null };
    } catch {
      return null;
    }
  }
  const supabase = await supabaseServer();
  // getUser valida o token no servidor do Supabase (não confia só no cookie)
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return { userId: data.user.id, email: data.user.email ?? null };
}

export async function devSignIn(userId: string, email: string) {
  if (!devAuthEnabled()) throw new Error('login de desenvolvimento desligado');
  const token = await new SignJWT({ email })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuer('klasso-dev')
    .setIssuedAt()
    .setExpirationTime('8h')
    .sign(devKey());
  (await cookies()).set(DEV_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && !process.env.KLASSO_ALLOW_DEV_AUTH, path: '/', maxAge: 8 * 3600 });
}

export async function signOut() {
  if (devAuthEnabled()) {
    (await cookies()).delete(DEV_COOKIE);
    return;
  }
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
}
