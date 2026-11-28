-- Los repasos se pueden pausar (por ejemplo, al aprobar) y retomar con otra fecha (un recuperatorio).
-- Pausados no aparecen en pendientes, ni en los correos, ni en el calendario.
ALTER TABLE repeticiones_material ADD COLUMN IF NOT EXISTS pausada BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE decks ADD COLUMN IF NOT EXISTS repaso_pausado BOOLEAN NOT NULL DEFAULT FALSE;
