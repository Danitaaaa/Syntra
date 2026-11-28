export interface FlashcardPendiente {
    idFlashcard: number;
    deckId: number;
    nombreDeck: string;
    pregunta: string;
    respuesta: string;
    proximaRevision: Date;
    ultimaRevision: Date | null;
    ultimoResultado: 'dificil' | 'intermedio' | 'facil' | null;
}

export interface RepeticionMaterial {
    nodoId: number;
    nombre: string;
    intervaloDias: number;
    proximaRevision: Date;
    pausada: boolean;
}

// Un mazo en la pantalla de repasos: cuándo toca y si está pausado.
export interface RepasoMazo {
    deckId: number;
    nombre: string;
    cantidad: number;
    proximaRevision: Date | null;
    pausado: boolean; // repasado: se marcó así o pasó la fecha límite
    hasta: string | null; // fecha límite (AAAA-MM-DD)
}
