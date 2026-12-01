import { contexto, PAPEL_ROTULO, veEquipe, podeDefinirMetas } from '@/server/session';
import { sair } from '@/server/actions';
import { Nav, type Item } from '@/components/Nav';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { membro } = await contexto();
  const itens: Item[] = [
    { href: '/inicio', rotulo: 'Visão geral', icone: 'dashboard' },
    ...(veEquipe(membro.papel) ? [{ href: '/gestao', rotulo: 'Gestão da equipe', icone: 'team' } as Item] : []),
    { href: '/metas', rotulo: podeDefinirMetas(membro.papel) ? 'Metas e calendário' : 'Minha meta', icone: 'goals' },
    { href: '/matriculas', rotulo: 'Matrículas', icone: 'enrollment' },
  ];
  return (
    <div className="shell">
      <aside className="side">
        <div className="side__brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/klasso-dark.svg" alt="Klasso" width={250} height={64} />
          <p className="side__unit">TEC Mais · Valparaíso / GO</p>
        </div>
        <Nav itens={itens} />
        <div className="side__foot">
          <div className="side__me">
            <strong>{membro.nome}</strong>
            <span>{PAPEL_ROTULO[membro.papel]} · {membro.unidade}</span>
          </div>
          <form action={sair}><button type="submit">Sair</button></form>
        </div>
      </aside>
      <main className="main" id="conteudo">{children}</main>
    </div>
  );
}
