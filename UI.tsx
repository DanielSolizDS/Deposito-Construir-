import React from 'react';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import { MascotWorker } from './BrandMark.tsx';

export function SkeletonGrid({ count = 6, cols = 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' }: { count?: number; cols?: string }) {
  return (
    <div className={`grid ${cols} gap-5`} aria-busy="true" aria-label="Carregando conteúdo">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-4 animate-pulse">
          <div className="h-44 bg-[var(--cor-fundo)] rounded-[6px] mb-4" />
          <div className="h-3 w-20 bg-[var(--cor-fundo)] rounded mb-2" />
          <div className="h-4 w-3/4 bg-[var(--cor-fundo)] rounded mb-4" />
          <div className="h-6 w-1/2 bg-[var(--cor-fundo)] rounded" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonTable({ rows = 6 }: { rows?: number }) {
  return (
    <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-hidden animate-pulse" aria-busy="true">
      <div className="h-10 bg-[var(--cor-fundo)] border-b border-[var(--cor-borda)]" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 px-4 flex items-center gap-4 border-b border-[var(--cor-borda)] last:border-0">
          <div className="h-3 w-1/4 bg-[var(--cor-fundo)] rounded" />
          <div className="h-3 w-1/3 bg-[var(--cor-fundo)] rounded" />
          <div className="h-3 w-1/6 bg-[var(--cor-fundo)] rounded ml-auto" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-[var(--cor-branco)] text-[var(--cor-texto)] border border-[var(--cor-borda)] rounded-[8px] py-12 px-6 text-center flex flex-col items-center justify-center">
      <MascotWorker size={92} className="mb-3" />
      <h3 className="text-lg font-semibold text-[var(--cor-texto)] mb-1">{title}</h3>
      <p className="text-sm text-[var(--cor-texto-suave)] max-w-md mb-5">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="h-11 px-5 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-[var(--cor-branco)] text-sm font-semibold transicao-padrao cursor-pointer whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="bg-[var(--cor-branco)] text-[var(--cor-texto)] border border-[var(--cor-erro)]/30 rounded-[8px] py-10 px-6 text-center flex flex-col items-center justify-center">
      <div className="w-12 h-12 rounded-[8px] bg-[var(--cor-erro)]/10 text-[var(--cor-erro)] flex items-center justify-center mb-3">
        <AlertTriangle className="w-6 h-6" />
      </div>
      <h3 className="text-base font-semibold text-[var(--cor-texto)] mb-1">Não foi possível carregar os dados</h3>
      <p className="text-sm text-[var(--cor-texto-suave)] max-w-md mb-4">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="h-11 px-5 rounded-[8px] bg-[var(--cor-grafite)] hover:bg-[var(--cor-grafite-escuro)] text-[var(--cor-branco)] text-sm font-semibold inline-flex items-center gap-2 transicao-padrao cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          Tentar novamente
        </button>
      )}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="print-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-[1px]" role="dialog" aria-modal="true">
      <div className={`print-modal-card w-full ${maxWidth} bg-[var(--cor-branco)] text-[var(--cor-texto)] rounded-[8px] shadow-xl border border-[var(--cor-borda)] max-h-[90vh] flex flex-col overflow-hidden`}>
        <div className="print-modal-header no-print flex items-center justify-between gap-2 px-4 sm:px-5 py-3 sm:py-4 border-b border-[var(--cor-borda)] bg-[var(--cor-fundo)]">
          <h3 className="text-sm sm:text-base font-semibold text-[var(--cor-texto)] min-w-0 truncate">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="w-9 h-9 shrink-0 rounded-[8px] flex items-center justify-center text-[var(--cor-texto-suave)] hover:bg-[var(--cor-borda)]/60 hover:text-[var(--cor-texto)] transicao-padrao cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="print-modal-body p-4 sm:p-5 overflow-y-auto text-[var(--cor-texto)]">{children}</div>
      </div>
    </div>
  );
}
