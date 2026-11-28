import { useRef, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Accessibility, ArrowLeft, BadgeCheck, Brain, CalendarDays, Check, Cloud, FolderOpen, GraduationCap, HardDrive,
  Eye, HeartPulse, Info, PenLine, Trash2, Unplug, KeyRound, Lock, Mail, Mic, Music, Scale, ScanFace, ShieldCheck, Sparkles, TriangleAlert,
  UserCheck, Users, WifiOff, type LucideIcon,
} from 'lucide-react';
import '../../styles/terminos.css';

// Términos y usos: qué hace Syntra y qué pasa con tus datos (Ley 25.326, deber de informar).
// Se abre desde el registro, la Ayuda y Ajustes, con o sin sesión iniciada.

interface Item { icono: LucideIcon; titulo: string; texto: string }

const FUNCIONES: Item[] = [
  { icono: FolderOpen, titulo: 'Material y cuadernos', texto: 'Carpetas y archivos (PDF, Word, Excel, imágenes y texto) con visor y editor. Un cuaderno por materia, con notas y promedio.' },
  { icono: GraduationCap, titulo: 'Materias y planes', texto: 'Carreras, materias, correlativas y cuatrimestres. El plan de estudios se carga desde un PDF, un Word o una foto.' },
  { icono: Brain, titulo: 'Sesiones y métodos', texto: 'Objetivos, Pomodoro, flashcards con repetición espaciada, cuestionarios, mapas mentales y resúmenes.' },
  { icono: CalendarDays, titulo: 'Calendario y horarios', texto: 'Eventos, parciales, horarios de cursado y metas, con recordatorios. Se puede copiar a Google Calendar.' },
  { icono: Users, titulo: 'Proyectos en grupo', texto: 'Roles, tareas, cronograma y material compartido entre computadoras, sin que se pisen los cambios.' },
  { icono: Accessibility, titulo: 'Accesibilidad', texto: 'Login facial guiado por voz, modo voz que lee la pantalla, uso completo con teclado y dictado.' },
  { icono: HeartPulse, titulo: 'Bienestar', texto: 'Avisos si planificás o estudiás demasiadas horas en un día. Solo avisa: no bloquea nada.' },
];

const USO: string[] = [
  'Syntra es un proyecto académico de la materia Seminario (UTN FRVM). Se ofrece tal cual, sin garantía de funcionamiento continuo.',
  'Tu cuenta es personal. Se ingresa con tu rostro o con tu correo y contraseña.',
  'Sos responsable del material que subís y compartís. No subas contenido que no tengas derecho a usar.',
  'En los proyectos, el propietario decide quién entra y con qué rol: propietario, editor o lector.',
];

const DATOS: Item[] = [
  { icono: HardDrive, titulo: 'En tu compu', texto: 'Tus datos se guardan en una base de datos local, en esta computadora.' },
  { icono: ScanFace, titulo: 'Sin fotos de tu rostro', texto: 'Solo se guarda una plantilla cifrada, que podés actualizar o borrar desde tu perfil.' },
  { icono: KeyRound, titulo: 'Permisos cifrados', texto: 'Los accesos a Google y Spotify se guardan cifrados con el sistema.' },
  { icono: Lock, titulo: 'Copias cifradas', texto: 'Las copias de seguridad se cifran con tu contraseña antes de salir de tu compu.' },
  { icono: Mic, titulo: 'Dictado local', texto: 'El dictado por voz (Whisper) funciona en tu compu, sin internet.' },
];

interface Servicio extends Item { cuando: string }

const SERVICIOS: Servicio[] = [
  { icono: Sparkles, titulo: 'IA en línea (Azure, de Microsoft)', cuando: 'Si usás la IA con internet', texto: 'El texto o las páginas del material que usás con la IA, tus mensajes del chat y los datos de tu agenda que elijas compartir.' },
  { icono: Users, titulo: 'Proyectos (Supabase)', cuando: 'Solo con proyectos compartidos', texto: 'Tu correo, nombre, apodo y color, y lo que cargás en los proyectos.' },
  { icono: Cloud, titulo: 'Google Drive', cuando: 'Si lo conectás', texto: 'Los archivos que sincronizás y tus copias de seguridad, cifradas.' },
  { icono: CalendarDays, titulo: 'Google Calendar', cuando: 'Si lo conectás', texto: 'Tus eventos, clases, sesiones, repasos y metas. Syntra solo lee los otros calendarios que elijas.' },
  { icono: Mail, titulo: 'Correo', cuando: 'Registro y recordatorios', texto: 'Tu dirección de correo, para el código de verificación, recuperar la contraseña y los recordatorios que actives.' },
  { icono: Music, titulo: 'Spotify', cuando: 'Si lo vinculás', texto: 'Nada de Syntra: solo se controla la reproducción de tu cuenta.' },
];

