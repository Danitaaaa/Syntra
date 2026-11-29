-- Copia local de un proyecto que se eliminó del servidor: sigue en Proyectos, pero solo en esta compu
-- (no se sincroniza ni se vuelve a publicar).
ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS copia_local BOOLEAN NOT NULL DEFAULT FALSE;
