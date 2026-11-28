import { pool } from '../../persistencia/baseDeDatos';
import { Persistencia } from '../../persistencia/persistencia';
import { GuardarRepeticionMaterial } from '../../logicaPersistente/gestionDeRepeticionEspaciada/guardarRepeticionMaterial';
import { PausarRepaso } from '../../logicaPersistente/gestionDeRepeticionEspaciada/pausarRepaso';
import { MarcarMaterialRepasado } from '../../logicaPersistente/gestionDeRepeticionEspaciada/marcarMaterialRepasado';
import { ListarFlashcardsPendientes } from '../../logicaPersistente/gestionDeRepeticionEspaciada/listarFlashcardsPendientes';
import { ListarRepasoMazos } from '../../logicaPersistente/gestionDeRepeticionEspaciada/listarRepasoMazos';
import { pausarRepasoSchema } from '../../logicaPersistente/gestionDeRepeticionEspaciada/dto';
import { FijarLimiteMazo } from '../../logicaPersistente/gestionDeRepeticionEspaciada/fijarLimiteMazo';

// Tests de elegir la fecha del repaso, pausarlo y volver a repasar (material y mazos). Usan la base de datos:
// crean un usuario de prueba y lo borran al terminar.
// Se corren con: npx tsx src/main/tests/repeticionEspaciada/testPausarRepasos.ts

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
    const guardar = new GuardarRepeticionMaterial(p);
    const pausar = new PausarRepaso(p);
    const repasado = new MarcarMaterialRepasado(p);
    const pendientes = new ListarFlashcardsPendientes(p);
    const mazos = new ListarRepasoMazos(p);
    const dia = async (sql: string, valores: unknown[]) =>
        (await p.ejecutar<{ d: string }>(`SELECT to_char((${sql}), 'YYYY-MM-DD') AS d`, valores))[0].d;
    const enDias = (n: number) => dia('CURRENT_DATE + $1::int', [n]);

    const [{ id_usuario: usuarioId }] = await p.ejecutar<{ id_usuario: number }>(
        `INSERT INTO usuarios (nombre, apellido, apodo, email, password_hash, email_verificado)
         VALUES ('Prueba', 'Pausa', 'Prueba', 'pausa' || floor(random() * 1e9) || '@syntra.test', 'x', TRUE) RETURNING id_usuario`);
    const [{ id_nodo: nodoId }] = await p.ejecutar<{ id_nodo: number }>(
        `INSERT INTO nodos (nombre, fecha_carga, ultima_fecha_acceso, ultima_fecha_modificacion, "tamaño")
         VALUES ('Unidad 2', now(), now(), now(), 0) RETURNING id_nodo`);
    const [{ id_deck: deckId }] = await p.ejecutar<{ id_deck: number }>(
        `INSERT INTO decks (id_usuario, nombre) VALUES ($1, 'Probabilidad') RETURNING id_deck`, [usuarioId]);
    await p.ejecutar(
        `INSERT INTO flashcards (id_deck, pregunta, respuesta, proxima_revision)
         VALUES ($1, '¿P(A|B)?', 'P(A∩B)/P(B)', CURRENT_DATE), ($1, '¿Var(X)?', 'E[X²]-E[X]²', CURRENT_DATE)`, [deckId]);
    const proximaMaterial = async () =>
        (await p.ejecutar<{ d: string; pausada: boolean }>(
            `SELECT to_char(proxima_revision, 'YYYY-MM-DD') AS d, pausada FROM repeticiones_material WHERE id_usuario = $1 AND id_nodo = $2`,
            [usuarioId, nodoId]))[0];

    try {
        const fechaElegida = await enDias(5);
        await caso(1, 'Al habilitar el repaso de un material se puede elegir el día del primer repaso', fechaElegida, async () =>
            String((await guardar.ejecutar({ usuarioId, nodoId, intervaloDias: 7, proximaRevision: fechaElegida })) && (await proximaMaterial()).d));

        await caso(2, 'Sin elegir día, el primer repaso es dentro del intervalo', await enDias(3), async () => {
            await guardar.ejecutar({ usuarioId, nodoId, intervaloDias: 3 });
            return (await proximaMaterial()).d;
        });

        await caso(3, '"Ya lo repasé" pasa el próximo repaso al intervalo elegido', await enDias(3), async () => {
            await p.ejecutar(`UPDATE repeticiones_material SET proxima_revision = CURRENT_DATE WHERE id_usuario = $1 AND id_nodo = $2`, [usuarioId, nodoId]);
            await repasado.ejecutar({ usuarioId, nodoId });
            return (await proximaMaterial()).d;
        });

        await caso(4, 'Pausar el repaso de un material lo marca como pausado sin cambiar la fecha', `pausado ${await enDias(3)}`, async () => {
            await pausar.ejecutar({ usuarioId, tipo: 'material', id: nodoId, pausado: true });
            const r = await proximaMaterial();
            return `${r.pausada ? 'pausado' : 'activo'} ${r.d}`;
        });

        await caso(5, 'Un material pausado no se puede marcar como repasado', 'Error: Ese material no tiene repasos activos.', async () => {
            try {
                await repasado.ejecutar({ usuarioId, nodoId });
                return 'se marcó';
            } catch (error) {
                return String(error);
            }
        });

        const recuperatorio = await enDias(10);
        await caso(6, 'Volver a repasar un material (recuperatorio) lo activa desde el día elegido', `activo ${recuperatorio}`, async () => {
            await pausar.ejecutar({ usuarioId, tipo: 'material', id: nodoId, pausado: false, proximaRevision: recuperatorio });
            const r = await proximaMaterial();
            return `${r.pausada ? 'pausado' : 'activo'} ${r.d}`;
        });

        await caso(7, 'Las tarjetas de un mazo pausado no aparecen en pendientes', 'antes 2, pausado 0', async () => {
            const antes = (await pendientes.ejecutar(usuarioId)).length;
            await pausar.ejecutar({ usuarioId, tipo: 'mazo', id: deckId, pausado: true });
            return `antes ${antes}, pausado ${(await pendientes.ejecutar(usuarioId)).length}`;
        });

        await caso(8, 'Volver a repasar un mazo desde un día pone esa fecha a todas sus tarjetas', `activo ${recuperatorio} 2`, async () => {
            await pausar.ejecutar({ usuarioId, tipo: 'mazo', id: deckId, pausado: false, proximaRevision: recuperatorio });
            const [m] = await mazos.ejecutar(usuarioId);
            const [{ n }] = await p.ejecutar<{ n: number }>(
                `SELECT count(*)::int AS n FROM flashcards WHERE id_deck = $1 AND proxima_revision = $2::date`, [deckId, recuperatorio]);
            return `${m.pausado ? 'pausado' : 'activo'} ${await dia('$1::date', [m.proximaRevision])} ${n}`;
        });

        await caso(9, 'Volver a repasar un mazo sin fecha lo deja para hoy', 'pendientes 2', async () => {
            await pausar.ejecutar({ usuarioId, tipo: 'mazo', id: deckId, pausado: false });
            return `pendientes ${(await pendientes.ejecutar(usuarioId)).length}`;
        });

        await caso(10, 'No se puede pausar un mazo de otro usuario', 'Error: El mazo no existe.', async () => {
            try {
                await pausar.ejecutar({ usuarioId: usuarioId + 100000, tipo: 'mazo', id: deckId, pausado: true });
                return 'se pausó';
            } catch (error) {
                return String(error);
            }
        });

        await caso(11, 'Una fecha mal escrita no se acepta', 'rechazada', async () =>
            pausarRepasoSchema.safeParse({ usuarioId, tipo: 'mazo', id: deckId, pausado: false, proximaRevision: '10/12/2026' }).success
                ? 'aceptada' : 'rechazada');

        const limite = new FijarLimiteMazo(p);
        await caso(12, 'Pasada la fecha límite, el mazo queda repasado y sus tarjetas no vuelven aunque el ciclo diga otra cosa', 'repasado, pendientes 0', async () => {
            await p.ejecutar(`UPDATE decks SET repasar_hasta = CURRENT_DATE - 1 WHERE id_deck = $1`, [deckId]);
            const [m] = await mazos.ejecutar(usuarioId);
            return `${m.pausado ? 'repasado' : 'activo'}, pendientes ${(await pendientes.ejecutar(usuarioId)).length}`;
        });

        await caso(13, 'Hasta la fecha límite (incluida) se sigue repasando', 'activo, pendientes 2', async () => {
            await limite.ejecutar({ usuarioId, deckId, hasta: await enDias(0) });
            const [m] = await mazos.ejecutar(usuarioId);
            return `${m.pausado ? 'repasado' : 'activo'}, pendientes ${(await pendientes.ejecutar(usuarioId)).length}`;
        });

        const recuperatorio2 = await enDias(20);
        await caso(14, 'Volver a repasar un mazo repasado (recuperatorio) con nueva fecha límite', `activo hasta ${recuperatorio2}, pendientes 2`, async () => {
            await pausar.ejecutar({ usuarioId, tipo: 'mazo', id: deckId, pausado: true });
            await pausar.ejecutar({ usuarioId, tipo: 'mazo', id: deckId, pausado: false, hasta: recuperatorio2 });
            const [m] = await mazos.ejecutar(usuarioId);
            return `${m.pausado ? 'repasado' : 'activo'} hasta ${m.hasta}, pendientes ${(await pendientes.ejecutar(usuarioId)).length}`;
        });
    } finally {
        await p.ejecutar(`DELETE FROM repeticiones_material WHERE id_usuario = $1`, [usuarioId]);
        await p.ejecutar(`DELETE FROM nodos WHERE id_nodo = $1`, [nodoId]);
        await p.ejecutar(`DELETE FROM usuarios WHERE id_usuario = $1`, [usuarioId]);
        await pool.end();
    }

    console.log(`\nResultado: ${bien} BIEN, ${mal} MAL.`);
    if (mal > 0) process.exitCode = 1;
}

main();
