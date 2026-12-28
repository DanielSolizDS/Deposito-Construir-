/** Instalação do caixa no computador (aplicativo do navegador ligado ao mesmo servidor). */
export interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

let deferred: InstallPrompt | null = null;
const listeners = new Set<(p: InstallPrompt | null) => void>();
const publish = (p: InstallPrompt | null) => {
  deferred = p;
  listeners.forEach((fn) => fn(p));
};

export function setupPdvInstall(): void {
  if (window.location.pathname.replace(/\/$/, '') !== '/pdv') return;
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = '/pdv.webmanifest';
  document.head.appendChild(link);
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    publish(event as InstallPrompt);
  });
  window.addEventListener('appinstalled', () => publish(null));
  navigator.serviceWorker?.register('/pdv-sw.js', { scope: '/pdv' }).catch(() => {});
}

export function onInstallPrompt(fn: (p: InstallPrompt | null) => void): () => void {
  listeners.add(fn);
  fn(deferred);
  return () => {
    listeners.delete(fn);
  };
}
