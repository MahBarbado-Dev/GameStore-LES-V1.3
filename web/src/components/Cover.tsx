import type { CSSProperties } from 'react';

type CoverProps = {
  title: string;
  platform: string;
  color: string;
  size?: 'card' | 'thumb';
};

export function Cover({ title, platform, color, size = 'card' }: CoverProps) {
  const style = {
    '--cover-color': color,
  } as CSSProperties;

  return (
    <div className={`cover cover--${size}`} style={style}>
      <div className="cover__glow" />
      <span className="cover__platform">{platform}</span>
      <span className="cover__title">{title}</span>
      <span className="cover__mark">GameStore</span>
    </div>
  );
}
