-- Proyecto compartido que desapareció del servidor (lo eliminó el propietario o te quitaron):
-- deja de sincronizarse y la interfaz pregunta si guardar una copia local o borrarlo.
ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS no_disponible BOOLEAN NOT NULL DEFAULT FALSE;
