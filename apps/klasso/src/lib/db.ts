import 'server-only';
import postgres from 'postgres';

// Conexão do servidor. Em produção (Supabase): use a string do pooler em modo transação.
// Nunca exponha esta variável ao navegador.
const url = process.env.KLASSO_DATABASE_URL;

type Sql = ReturnType<typeof postgres>;
let _sql: Sql | null = null;

export function sql(): Sql {
  if (!url) throw new Error('KLASSO_DATABASE_URL não configurada.');
  _sql ??= postgres(url, {
    max: Number(process.env.KLASSO_DB_POOL ?? 5),
    prepare: false, // compatível com o pooler do Supabase (modo transação)
    idle_timeout: 20,
    connection: { application_name: 'klasso' },
  });
  return _sql;
}

export type Tx = postgres.TransactionSql;

/**
 * Executa como o usuário autenticado: papel "authenticated" + claims do JWT na transação.
 * As regras de acesso (RLS) e as funções do banco enxergam esse usuário em auth.uid().
 */
export async function asUser<T>(userId: string, fn: (tx: Tx) => Promise<T>, email?: string): Promise<T> {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new Error('usuário inválido');
  const claims = JSON.stringify({ sub: userId, role: 'authenticated', email: email ?? null });
  return sql().begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${claims}, true), set_config('request.jwt.claim.sub', ${userId}, true)`;
    await tx.unsafe('set local role authenticated');
    await tx`set local timezone = 'America/Sao_Paulo'`;
    return fn(tx);
  }) as Promise<T>;
}

/**
 * Só para integrações do servidor (webhooks). Em produção a conexão é o usuário "klasso_app",
 * que fora do papel authenticated só executa as funções de integração (db/migrations/0004).
 */
export async function asService<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return sql().begin(async (tx) => fn(tx)) as Promise<T>;
}

/** Erro de regra de negócio vindo do banco (raise com hint = código). */
export class RegraError extends Error {
  constructor(public codigo: string, mensagem: string) {
    super(mensagem);
  }
}

export function traduzErro(e: unknown): RegraError | null {
  const pg = e as { code?: string; message?: string; hint?: string };
  if (pg?.code === 'P0001') return new RegraError(pg.hint ?? 'regra', pg.message ?? 'Operação não permitida.');
  if (pg?.code === '42501') return new RegraError('sem_permissao', 'Você não tem permissão para esta operação.');
  if (pg?.code === '23505') return new RegraError('duplicado', 'Registro duplicado.');
  return null;
}
