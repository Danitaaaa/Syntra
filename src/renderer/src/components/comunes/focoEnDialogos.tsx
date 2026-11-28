import { useEffect } from 'react';

const ENFOCABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// El modal abierto de más arriba (los que llevan aria-modal="true").
const modalAbierto = () => {
  const abiertos = document.querySelectorAll<HTMLElement>('[aria-modal="true"]');
  return abiertos.length ? abiertos[abiertos.length - 1] : null;
};

const enfocables = (modal: HTMLElement) =>
  [...modal.querySelectorAll<HTMLElement>(ENFOCABLES)].filter((e) => e.offsetParent !== null);

// Foco en los modales (WCAG 2.4.3), para todos a la vez: al abrirse el foco entra al modal, con Tab no
// se escapa a la pantalla de atrás y al cerrarse vuelve a lo que estaba enfocado antes.
export function FocoEnDialogos() {
  useEffect(() => {
    let anterior: HTMLElement | null = null;

    const alEnfocar = (e: FocusEvent) => {
      if (!modalAbierto()) anterior = e.target as HTMLElement;
    };

    const observador = new MutationObserver(() => {
      const modal = modalAbierto();
      if (modal) {
        if (modal.contains(document.activeElement)) return;
        const primero = enfocables(modal)[0];
        if (primero) primero.focus();
        else {
          modal.tabIndex = -1;
          modal.focus();
        }
      } else if (anterior?.isConnected && (!document.activeElement || document.activeElement === document.body)) {
        anterior.focus();
        anterior = null;
      }
    });

    const alTab = (e: KeyboardEvent) => {
      const modal = modalAbierto();
      if (e.key !== 'Tab' || !modal) return;
      const lista = enfocables(modal);
      if (lista.length === 0) {
        e.preventDefault();
        return;
      }
      const primero = lista[0];
      const ultimo = lista[lista.length - 1];
      const adentro = modal.contains(document.activeElement);
      if (e.shiftKey && (!adentro || document.activeElement === primero)) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (!adentro || document.activeElement === ultimo)) {
        e.preventDefault();
        primero.focus();
      }
    };

    document.addEventListener('focusin', alEnfocar);
    document.addEventListener('keydown', alTab);
    observador.observe(document.body, { childList: true, subtree: true });
    return () => {
      document.removeEventListener('focusin', alEnfocar);
      document.removeEventListener('keydown', alTab);
      observador.disconnect();
    };
  }, []);

  return null;
}
