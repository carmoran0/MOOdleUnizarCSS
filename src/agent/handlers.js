// Implementación de las herramientas de src/agent/tools.js sobre el web service de Moodle.
// Cada una recibe los argumentos ya validados por el cliente MCP y devuelve algo serializable a JSON.
import { call, download, uploadDraft } from './moodle-ws.js';
import { isReadOnlyCall } from './tools.js';

const now = () => Math.floor(Date.now() / 1000);
const iso = (t) => (t ? new Date(t * 1000).toISOString() : null);
const DAY = 86400;

// HTML de Moodle a texto (en el service worker no hay DOMParser)
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
export function text(html) {
    if (!html) return '';
    return html
        .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
        .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e) => ENTITIES[e])
        .replace(/[ \t]+/g, ' ')
        .replace(/\s*\n\s*/g, '\n')
        .trim();
}

let userid = null;
async function me() {
    userid ??= (await call('core_webservice_get_site_info')).userid;
    return userid;
}

async function courseModule(cmid) {
    const { cm } = await call('core_course_get_course_module', { cmid });
    return cm;
}

async function assignment(cmid) {
    const cm = await courseModule(cmid);
    if (cm.modname !== 'assign') throw new Error(`El cmid ${cmid} no es una tarea (es ${cm.modname})`);
    return cm;
}

function requireConfirm(args, what) {
    if (args.confirmar !== true) throw new Error(`${what}: falta confirmar: true (el usuario debe confirmarlo en el chat)`);
}

const files = (list) => (list ?? []).map((f) => ({ nombre: f.filename, url: f.fileurl, fecha: iso(f.timemodified), tamaño: f.filesize }));