const DERECHOS: Item[] = [
  { icono: Eye, titulo: 'Acceso', texto: 'Podés ver todos tus datos desde tu perfil y desde cada sección de la app, cuando quieras.' },
  { icono: PenLine, titulo: 'Rectificación', texto: 'Podés corregir o actualizar tus datos desde tu perfil y desde cada sección.' },
  { icono: Trash2, titulo: 'Supresión', texto: 'Si eliminás tu cuenta, se borran todos tus datos de esta compu, incluida la plantilla del rostro.' },
  { icono: Unplug, titulo: 'Revocar permisos', texto: 'Podés desconectar Google o Spotify y salir de los proyectos compartidos cuando quieras.' },
];

const SECCIONES = [
  { id: 'que-hace', titulo: 'Qué hace Syntra', icono: BadgeCheck },
  { id: 'uso', titulo: 'Uso de la app', icono: UserCheck },
  { id: 'ia', titulo: 'Inteligencia artificial', icono: Sparkles },
  { id: 'datos', titulo: 'Privacidad y tus datos', icono: ShieldCheck },
  { id: 'servicios', titulo: 'Qué se comparte', icono: Cloud },
  { id: 'derechos', titulo: 'Tus derechos (Ley 25.326)', icono: Scale },
] as const;

type IdSeccion = (typeof SECCIONES)[number]['id'];

