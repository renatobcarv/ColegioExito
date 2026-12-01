import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

// Renova a sessão do Supabase a cada requisição e manda para /login quem não está autenticado.
// A autorização de verdade acontece no servidor (getSession + papel) e no banco (RLS).
const PUBLICAS = ['/login', '/api/webhooks/'];

export async function middleware(req: NextRequest) {
  const publica = PUBLICAS.some((p) => req.nextUrl.pathname.startsWith(p));
  let res = NextResponse.next({ request: req });

  if (process.env.KLASSO_AUTH_MODE === 'dev') {
    if (!publica && !req.cookies.get('klasso_dev')) return NextResponse.redirect(new URL('/login', req.url));
    return res;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return publica ? res : NextResponse.redirect(new URL('/login?erro=config', req.url));

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  if (!data.user && !publica) return NextResponse.redirect(new URL('/login', req.url));
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|brand/|illustrations/|favicon.ico).*)'],
};
