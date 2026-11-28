import { pool } from '../../persistencia/baseDeDatos';
import { Persistencia } from '../../persistencia/persistencia';
import { ObtenerCargaDelDia } from '../../logicaPersistente/gestionDeBienestar/cargaDelDia';
import { PausarSesionesAlCerrar } from '../../logicaPersistente/gestionDeSesionEstudio/pausarSesionesAlCerrar';
import { avisoAlPlanificar, avisosBienestar } from '../../logicaNoPersistente/notificaciones/avisosBienestar';
import { Bienestar } from '../../administracionDePersistencia/bienestar';
import { UsoDeLaApp } from '../../logicaNoPersistente/notificaciones/usoDeLaApp';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CambiarBienestar, ObtenerBienestar } from '../../logicaPersistente/gestionDeBienestar/preferenciaBienestar';

// Tests de los avisos de bienestar: lo estudiado se cuenta en todo el día aunque Syntra se abra y se cierre.
// Usan la base de datos: crean un usuario de prueba y lo borran al terminar.
// Se corren con: npx tsx src/main/tests/notificaciones/testCargaDelDia.ts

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
    const carga = new ObtenerCargaDelDia(p);
    const ahora = new Date();
    const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
    const manana = new Date(hoy.getTime() + 86_400_000);
    const horasAntes = (h: number) => new Date(ahora.getTime() - h * 3_600_000);

    const [{ id_usuario: usuarioId }] = await p.ejecutar<{ id_usuario: number }>(
        `INSERT INTO usuarios (nombre, apellido, apodo, email, password_hash, email_verificado)
         VALUES ('Prueba', 'Bienestar', 'Prueba', 'bienestar' || floor(random() * 1e9) || '@syntra.test', 'x', TRUE) RETURNING id_usuario`);
    const [{ id_formacion }] = await p.ejecutar<{ id_formacion: number }>(
        `INSERT INTO formacion (id_usuario, tipo, nombre) VALUES ($1, 'grado', 'Sistemas') RETURNING id_formacion`, [usuarioId]);
    const [{ id_materia }] = await p.ejecutar<{ id_materia: number }>(
        `INSERT INTO materia (nombre, id_formacion) VALUES ('Probabilidad', $1) RETURNING id_materia`, [id_formacion]);
    const sesion = async (o: { inicio: Date; fin?: Date; pausados?: number; pausa?: Date; programada?: Date; estado?: string }) =>
        p.ejecutar(
            `INSERT INTO sesion_estudio (id_usuario, id_materia, nombre, duracion, fecha_programada, fecha_inicio, fecha_fin, segundos_pausados, fecha_pausa, estado)
             VALUES ($1, $2, 'Estudiar', 120, $3, $4, $5, $6, $7, $8)`,
            [usuarioId, id_materia, o.programada ?? o.inicio, o.inicio, o.fin ?? null, o.pausados ?? 0, o.pausa ?? null,
                o.estado ?? (o.fin ? 'completada' : 'en_curso')]);
    const estudiado = async () => (await carga.ejecutar(usuarioId, hoy, manana)).minutosEstudiados;
    const borrarSesiones = () => p.ejecutar(`DELETE FROM sesion_estudio WHERE id_usuario = $1`, [usuarioId]);

    try {
        await caso(1, 'Dos sesiones del mismo día (Syntra se cerró en el medio) se suman', '180', async () => {
            await sesion({ inicio: horasAntes(5), fin: horasAntes(4) });
            await sesion({ inicio: horasAntes(3), fin: horasAntes(1) });
            return String(await estudiado());
        });

        await caso(2, 'Las pausas no cuentan como estudiado (2 h 30 min menos 1 h de pausa)', '90', async () => {
            await borrarSesiones();
            await sesion({ inicio: horasAntes(3), fin: horasAntes(0.5), pausados: 3600 });
            return String(await estudiado());
        });

        await caso(3, 'Una sesión programada otro día pero estudiada hoy cuenta para hoy', '60', async () => {
            await borrarSesiones();
            await sesion({ inicio: horasAntes(2), fin: horasAntes(1), programada: new Date(hoy.getTime() - 3 * 86_400_000) });
            return String(await estudiado());
        });

        await caso(4, 'Al cerrar Syntra la sesión en curso se pausa y el tiempo cerrada no suma', 'pausadas 1, después 60', async () => {
            await borrarSesiones();
            await sesion({ inicio: horasAntes(1) });
            const pausadas = await new PausarSesionesAlCerrar(p).ejecutar();
            // Pasan 2 horas con Syntra cerrada: se simula corriendo la pausa 2 horas atrás.
            await p.ejecutar(`UPDATE sesion_estudio SET fecha_inicio = fecha_inicio - interval '2 hours', fecha_pausa = fecha_pausa - interval '2 hours' WHERE id_usuario = $1`, [usuarioId]);
            await p.ejecutar(`UPDATE sesion_estudio SET fecha_inicio = GREATEST(fecha_inicio, $2) WHERE id_usuario = $1`, [usuarioId, hoy]);
            return `pausadas ${pausadas}, después ${await estudiado()}`;
        });

        await caso(5, 'A las 6 horas avisa que se tome un descanso; a las 8, que corte por hoy', 'Tomate un descanso | Por hoy ya está', async () => {
            const seis = avisosBienestar(usuarioId, { sesiones: 1, minutosPlanificados: 60, minutosEstudiados: 6 * 60 }, ahora);
            const ocho = avisosBienestar(usuarioId, { sesiones: 1, minutosPlanificados: 60, minutosEstudiados: 8 * 60 + 10 }, ahora);
            return `${seis.map((a) => a.titulo).join(',')} | ${ocho.map((a) => a.titulo).join(',')}`;
        });

        await caso(6, 'Con 5 horas estudiadas todavía no avisa', 'sin avisos', async () =>
            avisosBienestar(usuarioId, { sesiones: 1, minutosPlanificados: 60, minutosEstudiados: 5 * 60 }, ahora).length ? 'con avisos' : 'sin avisos');
        const bienestar = new Bienestar(carga, new ObtenerBienestar(p), new CambiarBienestar(p));
        const enDiezDias = new Date(hoy.getTime() + 10 * 86_400_000 + 15 * 3_600_000);

        await caso(7, 'Al crear una sesión, si el día suma más de 6 horas planificadas, recomienda no sumar más', 'más de 6 horas', async () => {
            await borrarSesiones();
            await p.ejecutar(
                `INSERT INTO sesion_estudio (id_usuario, id_materia, nombre, duracion, fecha_programada) VALUES ($1, $2, 'Parcial', 300, $3)`,
                [usuarioId, id_materia, enDiezDias]);
            const [aviso] = await bienestar.avisoAlPlanificar({ usuarioId, sesiones: [{ fecha: enDiezDias, duracion: 90 }] });
            return aviso?.includes('más de 6 horas') ? 'más de 6 horas' : String(aviso);
        });

        await caso(8, 'Si pasa de 8 horas, recomienda pasar alguna sesión a otro día', 'más de 8 horas', async () => {
            const [aviso] = await bienestar.avisoAlPlanificar({ usuarioId, sesiones: [{ fecha: enDiezDias, duracion: 200 }] });
            return aviso?.includes('más de 8 horas') ? 'más de 8 horas' : String(aviso);
        });

        await caso(9, 'Hasta 6 horas justas no recomienda nada', 'sin aviso', async () =>
            (await bienestar.avisoAlPlanificar({ usuarioId, sesiones: [{ fecha: enDiezDias, duracion: 60 }] })).length ? 'con aviso' : 'sin aviso');

        await caso(10, 'En un plan, suma las sesiones nuevas del mismo día entre sí', 'más de 6 horas', async () => {
            const otroDia = new Date(enDiezDias.getTime() + 86_400_000);
            const [aviso] = await bienestar.avisoAlPlanificar({ usuarioId, sesiones: [{ fecha: otroDia, duracion: 200 }, { fecha: otroDia, duracion: 200 }] });
            return avisoAlPlanificar(400, 'x') && aviso?.includes('más de 6 horas') ? 'más de 6 horas' : String(aviso);
        });

        await caso(11, 'El tiempo en la app se suma entre aperturas, pero no cuenta lo que estuvo cerrada', '3 minutos', async () => {
            const archivo = join(mkdtempSync(join(tmpdir(), 'uso-')), 'uso-app.json');
            const t = (min: number) => new Date(hoy.getTime() + 10 * 3_600_000 + min * 60_000);
            new UsoDeLaApp(archivo).medir(usuarioId, t(0));
            new UsoDeLaApp(archivo).medir(usuarioId, t(1));
            new UsoDeLaApp(archivo).medir(usuarioId, t(2)); // se cierra Syntra
            const minutos = new UsoDeLaApp(archivo).medir(usuarioId, t(180)); // se vuelve a abrir 3 horas después
            return `${minutos} minutos`; // 2 abierta + como mucho 1 y medio al volver: no las 3 horas
        });

        await caso(12, 'Con 8 horas en la app en el día avisa que descanse de la pantalla', 'Llevás 8 horas en Syntra', async () =>
            avisosBienestar(usuarioId, { sesiones: 0, minutosPlanificados: 0, minutosEstudiados: 0, minutosEnLaApp: 8 * 60 }, ahora)
                .map((a) => a.titulo).join(','));
    } finally {
        await p.ejecutar(`DELETE FROM usuarios WHERE id_usuario = $1`, [usuarioId]);
        await pool.end();
    }

    console.log(`\nResultado: ${bien} BIEN, ${mal} MAL.`);
    if (mal > 0) process.exitCode = 1;
}

main();