export function TerminosPage() {
  const navigate = useNavigate();
  const contenedor = useRef<HTMLDivElement>(null);

  const ir = (id: IdSeccion) =>
    contenedor.current?.querySelector(`#terminos-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="terminos" ref={contenedor}>
      <header className="terminos__hero">
        <div className="terminos__hero-fila">
          <div className="terminos__logo" aria-hidden="true">S</div>
          <div className="terminos__marca">
            <h1 className="terminos__titulo">Términos y usos</h1>
            <p className="terminos__lema">Qué hace Syntra y qué pasa con tus datos</p>
          </div>
          <button type="button" className="terminos__volver" onClick={() => navigate(-1)}>
            <ArrowLeft size={16} aria-hidden="true" /> Volver
          </button>
        </div>
        <ul className="terminos__promesas">
          <li><ShieldCheck size={18} aria-hidden="true" /> Tus datos quedan en tu compu</li>
          <li><ScanFace size={18} aria-hidden="true" /> Sin fotos de tu rostro</li>
          <li><WifiOff size={18} aria-hidden="true" /> También funciona sin internet</li>
        </ul>
      </header>

      <div className="terminos__cuerpo">
        <nav className="terminos__indice" aria-label="Secciones">
          {SECCIONES.map(({ id, titulo, icono: Icono }) => (
            <button key={id} type="button" className="terminos__indice-item" onClick={() => ir(id)}>
              <Icono size={16} aria-hidden="true" /> {titulo}
            </button>
          ))}
        </nav>

        <main className="terminos__contenido">
          <Seccion id="que-hace">
            <p className="terminos__texto">
              Syntra es una aplicación de escritorio para organizar el estudio universitario: tu material, tus materias, tus
              sesiones de estudio, tu calendario y los trabajos en grupo, en un mismo lugar.
            </p>
            <div className="terminos__grilla terminos__grilla--funciones">
              {FUNCIONES.map((f) => <Tarjeta key={f.titulo} {...f} />)}
            </div>
          </Seccion>

          <Seccion id="uso">
            <ul className="terminos__lista">
              {USO.map((t) => <li key={t}><Check size={16} aria-hidden="true" /> {t}</li>)}
            </ul>
          </Seccion>

          <Seccion id="ia">
            <p className="terminos__texto">
              La IA arma planes de estudio, flashcards, cuestionarios, mapas mentales y resúmenes, y responde sobre tu agenda.
            </p>
            <div className="terminos__modos">
              <div className="terminos__modo">
                <p className="terminos__modo-titulo"><Cloud size={18} aria-hidden="true" /> Con internet</p>
                <p>Usa Azure OpenAI. Se envía solo lo que usás con la IA. En el chat elegís qué datos de tu agenda ve, y podés ver el texto exacto que se manda.</p>
              </div>
              <div className="terminos__modo">
                <p className="terminos__modo-titulo"><WifiOff size={18} aria-hidden="true" /> Sin internet</p>
                <p>Usa Gemma en tu propia compu, con Ollama. En ese caso no sale nada de tu equipo.</p>
              </div>
            </div>
            <p className="terminos__aviso">
              <TriangleAlert size={18} aria-hidden="true" />
              La IA puede equivocarse: todo lo que genera se revisa antes de guardarlo. No reemplaza a tus docentes ni al material de la cátedra.
            </p>
          </Seccion>

          <Seccion id="datos">
            <p className="terminos__texto">
              Tus datos se guardan en esta compu. De tu rostro no se guarda ninguna foto: solo una plantilla cifrada, que podés
              actualizar o borrar desde tu perfil. Los permisos de Google y Spotify se guardan cifrados con el sistema. Si eliminás
              tu cuenta, se borran todos tus datos, incluida la plantilla del rostro.
            </p>
            <div className="terminos__grilla terminos__grilla--datos">
              {DATOS.map((d) => <Tarjeta key={d.titulo} {...d} tono="seguro" />)}
            </div>
          </Seccion>

          <Seccion id="servicios">
            <p className="terminos__texto">Solo cuando usás cada función, y solo lo necesario para que funcione:</p>
            <ul className="terminos__servicios">
              {SERVICIOS.map(({ icono: Icono, titulo, cuando, texto }) => (
                <li key={titulo} className="terminos__servicio">
                  <span className="terminos__icono" aria-hidden="true"><Icono size={18} /></span>
                  <div>
                    <p className="terminos__servicio-titulo">
                      {titulo} <span className="terminos__cuando">{cuando}</span>
                    </p>
                    <p className="terminos__servicio-texto">{texto}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Seccion>

          <Seccion id="derechos">
            <p className="terminos__texto">
              El tratamiento de tus datos personales sigue la Ley 25.326 de Protección de Datos Personales. Por eso Syntra te
              informa qué datos guarda, para qué y con quién se comparten (deber de informar), y solo los usa con tu consentimiento,
              que das al registrarte y al conectar cada servicio.
            </p>
            <div className="terminos__grilla">
              {DERECHOS.map((d) => <Tarjeta key={d.titulo} {...d} />)}
            </div>
            <p className="terminos__texto terminos__texto--ley">
              Tus datos se guardan con medidas de seguridad (cifrado de la plantilla del rostro, de los permisos y de las copias), y
              solo se envían a los servicios de arriba cuando los usás: no se venden ni se usan para otra cosa. Si considerás que no se respetan tus derechos, podés hacer un reclamo ante la Agencia de Acceso
              a la Información Pública (AAIP), el órgano de control de la ley.
            </p>
            <p className="terminos__contacto">
              <Info size={18} aria-hidden="true" /> ¿Consultas? Escribinos a <strong>babineo.utn15@gmail.com</strong>
            </p>
          </Seccion>

          <footer className="terminos__pie">Syntra · Versión 1.0 · Última actualización: noviembre de 2026</footer>
        </main>
      </div>
    </div>
  );
}

function Seccion({ id, children }: { id: IdSeccion; children: ReactNode }) {
  const { titulo, icono: Icono } = SECCIONES.find((s) => s.id === id)!;
  return (
    <section id={`terminos-${id}`} className="terminos__seccion" aria-labelledby={`terminos-${id}-titulo`}>
      <h2 id={`terminos-${id}-titulo`} className="terminos__seccion-titulo">
        <span className="terminos__icono" aria-hidden="true"><Icono size={18} /></span>
        {titulo}
      </h2>
      {children}
    </section>
  );
}

function Tarjeta({ icono: Icono, titulo, texto, tono }: Item & { tono?: 'seguro' }) {
  return (
    <div className={`terminos__tarjeta${tono ? ` terminos__tarjeta--${tono}` : ''}`}>
      <span className="terminos__icono" aria-hidden="true"><Icono size={18} /></span>
      <p className="terminos__tarjeta-titulo">{titulo}</p>
      <p className="terminos__tarjeta-texto">{texto}</p>
    </div>
  );
}
