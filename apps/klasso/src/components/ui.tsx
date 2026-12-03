import { ICONS, type IconName } from './icons.generated';
import { formatBRL } from '@/domain/finance';

export function Icon({ name, label, size = 20 }: { name: IconName; label?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round"
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      // markup estático do kit (gerado de docs/klasso/assets/icons), não vem do usuário
      dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
  );
}

const nf1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 0 });
export const num = (n: number) => nf1.format(n);
export const brl = formatBRL;
const df = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const dataHora = (d: Date | string | null) => (d ? df.format(new Date(d)) : '—');
const dd = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit' });
export const diaCurto = (iso: string) => dd.format(new Date(`${iso}T00:00:00Z`));
const mf = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' });
export const nomeMes = (mes: string) => {
  const t = mf.format(new Date(`${mes}-01T00:00:00Z`));
  return t.charAt(0).toUpperCase() + t.slice(1);
};
export const telefone = (t: string) => (t.length === 11 ? `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}` : t.length === 10 ? `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}` : t);

export const STATUS_ROTULO: Record<string, string> = {
  rascunho: 'Rascunho',
  contrato_pendente: 'Contrato pendente',
  pagamento_pendente: 'Pagamento pendente',
  validacao: 'Em validação',
  confirmada: 'Confirmada',
  cancelada: 'Cancelada',
  estornada: 'Estornada',
};
const STATUS_TOM: Record<string, string> = {
  rascunho: 'neutral', contrato_pendente: 'warn', pagamento_pendente: 'warn', validacao: 'info', confirmada: 'ok', cancelada: 'danger', estornada: 'danger',
};
export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge badge--${STATUS_TOM[status] ?? 'neutral'}`}>{STATUS_ROTULO[status] ?? status}</span>;
}

export function Track({ value, max, label, ok }: { value: number; max: number; label: string; ok?: boolean }) {
  const pct = max <= 0 ? (value > 0 ? 100 : 0) : Math.min(100, (value / max) * 100);
  return (
    <div className={`track${ok ? ' track--ok' : ''}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Flash({ ok, erro }: { ok?: string; erro?: string }) {
  if (!ok && !erro) return null;
  return (
    <div className={`alert alert--${erro ? 'erro' : 'ok'}`} role={erro ? 'alert' : 'status'}>
      <Icon name={erro ? 'alert' : 'check'} />
      <span>{erro ?? ok}</span>
    </div>
  );
}

export function Empty({ img = 'no-results', titulo, children }: { img?: string; titulo: string; children?: React.ReactNode }) {
  return (
    <div className="empty">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/illustrations/${img}.svg`} alt="" width={160} height={120} />
      <strong>{titulo}</strong>
      {children && <div className="small">{children}</div>}
    </div>
  );
}

/** Rótulo do status considerando o contexto: sem dias porque o mês acabou ≠ sem dias no calendário. */
export function statusDe(p: { status: string; totalDays: number; remainingDays: number }) {
  if (p.status === 'sem_dias_restantes') {
    return p.totalDays > 0 ? { rotulo: 'Mês encerrado abaixo da meta', tom: 'neutral' } : { rotulo: 'Sem dias no calendário', tom: 'warn' };
  }
  return STATUS_META[p.status]!;
}

export const STATUS_META: Record<string, { rotulo: string; tom: string }> = {
  sem_meta: { rotulo: 'Sem meta', tom: 'neutral' },
  em_andamento: { rotulo: 'Em andamento', tom: 'info' },
  atingida: { rotulo: 'Meta atingida', tom: 'ok' },
  superada: { rotulo: 'Meta superada', tom: 'ok' },
  sem_dias_restantes: { rotulo: 'Sem dias restantes', tom: 'warn' },
};
