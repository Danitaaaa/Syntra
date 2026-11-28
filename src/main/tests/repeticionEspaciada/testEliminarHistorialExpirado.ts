import { pool } from '../../persistencia/baseDeDatos';
import { Persistencia } from '../../persistencia/persistencia';
import { EliminarHistorialExpirado } from '../../logicaPersistente/gestionDeRepeticionEspaciada/eliminarHistorialExpirado';

// Tests de borrar el historial de repasos de flashcards de más de 60 días (CU 38). Usan la base de datos:
// crean un usuario de prueba y lo borran al terminar.
// Se corren con: npx tsx src/main/tests/repeticionEspaciada/testEliminarHistorialExpirado.ts

const comprobar = (ok: boolean, mensaje: string): void => {
    if (!ok) throw new Error(mensaje);
};

async function main(): Promise<void> {
    let bien = 0;
    let mal = 0;
    const caso = async (id: number, nombre: string, esperada: string, prueba: () => Promise<string>) => {
        console.log(`\nID: ${id}\nNombre: ${nombre}\nSalida esperada: ${esperada}`);
        try {
            const obtenida = await prueba();
            comprobar(obtenida === esperada, `Se obtuvo "${obtenida}"`);
            bien++;
            console.log(`Salida obtenida: ${obtenida}\nBIEN: ${nombre}`);
        } catch (error) {
            mal++;
            console.error(`Salida obtenida: ${String(error)}\nMAL: ${nombre}`);
        }
    };

    const p = new Persistencia(pool);
    const eliminar = new EliminarHistorialExpirado(p);
    const ahora = new Date();
    const haceDias = (dias: number) => new Date(ahora.getTime() - dias * 86_400_000);

    const [{ id_usuario: usuarioId }] = await p.ejecutar<{ id_usuario: number }>(
        `INSERT INTO usuarios (nombre, apellido, apodo, email, password_hash, email_verificado)
         VALUES ('Prueba', 'Historial', 'Prueba', 'historial' || floor(random() * 1e9) || '@syntra.test', 'x', TRUE) RETURNING id_usuario`);
    const [{ id_deck }] = await p.ejecutar<{ id_deck: number }>(
        `INSERT INTO decks (id_usuario, nombre) VALUES ($1, 'Probabilidad') RETURNING id_deck`, [usuarioId]);
    const [{ id_flashcard }] = await p.ejecutar<{ id_flashcard: number }>(
        `INSERT INTO flashcards (id_deck, pregunta, respuesta, proxima_revision) VALUES ($1, '¿P(A|B)?', 'P(A∩B)/P(B)', '2030-01-01')
         RETURNING id_flashcard`, [id_deck]);
    const repaso = (fecha: Date) => p.ejecutar(
        `INSERT INTO flashcard_revisiones (id_flashcard, dificultad, revisado_en, proxima_revision) VALUES ($1, 'facil', $2, CURRENT_DATE)`,
        [id_flashcard, fecha]);
    const quedan = async () => (await p.ejecutar<{ n: number }>(
        `SELECT count(*)::int AS n FROM flashcard_revisiones WHERE id_flashcard = $1`, [id_flashcard]))[0].n;

    try {
        await caso(1, 'Borra los repasos de hace más de 60 días', 'quedan 1', async () => {
            await repaso(haceDias(90));
            await repaso(haceDias(61));
            await repaso(haceDias(10));
            await eliminar.ejecutar(ahora);
            return `quedan ${await quedan()}`;
        });

        await caso(2, 'Un repaso de hace 59 días se conserva', 'quedan 2', async () => {
            await repaso(haceDias(59));
            await eliminar.ejecutar(ahora);
            return `quedan ${await quedan()}`;
        });

        await caso(3, 'Si no hay nada viejo, no borra nada', '0 borrados', async () =>
            `${await eliminar.ejecutar(ahora)} borrados`);

        await caso(4, 'La flashcard no se toca: su próxima fecha de repaso sigue igual', '2030-01-01', async () => {
            const [f] = await p.ejecutar(`SELECT to_char(proxima_revision, 'YYYY-MM-DD') AS d FROM flashcards WHERE id_flashcard = $1`, [id_flashcard]);
            return f.d;
        });
    } finally {
        await p.ejecutar(`DELETE FROM usuarios WHERE id_usuario = $1`, [usuarioId]);
        await pool.end();
    }

    console.log(`\nResultado: ${bien} BIEN, ${mal} MAL.`);
    if (mal > 0) process.exitCode = 1;
}

main();
