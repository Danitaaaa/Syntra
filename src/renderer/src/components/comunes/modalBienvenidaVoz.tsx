import { useEffect } from 'react';
import { useVoice } from '../../hooks/useVoice';
import { hablar } from '../../utils/hablar';

// Al abrir Syntra por primera vez, la voz de Syntra pregunta si se usa con voz (no hay nada escrito).
export function ModalBienvenidaVoz() {
  const { modoVoz, responderModoVoz } = useVoice();

  useEffect(() => {
    if (modoVoz !== null) return;
    // Se avisa antes de NVDA: si no se lo duerme, lee todo encima de Syntra.
    hablar(
      'Si tenés NVDA prendido, activá el modo silencioso con Insert más Shift más S. ' +
        '¿Querés usar Syntra con la voz? Apretá Espacio o decí sí. Escape para no.',
    );

    const alPresionar = (event: KeyboardEvent) => {
      if (event.code !== 'Space' && event.key !== 'Escape') return;
      event.preventDefault();
      responderModoVoz(event.code === 'Space');
    };

    // Si usa el mouse no necesita la voz: cuenta como "no". Antes, sin responder, se volvía a preguntar
    // (y hablaba) cada vez que se abría Syntra.
    const alClic = () => responderModoVoz(false);

    window.addEventListener('keydown', alPresionar);
    window.addEventListener('mousedown', alClic);
    return () => {
      window.removeEventListener('keydown', alPresionar);
      window.removeEventListener('mousedown', alClic);
    };
  }, [modoVoz, responderModoVoz]);

  return null;
}
