'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

/** Atualiza os dados da tela a cada `segundos` (sem recarregar a página) e mostra o relógio. */
export function AutoRefresh({ segundos = 60 }: { segundos?: number }) {
  const router = useRouter();
  const [agora, setAgora] = useState<Date | null>(null);
  const [ultima, setUltima] = useState<Date | null>(null);
  useEffect(() => {
    setAgora(new Date());
    setUltima(new Date());
    const relogio = setInterval(() => setAgora(new Date()), 1000);
    const dados = setInterval(() => {
      router.refresh();
      setUltima(new Date());
    }, segundos * 1000);
    return () => {
      clearInterval(relogio);
      clearInterval(dados);
    };
  }, [router, segundos]);
  const fmt = (d: Date, s = false) => d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', ...(s ? { second: '2-digit' } : {}) });
  return (
    <div className="tv__clock" aria-live="off">
      <strong className="num">{agora ? fmt(agora) : '--:--'}</strong>
      <span>{ultima ? `atualizado às ${fmt(ultima, true)} · a cada ${segundos}s` : ''}</span>
    </div>
  );
}