export const HANDLERS = {
    async mis_asignaturas({ clasificacion = 'inprogress' }) {
        const { courses } = await call('core_course_get_enrolled_courses_by_timeline_classification', { classification: clasificacion, limit: 0, offset: 0, sort: 'fullname' });
        return courses.map((c) => ({ id: c.id, nombre: c.fullname, corto: c.shortname, inicio: iso(c.startdate), fin: iso(c.enddate), progreso: c.progress ?? null }));
    },

    async contenido_asignatura({ courseid }) {
        const sections = await call('core_course_get_contents', { courseid });
        return sections.map((s) => ({
            seccion: s.name,
            resumen: text(s.summary) || undefined,
            actividades: s.modules.filter((m) => m.uservisible !== false).map((m) => ({
                cmid: m.id, instance: m.instance, tipo: m.modname, nombre: m.name, url: m.url,
                descripcion: text(m.description) || undefined,
                archivos: m.contents?.length ? files(m.contents.filter((c) => c.type === 'file')) : undefined,
            })),
        }));
    },

    descargar_archivo: ({ url }) => download(url),

    async pendiente({ dias = 30 }) {
        const from = now();
        const { events } = await call('core_calendar_get_action_events_by_timesort', { timesortfrom: from, timesortto: from + dias * DAY, limitnum: 50 });
        return events.map((e) => ({
            nombre: e.name, asignatura: e.course?.fullname, fecha: iso(e.timesort), tipo: e.modulename,
            cmid: Number(e.url?.match(/[?&]id=(\d+)/)?.[1]) || null, accion: e.action?.name ?? null, vencida: e.overdue ?? false, url: e.url,
        }));
    },

    async tarea({ cmid }) {
        const cm = await assignment(cmid);
        const [{ courses }, status] = await Promise.all([
            call('mod_assign_get_assignments', { courseids: [cm.course] }),
            call('mod_assign_get_submission_status', { assignid: cm.instance }),
        ]);
        const a = courses.flatMap((c) => c.assignments).find((x) => x.id === cm.instance);
        const submission = status.lastattempt?.submission;
        return {
            nombre: a?.name ?? cm.name, cmid, asignatura: cm.course,
            enunciado: text(a?.intro), archivos_enunciado: files(a?.introattachments),
            apertura: iso(a?.allowsubmissionsfromdate), entrega: iso(a?.duedate), corte: iso(a?.cutoffdate),
            usa_borradores: Boolean(a?.submissiondrafts), requiere_declaracion: Boolean(a?.requiresubmissionstatement),
            declaracion: text(a?.submissionstatement) || undefined,
            estado: submission?.status ?? null, // new, draft, submitted, reopened
            puede_editar: status.lastattempt?.canedit ?? null, puede_enviar: status.lastattempt?.cansubmit ?? null,
            entregado: submission?.plugins?.map((p) => ({
                tipo: p.type,
                archivos: p.fileareas?.flatMap((fa) => files(fa.files)),
                texto: p.editorfields?.map((f) => text(f.text)).join('\n') || undefined,
            })).filter((p) => p.archivos?.length || p.texto),
            calificacion: status.feedback ? { nota: status.feedback.gradefordisplay ? text(status.feedback.gradefordisplay) : null, fecha: iso(status.feedback.gradeddate),
                comentarios: status.feedback.plugins?.flatMap((p) => p.editorfields?.map((f) => text(f.text)) ?? []).filter(Boolean) } : null,
        };
    },

    async notas({ courseid }) {
        if (!courseid) {
            const { grades } = await call('gradereport_overview_get_course_grades', {});
            return grades.map((g) => ({ courseid: g.courseid, nota: g.grade, rango: g.rank ?? null }));
        }
        const { usergrades } = await call('gradereport_user_get_grade_items', { courseid, userid: await me() });
        return usergrades[0]?.gradeitems.map((g) => ({
            elemento: g.itemname || (g.itemtype === 'course' ? 'Total de la asignatura' : g.itemtype),
            nota: g.gradeformatted ?? g.graderaw ?? null, porcentaje: g.percentageformatted, rango: g.rangeformatted,
            comentarios: text(g.feedback) || undefined,
        })) ?? [];
    },

    novedades: ({ courseid, dias = 7 }) => call('core_course_get_updates_since', { courseid, since: now() - dias * DAY }),

    async foro({ forumid }) {
        const { discussions } = await call('mod_forum_get_forum_discussions', { forumid, page: 0, perpage: 30 });
        return discussions.map((d) => ({
            discussionid: d.discussion, asunto: d.name, autor: d.userfullname, fecha: iso(d.timemodified),
            respuestas: d.numreplies, mensaje: text(d.message).slice(0, 500),
        }));
    },

    async hilo({ discussionid }) {
        const { posts } = await call('mod_forum_get_discussion_posts', { discussionid });
        return posts.map((p) => ({
            id: p.id, autor: p.author?.fullname, fecha: iso(p.timecreated), asunto: p.subject,
            mensaje: text(p.message), adjuntos: p.attachments?.map((f) => ({ nombre: f.filename, url: f.url })),
        }));
    },

    async guardar_borrador({ cmid, archivos = [], texto }) {
        if (!archivos.length && texto == null) throw new Error('guardar_borrador: hacen falta archivos o texto');
        const cm = await assignment(cmid);
        const plugindata = {};
        if (archivos.length) plugindata.files_filemanager = await uploadDraft(archivos);
        if (texto != null) {
            const html = texto.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]).replace(/\n/g, '<br>');
            const { itemid } = await call('core_files_get_unused_draft_itemid');
            plugindata.onlinetext_editor = { text: `<p>${html}</p>`, format: 1, itemid };
        }
        const warnings = await call('mod_assign_save_submission', { assignmentid: cm.instance, plugindata });
        if (warnings?.length) throw new Error(`mod_assign_save_submission: ${warnings.map((w) => w.message).join('; ')}`);
        return HANDLERS.tarea({ cmid });
    },

    async enviar_para_calificar({ cmid, confirmar }) {
        requireConfirm({ confirmar }, 'enviar_para_calificar');
        const cm = await assignment(cmid);
        const warnings = await call('mod_assign_submit_for_grading', { assignmentid: cm.instance, acceptsubmissionstatement: 1 });
        if (warnings?.length) throw new Error(`mod_assign_submit_for_grading: ${warnings.map((w) => w.message).join('; ')}`);
        return HANDLERS.tarea({ cmid });
    },

    async notificaciones({ cantidad = 20 }) {
        const data = await call('message_popup_get_popup_notifications', { useridto: await me(), newestfirst: true, limit: cantidad, offset: 0 });
        return {
            no_leidas: data.unreadcount,
            notificaciones: data.notifications.map((n) => ({ asunto: n.subject, texto: n.smallmessage || text(n.fullmessagehtml), fecha: iso(n.timecreated), leida: n.read, url: n.contexturl })),
        };
    },

    async cuestionarios({ courseid }) {
        const { quizzes } = await call('mod_quiz_get_quizzes_by_courses', { courseids: [courseid] });
        return quizzes.map((q) => ({
            quizid: q.id, cmid: q.coursemodule, nombre: q.name, apertura: iso(q.timeopen), cierre: iso(q.timeclose),
            limite_minutos: q.timelimit ? q.timelimit / 60 : null, intentos_permitidos: q.attempts || 'ilimitados', nota_max: q.grade,
        }));
    },

    async intentos({ quizid }) {
        const [{ attempts }, best] = await Promise.all([
            call('mod_quiz_get_user_attempts', { quizid, status: 'all', includepreviews: false }),
            call('mod_quiz_get_user_best_grade', { quizid }),
        ]);
        return {
            mejor_nota: best.hasgrade ? best.grade : null,
            intentos: attempts.map((a) => ({ attemptid: a.id, numero: a.attempt, estado: a.state, inicio: iso(a.timestart), fin: iso(a.timefinish), puntos: a.sumgrades })),
        };
    },

    // Moodle rechaza revisar un intento propio sin terminar (attemptclosed)
    async revisar_intento({ attemptid }) {
        const data = await call('mod_quiz_get_attempt_review', { attemptid, page: -1 });
        return {
            nota: data.grade,
            retroalimentacion: data.additionaldata?.map((d) => `${d.title}: ${text(d.content)}`),
            preguntas: data.questions.map((q) => ({ numero: q.questionnumber ?? q.slot, tipo: q.type, estado: q.status ?? q.state, puntos: q.mark ?? null, max: q.maxmark ?? null, contenido: text(q.html) })),
        };
    },

    async moodle_call({ funcion, args = {} }) {
        if (!isReadOnlyCall(funcion)) throw new Error(`moodle_call: ${funcion} no está permitida (solo lectura, sin *_view_*, intentos de cuestionario, lecciones, tokens ni claves)`);
        return call(funcion, args);
    },
};
