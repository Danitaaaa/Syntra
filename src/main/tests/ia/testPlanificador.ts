import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PlanificadorEstudio, temasDelMaterial } from '../../logicaNoPersistente/ia/planificadorEstudio';
import { LectorEscaneados } from '../../logicaNoPersistente/ia/lectorEscaneados';
import { pool } from '../../persistencia/baseDeDatos';
import { Persistencia } from '../../persistencia/persistencia';
import { AgendaParaIA } from '../../logicaPersistente/gestionDeChatIA/agendaParaIA';

// Tests del planificador de estudio (la IA es falsa) y de elegir qué datos de la agenda ve la IA.
// Se corren con: npx tsx src/main/tests/ia/testPlanificador.ts

const comprobar = (ok: boolean, mensaje: string): void => {
    if (!ok) throw new Error(mensaje);
};

// IA falsa: devuelve siempre lo mismo y guarda el pedido.
function iaFalsa(dato: unknown) {
    const pedidos: { usuario: string }[] = [];
    return {
        pedidos,
        router: { generar: async (_t: unknown, p: { usuario: string }) => { pedidos.push(p); return { dato, proveedor: 'falsa' }; } },
    };
}

const sesion = (idMateria: number, fecha: string, hora = '18:00', metodos: string[] = []) =>
    ({ idMateria, nombre: 'Unidad 1', fecha, hora, duracion: 90, metodos, objetivos: ['Ejercicios 1 a 5'] });

