// Herramientas del agente de IA (MCP): definición común a la extensión (src/agent/handlers.js las
// implementa) y al puente local mcp/server.mjs (las anuncia al cliente MCP). Sin dependencias: Node
// importa este archivo tal cual.

// Puerto del puente en 127.0.0.1. La extensión se conecta como cliente.
export const AGENT_PORT = 47615;

const str = (description) => ({ type: 'string', description });
const int = (description) => ({ type: 'integer', description });
const bool = (description) => ({ type: 'boolean', description });

const read = { readOnlyHint: true, openWorldHint: true };
const write = { readOnlyHint: false, destructiveHint: false, openWorldHint: true };
const irreversible = { readOnlyHint: false, destructiveHint: true, openWorldHint: true };

const tool = (name, description, properties, required, annotations) =>
    ({ name, description, inputSchema: { type: 'object', properties, required, additionalProperties: false }, annotations });

const CONFIRM = bool('true solo si el usuario ha confirmado en el chat esta acción concreta.');

export const TOOLS = [
    tool('mis_asignaturas', 'Asignaturas del usuario en el Moodle de Unizar (id, nombre y fechas).', {
        clasificacion: { type: 'string', enum: ['inprogress', 'past', 'future', 'all'], description: 'Por defecto inprogress (en curso).' },
    }, [], read),
    tool('contenido_asignatura', 'Secciones y actividades de una asignatura, con los archivos (url, fecha, tamaño). cmid identifica la actividad; instance es el id que piden foro y cuestionarios.', {
        courseid: int('id de la asignatura'),
    }, ['courseid'], read),
    tool('descargar_archivo', 'Descarga un archivo de Moodle (una fileurl de contenido_asignatura, tarea o hilo) a una carpeta local y devuelve su ruta.', {
        url: str('fileurl de pluginfile.php de moodle.unizar.es'),
        carpeta: str('Carpeta local de destino. Por defecto, una carpeta temporal.'),
    }, ['url'], read),
    tool('pendiente', 'Entregas y eventos con acción pendiente de todas las asignaturas, por fecha.', {
        dias: int('Cuántos días hacia delante (por defecto 30).'),
    }, [], read),
    tool('tarea', 'Una tarea (mod_assign): enunciado, fechas, configuración, estado de la entrega, archivos entregados y comentarios del profesorado.', {
        cmid: int('cmid de la tarea'),
    }, ['cmid'], read),
    tool('notas', 'Calificaciones. Con courseid, cada elemento calificable de esa asignatura; sin él, la nota final de cada asignatura.', {
        courseid: int('id de la asignatura (opcional)'),
    }, [], read),
    tool('novedades', 'Qué ha cambiado en una asignatura desde hace N días: archivos, configuración, calificaciones, foros. Sin registrar visitas.', {
        courseid: int('id de la asignatura'),
        dias: int('Por defecto 7.'),
    }, ['courseid'], read),
    tool('foro', 'Hilos de un foro, del más reciente al más antiguo.', {
        forumid: int('instance del foro (de contenido_asignatura)'),
    }, ['forumid'], read),
    tool('hilo', 'Mensajes de un hilo de foro.', {
        discussionid: int('id del hilo (de foro)'),
    }, ['discussionid'], read),
    tool('guardar_borrador', 'Guarda la entrega de una tarea como borrador, sin enviarla a calificar. SUSTITUYE los archivos y el texto que tuviera el borrador: si había archivos que deben seguir, inclúyelos. Muestra antes al usuario qué se va a subir.', {
        cmid: int('cmid de la tarea'),
        archivos: { type: 'array', items: { type: 'string' }, description: 'Rutas locales de los archivos a subir.' },
        texto: str('Texto en línea de la entrega, si la tarea lo admite.'),
    }, ['cmid'], write),
    tool('enviar_para_calificar', 'Envía el borrador de una tarea para calificar. IRREVERSIBLE para el alumno: después solo el profesorado puede devolverla a borrador. Implica aceptar la declaración de autoría de la tarea (tarea la muestra): enséñasela al usuario antes.', {
        cmid: int('cmid de la tarea'),
        confirmar: CONFIRM,
    }, ['cmid', 'confirmar'], irreversible),
    // Sin mensajería privada: Unizar la tiene deshabilitada en todo el sitio (core_message_* → «disabled»)
    tool('notificaciones', 'Notificaciones de Moodle (entregas, calificaciones, foros…). No las marca como leídas.', {
        cantidad: int('Por defecto 20.'),
    }, [], read),
    tool('cuestionarios', 'Cuestionarios de una asignatura: apertura, cierre, límite de tiempo e intentos permitidos.', {
        courseid: int('id de la asignatura'),
    }, ['courseid'], read),
    tool('intentos', 'Intentos del usuario en un cuestionario y su mejor nota.', {
        quizid: int('id del cuestionario (de cuestionarios)'),
    }, ['quizid'], read),
    tool('revisar_intento', 'Revisión de un intento YA TERMINADO: preguntas, respuestas, puntos y retroalimentación, según lo que permita el profesorado.', {
        attemptid: int('id del intento (de intentos)'),
    }, ['attemptid'], read),
    tool('moodle_call', 'Llama a cualquier función de lectura del web service de Moodle (nombre con _get_, _search_ o _check_) que no cubran las otras herramientas. Los parámetros van como en la documentación de Moodle; los arrays, como arrays JSON.', {
        funcion: str('p. ej. core_calendar_get_calendar_monthly_view'),
        args: { type: 'object', description: 'Parámetros de la función' },
    }, ['funcion'], read),
];

// Filtro de moodle_call: solo lectura, sin funciones que registren visitas (*_view_*), sin intentos de
// cuestionario ni lecciones (verían o contestarían preguntas abiertas) y sin nada que dé tokens o claves.
const QUIZ_ALLOWED = new Set(['mod_quiz_get_user_attempts', 'mod_quiz_get_attempt_review']);
export function isReadOnlyCall(name) {
    if (typeof name !== 'string' || !/^[a-z0-9_]+$/.test(name)) return false;
    if (QUIZ_ALLOWED.has(name)) return true;
    if (!/_(get|search|check)_/.test(name)) return false;
    if (/_view_|token|key|^mod_lesson_/.test(name)) return false;
    return !/^mod_quiz_.*attempt/.test(name);
}
