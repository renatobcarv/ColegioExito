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
          <img src="/brand/tecmais-dark.png" alt="TEC Mais Cursos Técnicos" width={900} height={240} />
          <p className="side__unit">Gestão comercial · Valparaíso / GO</p>
        </div>
        <Nav itens={itens} />
        <div className="side__foot">
          <div className="side__me">
            <strong>{membro.nome}</strong>
            <span>{PAPEL_ROTULO[membro.papel]} · {membro.unidade}</span>
          </div>
          <form action={sair}><button type="submit">Sair</button></form>
          <p className="side__credit">Desenvolvido por Klasso</p>
        </div>
      </aside>
      <main className="main" id="conteudo">{children}</main>
    </div>
  );
}
