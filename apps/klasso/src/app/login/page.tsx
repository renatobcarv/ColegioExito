import { redirect } from 'next/navigation';
import { devAuthEnabled, getSession } from '@/lib/auth';
import { entrar, entrarDev } from '@/server/actions';
import { Flash } from '@/components/ui';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Entrar' };

const DEMO = [
  { id: '30000000-0000-4000-8000-000000000001', nome: 'Henrique (gestor · demo)', papel: 'Gestão — visão consolidada' },
  { id: '30000000-0000-4000-8000-000000000002', nome: 'Coordenação (demo)', papel: 'Coordenação' },
  { id: '30000000-0000-4000-8000-000000000003', nome: 'Matriculador A (demo)', papel: 'Matriculador · meta 40' },
  { id: '30000000-0000-4000-8000-000000000004', nome: 'Matriculador B (demo)', papel: 'Matriculador · meta 30' },
  { id: '30000000-0000-4000-8000-000000000005', nome: 'Matriculador C (demo)', papel: 'Matriculador · presencial e remoto' },
  { id: '30000000-0000-4000-8000-000000000006', nome: 'Financeiro (demo)', papel: 'Financeiro — valida e confirma' },
];

const ERROS: Record<string, string> = {
  sem_vinculo: 'Seu login existe, mas ainda não está vinculado a uma unidade. Peça acesso à gestão.',
  config: 'O login ainda não está configurado neste ambiente.',
};

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const dev = devAuthEnabled();
  if (!sp.erro && (await getSession().catch(() => null))) redirect('/inicio');
  return (
    <div className="login">
      <section className="login__art" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/klasso-dark.svg" alt="" width={180} height={46} style={{ width: 180, height: 'auto' }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="ill" src="/illustrations/login.svg" alt="" width={420} height={300} />
        <p className="small">TEC Mais Valparaíso de Goiás · ambiente do Colégio Êxito</p>
      </section>
      <section className="login__form">
        <div className="login__card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/klasso-light.svg" alt="Klasso" width={150} height={38} style={{ width: 150, height: 'auto' }} />
          <div>
            <h1>Entrar no Klasso</h1>
            <p className="muted small">Gestão de metas e matrículas da TEC Mais Valparaíso / GO.</p>
          </div>
          <Flash erro={sp.erro ? ERROS[sp.erro] ?? sp.erro : undefined} />
          {dev ? (
            <>
              <div className="alert alert--warn" role="note">
                <span><strong>Ambiente de desenvolvimento.</strong> Usuários e dados fictícios. Este modo não existe em produção.</span>
              </div>
              <form action={entrarDev} className="user-pick">
                {DEMO.map((u) => (
                  <button key={u.id} type="submit" name="user_id" value={u.id}>
                    <span><strong>{u.nome}</strong><br /><small>{u.papel}</small></span>
                    <span aria-hidden="true">→</span>
                  </button>
                ))}
              </form>
            </>
          ) : (
            <form action={entrar} className="form">
              <label className="f">E-mail<input type="email" name="email" required autoComplete="username" /></label>
              <label className="f">Senha<input type="password" name="senha" required autoComplete="current-password" minLength={6} /></label>
              <button className="btn btn--primary" type="submit">Entrar</button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
