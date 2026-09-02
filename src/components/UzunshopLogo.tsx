import React from 'react';

interface UzunshopLogoProps {
  size?: number;
  className?: string;
  color?: string;
  variant?: 'full' | 'monochrome';
  style?: React.CSSProperties;
}

export const UzunshopLogo: React.FC<UzunshopLogoProps> = ({
  size = 36,
  className = '',
  style,
}) => {
  return (
    <img
      src="/logo4.svg"
      alt="OsonUzun"
      width={size}
      height={size}
      className={className}
      style={{
        display: 'inline-block',
        verticalAlign: 'middle',
        objectFit: 'contain',
        flexShrink: 0,
        width: size,
        height: size,
        ...style,
      }}
    />
  );
};

export default UzunshopLogo;

