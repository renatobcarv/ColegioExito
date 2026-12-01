'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from './ui';
import type { IconName } from './icons.generated';

export type Item = { href: string; rotulo: string; icone: IconName };

export function Nav({ itens }: { itens: Item[] }) {
  const path = usePathname();
  return (
    <nav className="side__nav" aria-label="Principal">
      {itens.map((i) => (
        <Link key={i.href} href={i.href} aria-current={path === i.href || path.startsWith(i.href + '/') ? 'page' : undefined}>
          <Icon name={i.icone} />
          {i.rotulo}
        </Link>
      ))}
    </nav>
  );
}
