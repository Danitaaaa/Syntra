<p align="center">
  <img src="docs/banner.png" alt="Syntra" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Electron-45-495B7D?logo=electron&logoColor=white" alt="Electron">
  <img src="https://img.shields.io/badge/React-18-23354D?logo=react&logoColor=white" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-5-495B7D?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/PostgreSQL-18-23354D?logo=postgresql&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/UTN-FRVM-02122F" alt="UTN FRVM">
</p>

<p align="center"><i>Tu material de estudio, organizado en un solo lugar.</i></p>

---

## <img src="docs/iconos-syntra/descripcion.svg" height="30" align="middle"> Descripción

**Syntra** es una aplicación de escritorio para organizar el estudio universitario: material, materias, sesiones de estudio, métodos para repasar, calendario y trabajo en grupo. El inicio de sesión es por **reconocimiento facial**, tiene **inteligencia artificial** que conoce tu agenda y tu material, y se puede usar **completamente por voz**.

## <img src="docs/iconos-syntra/funcionalidades.svg" height="30" align="middle"> Funcionalidades

- **Material de estudio:** carpetas, búsqueda, visor y editor de PDF, Word, Excel e imágenes, notas rápidas y Google Drive.
- **Materias y cuadernos:** plan de estudios con correlativas (se carga desde PDF, Word o foto), notas y promedio por materia.
- **Sesiones de estudio:** objetivos, documento con imágenes, Pomodoro y música de Spotify.
- **Métodos de estudio:** flashcards con repetición espaciada, cuestionarios, mapas mentales, resúmenes y guías de preguntas.
- **Inteligencia artificial:** chat que conoce tu agenda y genera material a partir de tus archivos. Funciona con Azure OpenAI y, sin internet, con Ollama.
- **Accesibilidad:** modo voz (**Ctrl + Alt + S**), compatible con NVDA, dictado con Whisper y navegación con teclado.
- **Organización:** calendario, horarios, metas, estadísticas y sincronización con Google Calendar.
- **Proyectos en grupo:** roles, tablero de tareas, cronograma y material compartido, sincronizados con Supabase.

## <img src="docs/iconos-syntra/capturas.svg" height="30" align="middle"> Capturas

<table>
  <tr>
    <td align="center"><img src="docs/capturas/login.png" alt="Login facial"><br><b>Login facial</b></td>
    <td align="center"><img src="docs/capturas/dashboard.png" alt="Dashboard"><br><b>Dashboard</b></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/capturas/material.png" alt="Material de estudio"><br><b>Material de estudio</b></td>
    <td align="center"><img src="docs/capturas/metodos.png" alt="Métodos de estudio"><br><b>Métodos de estudio</b></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/capturas/sesiones.png" alt="Sesiones de estudio"><br><b>Sesiones de estudio</b></td>
    <td align="center"><img src="docs/capturas/chat-ia.png" alt="Chat con IA"><br><b>Chat con IA</b></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/capturas/estadisticas.png" alt="Estadísticas"><br><b>Estadísticas</b></td>
    <td align="center"><img src="docs/capturas/proyectos.png" alt="Proyectos"><br><b>Proyectos</b></td>
  </tr>
</table>

## <img src="docs/iconos-syntra/arquitectura.svg" height="30" align="middle"> Arquitectura

Electron en tres procesos (interfaz, preload y proceso principal), con la lógica separada en capas. Cada capa solo usa la de abajo:

```
Interfaz (React) → Preload → IPC → Fachadas → Lógica persistente / no persistente → Persistencia → PostgreSQL
```

Las dependencias se inyectan por constructor y se arman en `src/main/index.ts`.

## <img src="docs/iconos-syntra/tecnologias.svg" height="30" align="middle"> Tecnologías

**Electron** · **React** · **TypeScript** · **PostgreSQL** · **Zod** · **Azure OpenAI** · **Ollama** · **Whisper** · **face-api** · **Supabase** · **Vitest**

## <img src="docs/iconos-syntra/como-correrlo.svg" height="30" align="middle"> Cómo correrlo

**Requisitos:** Node.js 24.17+ y Docker Desktop.

```bash
git clone https://github.com/ludmilaaperetti/Syntra.git
cd Syntra
npm install
cp .env.example .env   # completar las variables
npm run dev
```

- **Sin Docker:** `SYNTRA_BASE_EMBEBIDA=true` en el `.env` y `npm run dev:sin-docker`.
- **Datos de prueba:** `npm run db:demo` (usuaria `sofi@syntra.demo` / `demo1234`).
- **Instalador:** `npm run package` → queda en `dist/`. La app instalada trae su propia base, no necesita Docker.

<details>
<summary><b>Variables de entorno</b></summary>

| Variable | Para qué sirve |
|---|---|
| `POSTGRES_*` | Base de datos local |
| `SYNTRA_BASE_EMBEBIDA` | Base propia, sin Docker |
| `SMTP_*` | Correos de verificación y recordatorios |
| `AZURE_*` | IA con Azure OpenAI |
| `OLLAMA_MODELO`, `OLLAMA_HOST` | IA sin internet |
| `MAIN_VITE_SUPABASE_*` | Sincronización de proyectos |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Drive y Calendar |
| `SPOTIFY_*` | Música en las sesiones |

</details>

## <img src="docs/iconos-syntra/tests.svg" height="30" align="middle"> Tests

```bash
npm test
```

## <img src="docs/iconos-syntra/equipo.svg" height="30" align="middle"> Equipo

Proyecto de la materia **Seminario** · Ingeniería en Sistemas de Información · **UTN FRVM** · 2026

| Integrante | GitHub |
|---|---|
| Dana Diez Gomez | [@Danitaaaa](https://github.com/Danitaaaa) |
| Alba Heredia | [@AlbaHeredia](https://github.com/AlbaHeredia) |
| Carolina Magagnini | [@cm766](https://github.com/cm766) |
| Ludmila Peretti | [@ludmilaaperetti](https://github.com/ludmilaaperetti) |
