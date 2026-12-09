import React, { useEffect, useState } from 'react';
import {
  Layers,
  Grid,
  Paintbrush,
  Drill,
  Hammer,
  Droplets,
  Zap,
  Wrench,
  Home,
  Bath,
  DoorOpen,
  HardHat,
  Package,
} from 'lucide-react';

export const BRAND_MASCOT_IMAGE = '/src/assets/images/mascot_worker_hd_1795455251767.jpg';
export const BRAND_BANNER_IMAGE = '/src/assets/images/hero_brand_showcase_1795455254099.jpg';

export function ConstruirMarkIcon({ size = 48, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {/* Casa laranja oficial: chaminé à esquerda, abas simétricas e plugue vazado conectado à base */}
      <path
        d="M32 8L60 31H52V57H35.5V48.5C40.4 47.4 43 43.4 43 38.5V34H39.5V23.5A2 2 0 0 0 35.5 23.5V34H28.5V23.5A2 2 0 0 0 24.5 23.5V34H21V38.5C21 43.4 23.6 47.4 28.5 48.5V57H12V31H4L12 24.4V12H19V18.7L32 8Z"
        fill="var(--cor-primaria)"
      />
    </svg>
  );
}

export function ConstruirLogo({
  compact = false,
  darkText = false,
  centered = false,
}: {
  compact?: boolean;
  darkText?: boolean;
  centered?: boolean;
}) {
  return (
    <div
      className={`inline-flex items-center ${compact ? 'gap-2' : 'gap-3'} ${
        centered ? 'justify-center' : ''
      } select-none whitespace-nowrap shrink-0`}
    >
      <ConstruirMarkIcon size={compact ? 36 : 48} />
      <div className="flex flex-col leading-none text-left">
        <span
          className={`font-extrabold tracking-tight leading-none ${
            compact ? 'text-lg' : 'text-xl sm:text-2xl'
          } ${darkText ? 'text-[var(--cor-grafite)]' : 'text-[var(--cor-branco)]'}`}
        >
          CONSTRUIR
        </span>
        {!compact && (
          <span
            className={`text-[11px] font-medium tracking-wide mt-1 ${
              darkText ? 'text-[var(--cor-texto-suave)]' : 'text-[#D0D5D9]'
            }`}
          >
            Da fundação ao acabamento
          </span>
        )}
      </div>
    </div>
  );
}

export function MascotWorker({
  size = 84,
  className = '',
  framed = true,
}: {
  size?: number;
  className?: string;
  framed?: boolean;
}) {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      style={{ width: size, height: size }}
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden bg-[#23272A] ${
        framed
          ? 'rounded-[14px] border border-white/15 ring-1 ring-black/15 shadow-lg'
          : 'rounded-[10px]'
      } ${className}`}
    >
      {!imgError ? (
        <img
          src={BRAND_MASCOT_IMAGE}
          alt="Mascote Depósito Construir"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover object-center select-none"
        />
      ) : (
        <svg
          width="88%"
          height="88%"
          viewBox="0 0 120 120"
          fill="none"
          aria-label="Mascote Depósito Construir"
        >
          <circle cx="24" cy="70" r="10" fill="#F2B89B" stroke="#23272A" strokeWidth="2.5" />
          <circle cx="96" cy="70" r="10" fill="#F2B89B" stroke="#23272A" strokeWidth="2.5" />
          <path
            d="M28 56c0-18 14-30 32-30s32 12 32 30v18c0 18-14 32-32 32S28 92 28 74V56z"
            fill="#FAD0B8"
            stroke="#23272A"
            strokeWidth="2.5"
          />
          <path
            d="M28 72c2 20 15 34 32 34s30-14 32-34c-4 6-11 10-18 10h-28c-7 0-14-4-18-10z"
            fill="#4A3222"
            stroke="#23272A"
            strokeWidth="2.5"
          />
          <path d="M46 80c4 9 24 9 28 0H46z" fill="#B91C1C" stroke="#23272A" strokeWidth="2" />
          <path d="M49 80h22v3.5c0 1.5-2 2.5-11 2.5s-11-1-11-2.5V80z" fill="#FFFFFF" />
          <circle cx="45" cy="60" r="5" fill="#1E2224" />
          <circle cx="46.5" cy="58.5" r="1.8" fill="#FFFFFF" />
          <circle cx="75" cy="60" r="5" fill="#1E2224" />
          <circle cx="76.5" cy="58.5" r="1.8" fill="#FFFFFF" />
          <path
            d="M22 46c0-20 17-34 38-34s38 14 38 34H22z"
            fill="var(--cor-amarelo)"
            stroke="#23272A"
            strokeWidth="2.5"
          />
          <path d="M52 13h16v30H52V13z" fill="#FFD54F" stroke="#23272A" strokeWidth="2" />
          <path
            d="M16 45c14 5 74 5 88 0 2 3-1 6-6 7-24 4-52 4-76 0-5-1-8-4-6-7z"
            fill="#E0A800"
            stroke="#23272A"
            strokeWidth="2.5"
          />
        </svg>
      )}
    </div>
  );
}

export function CategoryIcon({ iconName, className = 'w-6 h-6' }: { iconName: string; className?: string }) {
  const map: Record<string, React.ReactNode> = {
    Layers: <Layers className={className} />,
    Grid: <Grid className={className} />,
    Paintbrush: <Paintbrush className={className} />,
    Drill: <Drill className={className} />,
    Hammer: <Hammer className={className} />,
    Droplets: <Droplets className={className} />,
    Zap: <Zap className={className} />,
    Wrench: <Wrench className={className} />,
    Home: <Home className={className} />,
    Bath: <Bath className={className} />,
    DoorOpen: <DoorOpen className={className} />,
    HardHat: <HardHat className={className} />,
  };
  return <>{map[iconName] || <Package className={className} />}</>;
}

export function ProductArtwork({
  categorySlug,
  images,
  alt,
  className = 'w-full h-full',
  fit = 'cover',
}: {
  categorySlug?: string;
  images?: string[];
  alt: string;
  className?: string;
  fit?: 'cover' | 'contain';
}) {
  const [imgError, setImgError] = useState(false);
  const firstImg = images?.[0] || '';
  const genericImage = firstImg.includes('/prod_') && /_\d{13}\.jpg$/.test(firstImg);
  useEffect(() => setImgError(false), [firstImg]);

  if (firstImg && !genericImage && !firstImg.startsWith('svg-cat:') && !imgError) {
    return (
      <div className={`${className} bg-[#EEF0F2] flex items-center justify-center overflow-hidden`}>
        <img
          src={firstImg}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgError(true)}
          className={`w-full h-full ${fit === 'contain' ? 'object-contain' : 'object-cover'} object-center`}
        />
      </div>
    );
  }

  return (
    <div className={`${className} bg-[#EEF0F2] flex flex-col items-center justify-center gap-3 p-5 text-center`} role="img" aria-label={`Foto indisponível: ${alt}`}>
      <Package size={38} className="text-[#687179]" aria-hidden="true" />
      <span className="text-xs text-[#565e63]">Foto do produto indisponível</span>
    </div>
  );
}
