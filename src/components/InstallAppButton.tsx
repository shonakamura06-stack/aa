import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Botón "Instalar app" que solo se muestra cuando el navegador dispara
 * `beforeinstallprompt` (Chrome/Edge/Android con la PWA instalable).
 * En Safari, Firefox o si ya está instalada no se renderiza nada: nunca
 * aparece un botón que no hace nada.
 */
export function InstallAppButton() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setPromptEvent(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!promptEvent) return null;

  return (
    <button
      type="button"
      className="footer-link-btn"
      onClick={async () => {
        const current = promptEvent;
        setPromptEvent(null);
        try {
          await current.prompt();
          await current.userChoice;
        } catch {
          /* el usuario canceló o el navegador ya no permite el prompt */
        }
      }}
    >
      Instalar app
    </button>
  );
}
