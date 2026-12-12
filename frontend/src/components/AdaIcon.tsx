import { useState } from 'react';

export const ADA_ICON_PRIMARY_URL =
  'https://s3.coinmarketcap.com/static-gravity/image/4aec70f6f1254e4f89650cc68ae49f3c.png';

export const ADA_ICON_FALLBACK_URL =
  'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQC_UgNMegUrjGo8MMqhraKv5_ud-dHZC6eo3WIpts0rQ&s=10';

interface AdaIconProps {
  className?: string;
  alt?: string;
}

export function AdaIcon({ className = 'h-4 w-4', alt = 'Cardano ADA' }: AdaIconProps) {
  const [src, setSrc] = useState(ADA_ICON_PRIMARY_URL);

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (src !== ADA_ICON_FALLBACK_URL) {
          setSrc(ADA_ICON_FALLBACK_URL);
        }
      }}
      className={`inline-block shrink-0 rounded-full object-contain align-middle ${className}`}
    />
  );
}
