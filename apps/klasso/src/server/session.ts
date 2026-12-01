import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { asUser } from '@/lib/db';

export type Papel = 'admin' | 'gestor' | 'coordenador' | 'matriculador' | 'financeiro';
export type Membro = {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  branch_id: string;
  organization_id: string;
  unidade: string;
  dados_sinteticos: boolean;
};
export type Contexto = { userId: string; email: string | null; membro: Membro };

export const PAPEL_ROTULO: Record<Papel, string> = {
  admin: 'Administração',
  gestor: 'Gestão',
  coordenador: 'Coordenação',
  matriculador: 'Matriculador',
  financeiro: 'Financeiro',
};

export const veEquipe = (p: Papel) => p === 'admin' || p === 'gestor' || p === 'coordenador' || p === 'financeiro';
export const veFinanceiro = (p: Papel) => p === 'admin' || p === 'gestor' || p === 'financeiro';
export const podeConfirmar = veFinanceiro;
export const podeDefinirMetas = (p: Papel) => p === 'admin' || p === 'gestor' || p === 'coordenador';
export const podeCadastrar = (p: Papel) => p !== 'financeiro';

/** Sessão + vínculo com a unidade. Sem login → /login. Sem vínculo → /login com aviso. */
export const contexto = cache(async (): Promise<Contexto> => {
  const s = await getSession();
  if (!s) redirect('/login');
  const [m] = await asUser(s.userId, (tx) => tx<Membro[]>`
    select m.id, m.nome, m.email, m.papel, m.branch_id, m.organization_id, b.nome as unidade, b.dados_sinteticos
    from klasso.members m join klasso.branches b on b.id = m.branch_id
    where m.user_id = auth.uid() and m.ativo
    order by m.criado_em limit 1`);
  if (!m) redirect('/login?erro=sem_vinculo');
  return { userId: s.userId, email: s.email, membro: m };
});
