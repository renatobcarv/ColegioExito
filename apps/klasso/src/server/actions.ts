'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { asUser, traduzErro } from '@/lib/db';
import { devAuthEnabled, devSignIn, signOut, supabaseServer } from '@/lib/auth';
import { monthDays, weekday } from '@/domain/dates';
import { contexto } from './session';
import { limitesMes, mesValido } from './queries';

// Volta para a página com uma mensagem (?ok= ou ?erro=). Sem JavaScript obrigatório no navegador.
function voltar(caminho: string, tipo: 'ok' | 'erro', msg: string, extra: Record<string, string> = {}): never {
  const u = new URLSearchParams({ ...extra, [tipo]: msg });
  redirect(`${caminho}?${u.toString()}`);
}

async function executar<T>(caminho: string, fn: () => Promise<T>, extra: Record<string, string> = {}): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if ((e as { digest?: string })?.digest?.startsWith('NEXT_REDIRECT')) throw e;
    const r = traduzErro(e);
    if (r) voltar(caminho, 'erro', r.message, extra);
    console.error('[klasso] erro inesperado', (e as Error)?.message);
    voltar(caminho, 'erro', 'Não foi possível concluir. Tente de novo; se continuar, avise a gestão.', extra);
  }
}

const uuid = z.string().uuid();
const destino = (v: FormDataEntryValue | null, padrao: string) => {
  const s = String(v ?? '');
  return /^\/[a-z0-9/_-]*$/i.test(s) ? s : padrao;
};

// ---------------------------------------------------------------- login
export async function entrarDev(form: FormData) {
  if (!devAuthEnabled()) voltar('/login', 'erro', 'Login de desenvolvimento desligado.');
  const userId = uuid.safeParse(form.get('user_id'));
  if (!userId.success) voltar('/login', 'erro', 'Escolha um usuário.');
  // só usuários fictícios do seed (domínio .test) podem entrar por aqui
  const [m] = await asUser(userId.data, (tx) => tx<{ email: string }[]>`select email from klasso.members where user_id = auth.uid() and ativo limit 1`);
  if (!m || !m.email.endsWith('.test')) voltar('/login', 'erro', 'Usuário de demonstração inválido.');
  await devSignIn(userId.data, m.email);
  redirect('/inicio');
}

const loginSchema = z.object({ email: z.string().email().max(200), senha: z.string().min(6).max(200) });
export async function entrar(form: FormData) {
  const p = loginSchema.safeParse({ email: form.get('email'), senha: form.get('senha') });
  if (!p.success) voltar('/login', 'erro', 'Informe e-mail e senha.');
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithPassword({ email: p.data.email, password: p.data.senha });
  if (error) voltar('/login', 'erro', 'E-mail ou senha incorretos.');
  redirect('/inicio');
}

export async function sair() {
  await signOut();
  redirect('/login');
}

// ---------------------------------------------------------------- matrículas
const matriculaSchema = z.object({
  chave_idempotencia: z.string().min(8).max(80),
  offer_id: uuid,
  expediente: z.enum(['presencial', 'remoto']),
  status: z.enum(['rascunho', 'contrato_pendente', 'pagamento_pendente']),
  responsavel_id: uuid.optional(),
  parcelas: z.coerce.number().int().min(0).max(120).optional(),
  observacao: z.string().max(1000).optional(),
  contato: z.object({
    nome: z.string().trim().min(3, 'Nome do aluno muito curto').max(150),
    telefone: z.string().transform((t) => t.replace(/\D/g, '')).pipe(z.string().regex(/^\d{10,13}$/, 'Telefone com DDD inválido')),
    email: z.union([z.literal(''), z.string().email('E-mail inválido').max(150)]).optional(),
  }),
});

export async function criarMatricula(form: FormData) {
  const ctx = await contexto();
  const vazio = (k: string) => (String(form.get(k) ?? '').trim() === '' ? undefined : String(form.get(k)));
  const p = matriculaSchema.safeParse({
    chave_idempotencia: form.get('chave'),
    offer_id: form.get('offer_id'),
    expediente: form.get('expediente'),
    status: form.get('status'),
    responsavel_id: vazio('responsavel_id'),
    parcelas: vazio('parcelas'),
    observacao: vazio('observacao'),
    contato: { nome: form.get('aluno'), telefone: String(form.get('telefone') ?? ''), email: String(form.get('email') ?? '') },
  });
  if (!p.success) voltar('/matriculas', 'erro', p.error.issues[0]?.message ?? 'Confira os campos.', { novo: '1' });
  await executar('/matriculas', () =>
    asUser(ctx.userId, (tx) => tx`select klasso.criar_matricula(${tx.json({ ...p.data, branch_id: ctx.membro.branch_id } as never)}) as id`),
    { novo: '1' },
  );
  revalidatePath('/', 'layout');
  voltar('/matriculas', 'ok', 'Matrícula registrada.');
}