async function main(): Promise<void> {
    let bien = 0;
    let mal = 0;
    const caso = async (id: number, nombre: string, esperada: string, prueba: () => Promise<string> | string) => {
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

    const ahora = new Date(2026, 10, 25, 10, 0);
    const materias = [{ id: 7, nombre: 'Probabilidad', estado: 'cursando' }];
    const metodos = [{ id: 2, nombre: 'Flashcards' }, { id: 4, nombre: 'Práctica activa' }];
    const pedir = (dato: unknown, hasta?: Date) => {
        const ia = iaFalsa(dato);
        return new PlanificadorEstudio(ia.router as never)
            .proponer({ pedido: 'Parcial de Probabilidad', hasta, agenda: 'HOY: ...', materias, metodos, ahora })
            .then((r) => ({ ...r, pedidos: ia.pedidos }));
    };

    await caso(1, 'Devuelve los planes con la materia y los métodos de Syntra', '2 planes | Probabilidad | métodos 2,4', async () => {
        const r = await pedir({ opciones: [
            { titulo: 'Intensivo', enfoque: 'x', sesiones: [sesion(7, '2026-11-27', '18:00', ['flashcards', 'Practica activa'])] },
            { titulo: 'Repartido', enfoque: 'y', sesiones: [sesion(7, '2026-11-28')] },
        ] });
        const s = r.opciones[0].sesiones[0];
        return `${r.opciones.length} planes | ${s.materia} | métodos ${s.idsMetodos.join(',')}`;
    });

    await caso(2, 'Saca las sesiones de materias que no son del usuario, las pasadas y las de después del parcial', '1 sesión: 27/11', async () => {
        const r = await pedir({ opciones: [{ titulo: 'A', enfoque: 'x', sesiones: [
            sesion(7, '2026-11-27'), sesion(99, '2026-11-27'), sesion(7, '2026-11-20'), sesion(7, '2026-12-15'),
        ] }] }, new Date(2026, 11, 1));
        const ses = r.opciones[0].sesiones;
        return `${ses.length} sesión: ${ses.map((s) => `${new Date(s.inicio).getDate()}/${new Date(s.inicio).getMonth() + 1}`).join(', ')}`;
    });

    await caso(3, 'Si no queda ninguna sesión válida, avisa', 'La IA no pudo armar un plan con fechas válidas. Probá contando un poco más qué necesitás.', async () => {
        try {
            await pedir({ opciones: [{ titulo: 'A', enfoque: 'x', sesiones: [sesion(99, '2026-11-27')] }] });
            return 'sin error';
        } catch (e) {
            return (e as Error).message;
        }
    });

    await caso(4, 'A la IA le llegan las materias con su id y la fecha límite', 'con ids | con fecha límite', async () => {
        const r = await pedir({ opciones: [{ titulo: 'A', enfoque: 'x', sesiones: [sesion(7, '2026-11-27')] }] }, new Date(2026, 11, 1));
        const u = r.pedidos[0].usuario;
        return `${u.includes('7: Probabilidad') ? 'con ids' : 'sin ids'} | ${u.includes('Fecha límite: 1/12/2026') ? 'con fecha límite' : 'sin fecha'}`;
    });

    await caso(7, 'Con materia y material elegidos, a la IA le llegan los dos', 'con materia | con temas', async () => {
        const ia = iaFalsa({ opciones: [{ titulo: 'A', enfoque: 'x', sesiones: [sesion(7, '2026-11-27')] }] });
        await new PlanificadorEstudio(ia.router as never).proponer({
            pedido: 'Parcial', idMateria: 7, material: temasDelMaterial([{ nombre: 'Unidad 2.pdf', texto: '# Variables aleatorias\nTexto' }]),
            agenda: '', materias, metodos, ahora,
        });
        const u = ia.pedidos[0].usuario;
        return `${u.includes('Materia: Probabilidad, id 7') ? 'con materia' : 'sin materia'} | ${u.includes('Unidad 2.pdf — temas: Variables aleatorias') ? 'con temas' : 'sin temas'}`;
    });

    await caso(13, 'A la IA le llega el historial de estudio y devuelve qué métodos recomienda', 'con historial | Flashcards: difícil 12 de 20 | flashcards,cuestionario', async () => {
        const recomendacion = {
            lectura: 'Usás mucho flashcards, pero en Probabilidad marcaste difícil 12 de 20.',
            metodos: [{ metodo: 'flashcards', porque: 'x' }, { metodo: 'cuestionario', porque: 'y' }],
        };
        const ia = iaFalsa({ recomendacion, opciones: [{ titulo: 'A', enfoque: 'x', sesiones: [sesion(7, '2026-11-27')] }] });
        const r = await new PlanificadorEstudio(ia.router as never).proponer({
            pedido: 'Parcial', historial: '- Flashcards: difícil 12 de 20', agenda: '', materias, metodos, ahora,
        });
        const u = ia.pedidos[0].usuario;
        const historial = u.slice(u.indexOf('<<<HISTORIAL>>>') + 16, u.indexOf('<<<FIN_HISTORIAL>>>')).trim();
        return `${u.includes('<<<HISTORIAL>>>') ? 'con historial' : 'sin historial'} | ${historial.replace('- ', '')} | ${r.recomendacion?.metodos.map((m) => m.metodo).join(',')}`;
    });

    await caso(14, 'Sin historial, la IA lo sabe y el plan sale igual', 'Sin historial todavía. | sin recomendación', async () => {
        const r = await pedir({ opciones: [{ titulo: 'A', enfoque: 'x', sesiones: [sesion(7, '2026-11-27')] }] });
        const u = r.pedidos[0].usuario;
        return `${u.slice(u.indexOf('<<<HISTORIAL>>>') + 16, u.indexOf('<<<FIN_HISTORIAL>>>')).trim()} | ${r.recomendacion ? 'con recomendación' : 'sin recomendación'}`;
    });

    await caso(8, 'Un archivo sin títulos va con cómo empieza; uno escaneado, solo con el nombre', 'empieza así | solo el nombre', () => {
        const t = temasDelMaterial([{ nombre: 'a.pdf', texto: 'La probabilidad condicional' }, { nombre: 'b.pdf', texto: '' }]);
        return `${t.includes('a.pdf — empieza así: La probabilidad') ? 'empieza así' : 'mal'} | ${t.includes('b.pdf — sin texto') ? 'solo el nombre' : 'mal'}`;
    });

    // PDF escaneado: la "pantalla" y la IA son falsas.
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'escaneados-'));
    const lector = (conInternet: boolean, iaFalla = false) => {
        const pedidos: string[] = [];
        const l: LectorEscaneados = new LectorEscaneados(
            carpeta,
            (p) => {
                pedidos.push(p.modo);
                setTimeout(() => l.responder(p.id, p.modo === 'imagenes' ? { imagenes: ['AAAA'] } : { texto: 'leído con tesseract' }), 0);
            },
            async () => { if (iaFalla) throw new Error('timeout'); return 'leído con la IA'; },
            () => conInternet,
        );
        return { l, pedidos };
    };

    await caso(9, 'Con internet, el PDF escaneado lo lee la IA en línea', 'leído con la IA | imagenes', async () => {
        const { l, pedidos } = lector(true);
        return `${await l.leer(Buffer.from('pdf-1'), 'a.pdf')} | ${pedidos.join(',')}`;
    });

    await caso(10, 'Sin internet lo lee tesseract', 'leído con tesseract | texto', async () => {
        const { l, pedidos } = lector(false);
        return `${await l.leer(Buffer.from('pdf-2'), 'b.pdf')} | ${pedidos.join(',')}`;
    });

    await caso(11, 'Si la IA falla, lo lee tesseract igual', 'leído con tesseract | imagenes,texto', async () => {
        const { l, pedidos } = lector(true, true);
        return `${await l.leer(Buffer.from('pdf-3'), 'c.pdf')} | ${pedidos.join(',')}`;
    });

    await caso(12, 'La segunda vez no se vuelve a leer (queda guardado)', 'leído con la IA | sin pedidos', async () => {
        const { l, pedidos } = lector(true);
        return `${await l.leer(Buffer.from('pdf-1'), 'a.pdf')} | ${pedidos.length ? pedidos.join(',') : 'sin pedidos'}`;
    });
    fs.rmSync(carpeta, { recursive: true, force: true });

    const agenda = new AgendaParaIA(new Persistencia(pool));
    try {
        await caso(5, 'Con solo "clases" elegido, a la IA no le llegan ni eventos ni material', 'CLASES sí | EVENTOS no | MATERIAL no', async () => {
            const t = await agenda.ejecutar(1, ahora, ['clases']);
            return `CLASES ${t.includes('CLASES') ? 'sí' : 'no'} | EVENTOS ${t.includes('EVENTOS') ? 'sí' : 'no'} | MATERIAL ${t.includes('MATERIAL') ? 'sí' : 'no'}`;
        });

        await caso(6, 'Sin elegir nada, solo va la fecha de hoy', '1 parte', async () =>
            `${(await agenda.ejecutar(1, ahora, [])).split('\n\n').length} parte`);
    } finally {
        await pool.end();
    }

    console.log(`\nResultado: ${bien} BIEN, ${mal} MAL.`);
    if (mal > 0) process.exitCode = 1;
}

main();
