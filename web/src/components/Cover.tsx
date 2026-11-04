import { useEffect, useState, type CSSProperties } from 'react';

type CoverProps = {
  title: string;
  platform: string;
  color: string;
  image?: string | null;
  size?: 'card' | 'thumb';
};

export function Cover({ title, platform, color, image, size = 'card' }: CoverProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [image]);

  const style = {
    '--cover-color': color,
  } as CSSProperties;

  if (image && !failed) {
    return (
      <div className={`cover cover--${size} cover--image`} style={style}>
        <img
          className="cover__image"
          src={image}
          alt={`Capa de ${title}`}
          loading="lazy"
          onError={() => setFailed(true)}
        />
        <span className="cover__platform">{platform}</span>
      </div>
    );
  }

  return (
    <div className={`cover cover--${size}`} style={style}>
      <div className="cover__glow" />
      <span className="cover__platform">{platform}</span>
      <span className="cover__title">{title}</span>
      <span className="cover__mark">GameStore</span>
    </div>
  );
}
