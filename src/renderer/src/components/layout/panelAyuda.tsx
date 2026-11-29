import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ExternalLink, Mail, X, Copy, Check, FileText,
} from "lucide-react";
import "../../styles/ayuda.css";
import { hablar } from "../../voz/narrador";

interface PanelAyudaProps {
  onCerrar: () => void;
}

type Enlace = "github-dana" | "github-alba" | "github-caro" | "github-ludmila";

const CORREO = "babineo.utn15@gmail.com";

interface Integrante {
  nombre: string;
  iniciales: string;
  rol: string;
  frase?: string;
  github?: Enlace;
}

const INTEGRANTES: Integrante[] = [
  { nombre: "Dana Diez Gomez", iniciales: "DDG", rol: "Desarrolladora full stack · Diseño e integración", frase: "Hecho con mate y muchas noches", github: "github-dana" },
  { nombre: "Carolina Magagnini", iniciales: "CM", rol: "Desarrolladora full stack · Material de estudio", frase: "Primero café, después código", github: "github-caro" },
  { nombre: "Alba Heredia", iniciales: "AH", rol: "Desarrolladora full stack · Usuarios y acceso facial", frase: "<div>a y bok", github: "github-alba" },
  { nombre: "Ludmila Peretti", iniciales: "LP", rol: "Desarrolladora full stack · Horarios y eventos", github: "github-ludmila" },
];

const abrir = (enlace: Enlace) => window.api.abrirEnlace({ enlace }).catch(console.error);

// Cartel del ícono de ayuda: qué es Syntra y quiénes la hicimos.
export function PanelAyuda({ onCerrar }: PanelAyudaProps) {
  const navigate = useNavigate();
  const [copiado, setCopiado] = useState(false);

  const copiarCorreo = () =>
    navigator.clipboard.writeText(CORREO).then(() => {
      setCopiado(true);
      hablar("Correo copiado");
      setTimeout(() => setCopiado(false), 2000);
    });

  useEffect(() => {
    const alPresionar = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", alPresionar);
    return () => window.removeEventListener("keydown", alPresionar);
  }, [onCerrar]);

  return (
    <div className="ayuda-overlay" onClick={onCerrar}>
      <div className="ayuda" role="dialog" aria-modal="true" aria-labelledby="ayuda-titulo" onClick={(e) => e.stopPropagation()}>
        <header className="ayuda__cabecera">
          <div className="ayuda__logo" aria-hidden="true">S</div>
          <div className="ayuda__marca">
            <h2 id="ayuda-titulo" className="ayuda__nombre">Syntra</h2>
            <p className="ayuda__lema">Tu espacio de estudio, en un solo lugar</p>
          </div>
          <button type="button" className="ayuda__cerrar" onClick={onCerrar} aria-label="Cerrar">
            <X size={20} />
          </button>
        </header>

        <div className="ayuda__cuerpo">
          <section>
            <h3 className="ayuda__titulo">¿Qué es Syntra?</h3>
            <p className="ayuda__texto">
              Syntra es una aplicación de escritorio pensada para estudiantes. Reúne tu material de estudio,
              tus horarios de cursado, tus eventos y tus sesiones de estudio, para que dejes de saltar entre
              carpetas, agendas y aplicaciones.
            </p>
            <p className="ayuda__texto">
              El nombre une <em>sinapsis</em> y <em>transformación</em>: la conexión que se forma cada vez que
              aprendés algo nuevo, y el cambio que eso produce en vos.
            </p>
          </section>

          <section>
            <h3 className="ayuda__titulo">Sobre nosotras</h3>
            <p className="ayuda__texto">
              Somos cuatro estudiantes de Ingeniería en Sistemas de Información de la UTN Facultad Regional
              Villa María. Syntra nació como nuestro proyecto para la materia Seminario, a partir de algo que
              nos pasaba a todas: tener el estudio desparramado en mil lugares.
            </p>
            <div className="ayuda__equipo">
              {INTEGRANTES.map((i) => (
                <div key={i.nombre} className="ayuda__integrante">
                  <div className="ayuda__avatar" aria-hidden="true">{i.iniciales}</div>
                  <div className="ayuda__datos">
                    <p className="ayuda__integrante-nombre">{i.nombre}</p>
                    <p className="ayuda__rol">{i.rol}</p>
                    {i.frase && <p className="ayuda__frase">"{i.frase}"</p>}
                    {i.github && (
                      <button type="button" className="ayuda__enlace" onClick={() => abrir(i.github!)}>
                        <ExternalLink size={12} aria-hidden="true" /> GitHub
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <footer className="ayuda__pie">
          {/* Contacto: el correo se copia para pegarlo donde se use. */}
          <div className="ayuda__contacto">
            <span className="ayuda__contacto-icono" aria-hidden="true"><Mail size={16} /></span>
            <div className="ayuda__contacto-texto">
              <p className="ayuda__contacto-titulo">¿Dudas, sugerencias o encontraste un error?</p>
              <p className="ayuda__contacto-correo">Escribinos a <strong>{CORREO}</strong></p>
            </div>
            <div className="ayuda__contacto-acciones">
              <button
                type="button"
                className={`ayuda__contacto-boton${copiado ? " ayuda__contacto-boton--hecho" : ""}`}
                onClick={copiarCorreo}
                aria-label={copiado ? "Correo copiado" : "Copiar el correo"}
              >
                {copiado ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />} {copiado ? "Copiado" : "Copiar"}
              </button>
            </div>
          </div>
          <div className="ayuda__legal">
            <button type="button" className="boton-enlace ayuda__terminos" onClick={() => { onCerrar(); navigate("/terminos"); }}>
              <FileText size={24} aria-hidden="true" /> Términos y usos
            </button>
            <span className="ayuda__version">Versión 1.0 · 2026</span>
          </div>
        </footer>
      </div>
    </div>
  );
}