-- Lo que se generó con IA para una sesión (mapas mentales y cuestionarios), por ejemplo desde el plan de estudio.
-- En la pantalla de la sesión se ven y se abren; se editan desde Métodos de estudio.
CREATE TABLE IF NOT EXISTS sesion_estudio_material_ia (
  id_sesion_estudio INT NOT NULL REFERENCES sesion_estudio(id_sesion_estudio) ON DELETE CASCADE,
  id_material_ia INT NOT NULL REFERENCES materiales_ia(id_material_ia) ON DELETE CASCADE,
  PRIMARY KEY (id_sesion_estudio, id_material_ia)
);
