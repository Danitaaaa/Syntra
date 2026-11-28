import { useEffect, useState } from 'react';

// Ajustes → Inteligencia artificial: prender o apagar la IA local (Ollama + Gemma) y ver cómo está.
export function AjustesIA() {
  const [activa, setActiva] = useState<boolean | null>(null);
  const [estado, setEstado] = useState<{ corriendo: boolean; modeloInstalado: boolean } | null>(null);

  const revisar = () => window.api.estadoOllama().then(setEstado).catch(() => setEstado(null));

  useEffect(() => {
    window.api.iaLocalActiva().then(setActiva).catch(() => setActiva(true));
    void revisar();
  }, []);

  const cambiar = async (usarLocal: boolean) => {
    setActiva(await window.api.cambiarIaLocal(usarLocal));
    // Ollama tarda unos segundos en abrir o cerrar.
    setTimeout(() => void revisar(), 3000);
  };

  const textoEstado = !activa
    ? 'Apagada: sin internet, Syntra te pregunta si querés usarla esa vez.'
    : !estado
      ? 'Revisando…'
      : !estado.corriendo
        ? 'Ollama no está en ejecución (se abre solo al iniciar Syntra).'
        : estado.modeloInstalado ? 'Lista: Ollama en ejecución y modelo instalado.' : 'Ollama en ejecución, pero falta descargar el modelo.';

  return (
    <section className="ajustes__seccion">
      <h3 className="ajustes__titulo">Inteligencia artificial</h3>
      <label className="ajustes__check">
        <input type="checkbox" checked={activa ?? true} disabled={activa === null} onChange={(e) => void cambiar(e.target.checked)} />
        Usar la IA local cuando no hay internet (Gemma, en tu compu)
      </label>
      <p className="ajustes__ayuda">
        Con internet se usa la IA en línea: el texto de tus archivos y tus mensajes se envían a Azure (Microsoft) para responder.
        La IA local no saca nada de tu compu, pero necesita 8 GB de RAM y puede ser más lenta y menos precisa.
        Si tu compu se pone lenta, apagala: cuando haga falta, Syntra te pregunta si la querés usar esa vez.
        Cuando no se usa, a un minuto de terminar suelta la memoria.
      </p>
      <p className="ajustes__calendario-estado">{textoEstado}</p>
    </section>
  );
}
