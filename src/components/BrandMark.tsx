import React, { useState } from 'react';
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

  if (firstImg && !firstImg.startsWith('svg-cat:') && !imgError) {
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

  const cat = firstImg.startsWith('svg-cat:') ? firstImg.replace('svg-cat:', '') : categorySlug || 'geral';

  const paletteByCat: Record<string, { bg: string; accent: string; label: string }> = {
    'cimento-argamassas': { bg: '#EBEDEF', accent: '#6B7378', label: '50 KG / SACO' },
    'pisos-revestimentos': { bg: '#F2EFEA', accent: '#8C7A6B', label: 'PORCELANATO' },
    'tintas-acabamentos': { bg: '#FFF1E6', accent: '#FF6A00', label: 'TINTA PREMIUM' },
    'ferramentas-eletricas': { bg: '#E8F0F8', accent: '#1E88E5', label: 'PROFISSIONAL' },
    'ferramentas-manuais': { bg: '#EEF1F4', accent: '#2F3438', label: 'AÇO FORJADO' },
    hidraulica: { bg: '#E6F4FA', accent: '#0284C7', label: 'HIDRÁULICA' },
    eletrica: { bg: '#FFF9E0', accent: '#D97706', label: 'ELÉTRICA' },
    'ferragens-fixacao': { bg: '#ECEFF1', accent: '#455A64', label: 'FIXAÇÃO' },
    'telhas-coberturas': { bg: '#EFEBE9', accent: '#795548', label: 'COBERTURA' },
    'loucas-metais': { bg: '#F1F5F9', accent: '#0F766E', label: 'LOUÇAS & METAIS' },
    'madeiras-esquadrias': { bg: '#F5EFE6', accent: '#8D6E63', label: 'ESQUADRIAS' },
    'seguranca-epi': { bg: '#FFF8E1', accent: '#E0A800', label: 'CERTIFICADO CA' },
  };

  const style = paletteByCat[cat] || { bg: '#F4F5F6', accent: '#FF6A00', label: 'CONSTRUIR' };

  return (
    <div
      className={`${className} flex flex-col items-center justify-center p-4 select-none relative overflow-hidden`}
      style={{ backgroundColor: style.bg }}
      aria-label={alt}
    >
      <svg viewBox="0 0 120 100" className="w-28 h-24 drop-shadow-sm" fill="none">
        {cat === 'cimento-argamassas' && (
          <g>
            <rect x="26" y="14" width="68" height="74" rx="6" fill="#D5D8DC" stroke="#2F3438" strokeWidth="2.5" />
            <rect x="26" y="34" width="68" height="26" fill="#FF6A00" />
            <path d="M36 22h48M36 74h48" stroke="#6B7378" strokeWidth="2.5" strokeLinecap="round" />
            <text x="60" y="51" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700" fontFamily="sans-serif">
              OBRA
            </text>
          </g>
        )}
        {cat === 'pisos-revestimentos' && (
          <g>
            <rect x="20" y="18" width="54" height="54" rx="3" fill="#FFFFFF" stroke="#2F3438" strokeWidth="2.5" />
            <rect x="44" y="30" width="54" height="54" rx="3" fill="#E2DDD5" stroke="#2F3438" strokeWidth="2.5" />
            <path d="M52 40l38 34M64 36l26 24" stroke="#B8B0A4" strokeWidth="2" />
          </g>
        )}
        {cat === 'tintas-acabamentos' && (
          <g>
            <rect x="30" y="24" width="60" height="62" rx="4" fill="#FFFFFF" stroke="#2F3438" strokeWidth="2.5" />
            <rect x="26" y="18" width="68" height="10" rx="3" fill="#2F3438" />
            <rect x="30" y="40" width="60" height="24" fill="#FF6A00" />
            <path d="M38 28v16c0 3 4 3 4 0V28" fill="#FF6A00" />
          </g>
        )}
        {cat === 'ferramentas-eletricas' && (
          <g>
            <path d="M22 36h48l10 10v10H22V36z" fill="#1E88E5" stroke="#2F3438" strokeWidth="2.5" />
            <rect x="80" y="40" width="18" height="10" rx="2" fill="#2F3438" />
            <path d="M36 56l-6 26h18l6-26" fill="#2F3438" />
            <rect x="24" y="78" width="28" height="10" rx="2" fill="#FFC107" stroke="#2F3438" strokeWidth="2" />
          </g>
        )}
        {cat === 'hidraulica' && (
          <g>
            <rect x="18" y="34" width="84" height="22" rx="3" fill="#9A6B4C" stroke="#2F3438" strokeWidth="2.5" />
            <rect x="84" y="30" width="18" height="30" rx="2" fill="#7D5236" stroke="#2F3438" strokeWidth="2.5" />
            <path d="M26 42h52" stroke="#FFFFFF" strokeWidth="2" opacity="0.4" />
          </g>
        )}
        {cat === 'eletrica' && (
          <g>
            <circle cx="60" cy="50" r="30" stroke="#2F3438" strokeWidth="10" />
            <circle cx="60" cy="50" r="24" stroke="#FF6A00" strokeWidth="4" />
            <path d="M62 34L48 52h11l-3 14 14-18H59l3-14z" fill="#FFC107" stroke="#2F3438" strokeWidth="1.5" />
          </g>
        )}
        {cat === 'seguranca-epi' && (
          <g>
            <path d="M24 58c0-22 16-36 36-36s36 14 36 36H24z" fill="#FFC107" stroke="#2F3438" strokeWidth="2.5" />
            <rect x="52" y="22" width="16" height="34" fill="#FFD54F" stroke="#2F3438" strokeWidth="2" />
            <path d="M16 58h88v7H16z" fill="#E0A800" stroke="#2F3438" strokeWidth="2.5" rx="3" />
          </g>
        )}
        {!['cimento-argamassas', 'pisos-revestimentos', 'tintas-acabamentos', 'ferramentas-eletricas', 'hidraulica', 'eletrica', 'seguranca-epi'].includes(
          cat
        ) && (
          <g>
            <rect x="26" y="22" width="68" height="58" rx="6" fill="#FFFFFF" stroke="#2F3438" strokeWidth="2.5" />
            <path d="M26 42h68" stroke="#E1E4E6" strokeWidth="2" />
            <path d="M60 32l18 16h-6v18H48V48h-6L60 32z" fill="#FF6A00" />
          </g>
        )}
      </svg>
      <span
        className="mt-1 text-[10px] font-semibold tracking-wider uppercase"
        style={{ color: style.accent }}
      >
        {style.label}
      </span>
    </div>
  );
}
