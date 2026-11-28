-- Fecha límite del repaso de un mazo (por ejemplo, el día del parcial): después de esa fecha el mazo queda
-- "repasado" y sus tarjetas no vuelven a aparecer. Con "Volver a repasar" se reactiva (un recuperatorio).
ALTER TABLE decks ADD COLUMN IF NOT EXISTS repasar_hasta DATE;
