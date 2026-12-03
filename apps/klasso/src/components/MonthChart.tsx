'use client';
// Gráfico do mês: realizado acumulado × plano acumulado, com a meta e o "hoje".
// SVG próprio (sem biblioteca). Dois traços: realizado (sólido) e plano (tracejado, referência neutra).
// Cores validadas (dataviz/validate_palette): claro #2E44D8 / #6B778B; escuro #8190FF / #727D93 (azul TEC Mais; meta em marinho/laranja).
import { useMemo, useRef, useState } from 'react';
import type { CurvePoint } from '@/domain/goals';

type Props = { titulo: string; pontos: CurvePoint[]; meta: number; hoje: string; tema?: 'claro' | 'escuro'; altura?: number };

const W = 760;
const PAD = { t: 18, r: 118, b: 30, l: 40 };
const fmtDia = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export function MonthChart({ titulo, pontos, meta, hoje, tema = 'claro', altura = 260 }: Props) {
  const H = altura;
  const [foco, setFoco] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const n = pontos.length;
  const ultimoReal = [...pontos].reverse().find((p) => p.actual !== null);
  const iHoje = pontos.findIndex((p) => p.date === hoje);

  const { x, y, ticksY, max } = useMemo(() => {
    const topo = Math.max(meta, ultimoReal?.actual ?? 0, pontos.at(-1)?.plan ?? 0, 1);
    const passo = topo <= 10 ? 2 : topo <= 25 ? 5 : topo <= 60 ? 10 : topo <= 150 ? 25 : 50;
    const max = Math.ceil((topo * 1.06) / passo) * passo;
    const ticksY: number[] = [];
    for (let v = 0; v <= max; v += passo) ticksY.push(v);
    const x = (i: number) => PAD.l + (n <= 1 ? 0 : (i / (n - 1)) * (W - PAD.l - PAD.r));
    const y = (v: number) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);
    return { x, y, ticksY, max };
  }, [meta, ultimoReal?.actual, pontos, n, H]);

  const linha = (vals: (number | null)[]) =>
    vals.map((v, i) => (v === null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean).join(' ');
  const plano = linha(pontos.map((p) => p.plan));
  const real = linha(pontos.map((p) => p.actual));
  const iReal = ultimoReal ? pontos.indexOf(ultimoReal) : -1;
  const ticksX = pontos.map((p, i) => ({ p, i })).filter(({ p, i }) => i === 0 || i === n - 1 || Number(p.date.slice(8)) % 5 === 0);

  const mover = (clientX: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r || n === 0) return;
    const sx = ((clientX - r.left) / r.width) * W;
    const i = Math.round(((sx - PAD.l) / (W - PAD.l - PAD.r)) * (n - 1));
    setFoco(Math.max(0, Math.min(n - 1, i)));
  };
  // rótulos diretos sem sobreposição: os da margem direita são afastados no mínimo 15px
  const rotulos = useMemo(() => {
    type R = { k: string; t: string; y: number; x: number; anchor: 'start' | 'middle' };
    const planoFim = pontos.at(-1)?.plan ?? 0;
    const margem: R[] = [];
    const xm = W - PAD.r + 8;
    if (meta > 0 && meta <= max && Math.abs(y(meta) - y(planoFim)) < 15) margem.push({ k: 'meta', t: `Meta e plano ${meta}`, y: y(meta) + 4, x: xm, anchor: 'start' });
    else {
      if (meta > 0 && meta <= max) margem.push({ k: 'meta', t: `Meta ${meta}`, y: y(meta) + 4, x: xm, anchor: 'start' });
      margem.push({ k: 'plano', t: `Plano ${planoFim}`, y: y(planoFim) + 4, x: xm, anchor: 'start' });
    }
    const out: R[] = [];
    if (iReal >= 0) {
      const v = ultimoReal!.actual!;
      if (x(iReal) > W - PAD.r - 60) margem.push({ k: 'real', t: `Realizado ${v}`, y: y(v) + 4, x: xm, anchor: 'start' });
      else out.push({ k: 'real', t: String(v), y: y(v) - 10, x: x(iReal), anchor: 'middle' });
    }
    margem.sort((a, b) => a.y - b.y);
    for (let i = 1; i < margem.length; i++) if (margem[i]!.y - margem[i - 1]!.y < 15) margem[i]!.y = margem[i - 1]!.y + 15;
    return [...margem, ...out];
  }, [pontos, meta, max, iReal, ultimoReal, x, y]);

  const f = foco !== null ? pontos[foco] : null;
  const legenda = `${titulo}: ${ultimoReal?.actual ?? 0} confirmadas de ${meta}; plano até hoje ${iHoje >= 0 ? pontos[iHoje]!.plan : '—'}.`;

  return (
    <figure className={`chart chart--${tema}`}>
      <div className="chart__head">
        <figcaption className="chart__title">{titulo}</figcaption>
        <ul className="chart__legend" aria-hidden="true">
          <li><i className="sw sw--real" />Realizado</li>
          <li><i className="sw sw--plano" />Plano</li>
          <li><i className="sw sw--meta" />Meta</li>
        </ul>
      </div>
      <div className="chart__plot">
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={legenda} tabIndex={0}
          onPointerMove={(e) => mover(e.clientX)} onPointerLeave={() => setFoco(null)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') setFoco((v) => Math.min(n - 1, (v ?? iHoje) + 1));
            if (e.key === 'ArrowLeft') setFoco((v) => Math.max(0, (v ?? iHoje) - 1));
            if (e.key === 'Escape') setFoco(null);
          }}
          onBlur={() => setFoco(null)}>
          {ticksY.map((v) => (
            <g key={v}>
              <line className="grid" x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} />
              <text className="axis" x={PAD.l - 8} y={y(v) + 4} textAnchor="end">{v}</text>
            </g>
          ))}
          {ticksX.map(({ p, i }) => (
            <text key={p.date} className="axis" x={x(i)} y={H - 8} textAnchor="middle">{p.date.slice(8)}</text>
          ))}
          {meta > 0 && meta <= max && <line className="meta" x1={PAD.l} x2={W - PAD.r} y1={y(meta)} y2={y(meta)} />}
          {iHoje >= 0 && <line className="hoje" x1={x(iHoje)} x2={x(iHoje)} y1={PAD.t} y2={H - PAD.b} />}
          <polyline className="plano" points={plano} />
          <polyline className="real" points={real} />
          {iReal >= 0 && <circle className="dot" cx={x(iReal)} cy={y(ultimoReal!.actual!)} r={5} />}
          {rotulos.map((r) => (
            <text key={r.k} className={`lbl lbl--${r.k}`} x={r.x} y={r.y} textAnchor={r.anchor}>{r.t}</text>
          ))}
          {f && foco !== null && (
            <g pointerEvents="none">
              <line className="cross" x1={x(foco)} x2={x(foco)} y1={PAD.t} y2={H - PAD.b} />
              <circle className="dot dot--plano" cx={x(foco)} cy={y(f.plan)} r={4} />
              {f.actual !== null && <circle className="dot" cx={x(foco)} cy={y(f.actual)} r={4} />}
            </g>
          )}
        </svg>
        {f && foco !== null && (
          <div className="chart__tip" role="status" style={{ left: `${(x(foco) / W) * 100}%` }}>
            <strong>{fmtDia(f.date)}</strong>
            <span>Realizado: <b>{f.actual ?? '—'}</b></span>
            <span>Plano: <b>{f.plan}</b></span>
            {f.actual !== null && <span>{f.actual - f.plan >= 0 ? `+${f.actual - f.plan} à frente` : `${f.actual - f.plan} atrás`}</span>}
          </div>
        )}
      </div>
      <details className="chart__table">
        <summary>Ver em tabela</summary>
        <table>
          <thead><tr><th>Dia</th><th className="r">Plano acumulado</th><th className="r">Realizado acumulado</th></tr></thead>
          <tbody>{pontos.map((p) => <tr key={p.date}><td>{fmtDia(p.date)}</td><td className="r num">{p.plan}</td><td className="r num">{p.actual ?? '—'}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