export async function avancarMatricula(form: FormData) {
  const ctx = await contexto();
  const id = uuid.parse(form.get('id'));
  const para = z.enum(['contrato_pendente', 'pagamento_pendente', 'validacao']).parse(form.get('para'));
  const volta = destino(form.get('voltar'), '/matriculas');
  await executar(volta, () => asUser(ctx.userId, (tx) => tx`select klasso.avancar_matricula(${id}, ${para}::klasso.status_matricula)`));
  revalidatePath('/', 'layout');
  voltar(volta, 'ok', 'Etapa atualizada.');
}

export async function confirmarMatricula(form: FormData) {
  const ctx = await contexto();
  const id = uuid.parse(form.get('id'));
  const volta = destino(form.get('voltar'), '/matriculas');
  const [r] = await executar(volta, () => asUser(ctx.userId, (tx) => tx<{ r: string }[]>`select klasso.confirmar_matricula(${id}) as r`));
  revalidatePath('/', 'layout');
  voltar(volta, 'ok', r?.r === 'ja_confirmada' ? 'Esta matrícula já estava confirmada (nada foi duplicado).' : 'Matrícula confirmada.');
}

export async function cancelarMatricula(form: FormData) {
  const ctx = await contexto();
  const id = uuid.parse(form.get('id'));
  const motivo = String(form.get('motivo') ?? '').trim();
  const volta = destino(form.get('voltar'), '/matriculas');
  const [r] = await executar(volta, () => asUser(ctx.userId, (tx) => tx<{ r: string }[]>`select klasso.cancelar_matricula(${id}, ${motivo}) as r`));
  revalidatePath('/', 'layout');
  voltar(volta, 'ok', r?.r === 'estornada' ? 'Matrícula estornada. A comissão recebeu um ajuste negativo.' : 'Matrícula cancelada.');
}

// ---------------------------------------------------------------- metas e calendário
export async function definirMeta(form: FormData) {
  const ctx = await contexto();
  const mes = mesValido(String(form.get('mes')));
  const membro = String(form.get('member_id') ?? '');
  const meta = z.coerce.number().int().min(0).max(100000).safeParse(form.get('meta'));
  if (!meta.success) voltar('/metas', 'erro', 'A meta precisa ser um número inteiro maior ou igual a zero.', { mes });
  const justificativa = String(form.get('justificativa') ?? '').trim() || null;
  const memberId = membro === '' ? null : uuid.parse(membro);
  const produto = z.enum(['tecnico', 'rapido', '']).catch('').parse(String(form.get('produto') ?? '')) || null;
  await executar('/metas', () =>
    asUser(ctx.userId, (tx) => tx`select klasso.definir_meta(${ctx.membro.branch_id}, ${memberId}, ${mes + '-01'}::date, ${meta.data}, ${justificativa}, ${produto}::klasso.produto)`),
    { mes },
  );
  revalidatePath('/', 'layout');
  voltar('/metas', 'ok', 'Meta salva (nova versão registrada no histórico).', { mes });
}

/** Cria os dias de segunda a sexta do mês que ainda não existem (não sobrescreve folgas já lançadas). */
export async function gerarCalendario(form: FormData) {
  const ctx = await contexto();
  const mes = mesValido(String(form.get('mes')));
  const memberId = uuid.parse(form.get('member_id'));
  const expediente = z.enum(['presencial', 'remoto']).parse(form.get('expediente') ?? 'presencial');
  const { de, ate } = limitesMes(mes);
  await executar('/metas', async () => {
    const existentes = await asUser(ctx.userId, (tx) => tx<{ dia: string }[]>`
      select dia::text from klasso.calendar_days where member_id = ${memberId} and dia between ${de} and ${ate}`);
    const ja = new Set(existentes.map((d) => d.dia));
    const novos = monthDays(mes).filter((d) => ![0, 6].includes(weekday(d)) && !ja.has(d)).map((dia) => ({ dia, tipo: 'trabalho', expediente }));
    if (novos.length) await asUser(ctx.userId, (tx) => tx`select klasso.definir_calendario(${memberId}, ${tx.json(novos as never)})`);
  }, { mes });
  revalidatePath('/', 'layout');
  voltar('/metas', 'ok', 'Calendário de segunda a sexta criado para o mês.', { mes });
}

const diaSchema = z.object({
  member_id: uuid,
  dia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  tipo: z.enum(['trabalho', 'folga', 'feriado', 'ausencia']),
  expediente: z.enum(['presencial', 'remoto', '']).optional(),
});
export async function ajustarDia(form: FormData) {
  const ctx = await contexto();
  const p = diaSchema.parse({ member_id: form.get('member_id'), dia: form.get('dia'), tipo: form.get('tipo'), expediente: form.get('expediente') ?? '' });
  const mes = p.dia.slice(0, 7);
  await executar('/metas', () =>
    asUser(ctx.userId, (tx) => tx`select klasso.definir_calendario(${p.member_id}, ${tx.json([{ dia: p.dia, tipo: p.tipo, expediente: p.tipo === 'trabalho' ? p.expediente || 'presencial' : '' }] as never)})`),
    { mes, membro: p.member_id },
  );
  revalidatePath('/', 'layout');
  voltar('/metas', 'ok', 'Dia atualizado. O ritmo foi recalculado.', { mes, membro: p.member_id });
}
