import { ShieldCheck } from 'lucide-react';
import '../../styles/ia.css';

// Antes de usar la IA: qué se envía y a dónde (RNF de ética de la IA).
export function AvisoDatosIA({ que = 'el texto del material' }: { que?: string }) {
  return (
    <p className="aviso-datos-ia">
      <ShieldCheck size={16} aria-hidden="true" />
      <span>
        Con internet, {que} se envía a la IA en línea (Azure, de Microsoft). Sin internet lo lee la IA local y no sale de tu compu,
        pero puede ser menos precisa.
      </span>
    </p>
  );
}
