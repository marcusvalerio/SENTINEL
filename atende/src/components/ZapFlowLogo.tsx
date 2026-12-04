import React from 'react';

/**
 * Símbolo do Estúdio Piatã (substitui o mascote animado do ZapFlow).
 * O nome do componente foi mantido para não mexer em quem o importa.
 */
export function ZapFlowLogo({
  size = 42,
  onClick,
  title = 'Piatã Atende',
  className = '',
}: {
  size?: number;
  onClick?: () => void;
  title?: string;
  className?: string;
  hero?: boolean;
}) {
  const img = (
    <img
      src="/brand/piata-simbolo.svg"
      alt={title}
      width={size}
      height={size}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.25), display: 'block', flexShrink: 0 }}
      draggable={false}
    />
  );
  if (!onClick) return <span className={`piata-logo ${className}`} title={title}>{img}</span>;
  return (
    <button type="button" className={`piata-logo ${className}`} title={title} aria-label={title} onClick={onClick} style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }}>
      {img}
    </button>
  );
}

export default ZapFlowLogo;
