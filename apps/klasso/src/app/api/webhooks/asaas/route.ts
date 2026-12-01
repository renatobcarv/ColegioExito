// Webhook de pagamentos do Asaas (usar primeiro em SANDBOX).
// - Autenticidade: o Asaas envia o token configurado no webhook no cabeçalho "asaas-access-token".
//   Comparação em tempo constante. PENDENTE: conferir na documentação vigente (docs.asaas.com) antes de produção.
// - Idempotência: o ID do evento é único (webhook_events); o ID do pagamento é único (payments).
// - "externalReference" da cobrança = id da matrícula no Klasso.
// - Nada de dados pessoais em log.
import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { asService } from '@/lib/db';

const EVENTOS_PAGO = new Set(['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED']);

const corpo = z.object({
  id: z.string().min(1).max(120),
  event: z.string().min(1).max(80),
  payment: z
    .object({
      id: z.string().min(1).max(120),
      value: z.number().positive(),
      externalReference: z.string().uuid().nullish(),
      paymentDate: z.string().nullish(),
      confirmedDate: z.string().nullish(),
    })
    .optional(),
});

function tokenOk(recebido: string | null): boolean {
  const esperado = process.env.KLASSO_ASAAS_WEBHOOK_TOKEN;
  if (!esperado || esperado.length < 16 || !recebido) return false;
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  if (!tokenOk(req.headers.get('asaas-access-token'))) return NextResponse.json({ ok: false }, { status: 401 });
  let dados: z.infer<typeof corpo>;
  try {
    dados = corpo.parse(await req.json());
  } catch {
    return NextResponse.json({ ok: false, erro: 'corpo inválido' }, { status: 400 });
  }

  if (!EVENTOS_PAGO.has(dados.event) || !dados.payment?.externalReference) {
    await asService((tx) => tx`
      insert into klasso.webhook_events (provedor, id_evento, tipo, status, detalhe, processado_em)
      values ('asaas', ${dados.id}, ${dados.event}, 'ignorado', 'evento sem efeito no Klasso', now())
      on conflict (provedor, id_evento) do nothing`);
    return NextResponse.json({ ok: true, resultado: 'ignorado' });
  }

  const p = dados.payment;
  const pagoEm = p.confirmedDate ?? p.paymentDate ?? null;
  try {
    const [r] = await asService((tx) => tx<{ r: string }[]>`
      select klasso.registrar_pagamento_integracao('asaas', ${dados.id}, ${dados.event}, ${p.id}, ${p.externalReference!}::uuid,
        ${Math.round(p.value * 100)}, ${pagoEm}::timestamptz) as r`);
    return NextResponse.json({ ok: true, resultado: r?.r });
  } catch (e) {
    console.error('[klasso] webhook asaas falhou', { evento: dados.event, codigo: (e as { code?: string }).code });
    // 500 faz o Asaas tentar de novo; a idempotência impede duplicidade
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
