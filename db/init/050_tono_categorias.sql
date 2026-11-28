-- Color de cada categoría de eventos: uno de los 6 tonos de la paleta (como las materias).
-- NULL = automático (sale del nombre, siempre el mismo).
ALTER TABLE categorias ADD COLUMN IF NOT EXISTS tono SMALLINT CHECK (tono BETWEEN 0 AND 5);
