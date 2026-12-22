// Consentimiento integrado de Firefox (140+) para los datos que el agente saca del navegador. Los tipos se
// declaran como opcionales en el manifest (build.mjs) y se piden al activar el agente en las opciones.
export const AGENT_DATA = ['websiteContent', 'personallyIdentifyingInfo', 'personalCommunications'];

/**
 * true si el usuario ha aceptado enviar esos datos. Sin consentimiento integrado (Chrome y Firefox anteriores)
 * getAll() no trae data_collection: ahí el consentimiento es el propio interruptor, que explica qué se envía.
 */
export async function hasConsent() {
    const { data_collection: granted } = await (globalThis.browser ?? globalThis.chrome).permissions.getAll();
    return !granted || AGENT_DATA.every((type) => granted.includes(type));
}
