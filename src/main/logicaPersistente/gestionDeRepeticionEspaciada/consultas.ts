// Un mazo se sigue repasando si no se marcó como repasado y no pasó su fecha límite (alias "d" de decks).
export const MAZO_EN_REPASO = `(NOT d.repaso_pausado AND (d.repasar_hasta IS NULL OR d.repasar_hasta >= CURRENT_DATE))`;
