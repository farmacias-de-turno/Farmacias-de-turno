// Registro de Service Worker para habilitar la "Descarga de la App" (PWA)
let deferredPrompt;
const installBanner = document.getElementById('pwa-install-banner');
const installBtn = document.getElementById('pwa-install-btn');
const closeBtn = document.getElementById('pwa-close-btn');

if ('serviceWorker' in navigator) {
    // Solo recargamos cuando un SW NUEVO reemplaza a uno anterior (no en la primera instalación).
    const habiaControlador = Boolean(navigator.serviceWorker.controller);
    let registroSW = null;

    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
            .then(reg => {
                registroSW = reg;
                // Forzar chequeo de versión en cada carga para detectar un cronograma nuevo
                reg.update();
            })
            .catch(err => console.log('Error al configurar PWA', err));
    });

    // Al recuperar conexión o volver a la app, buscar una versión nueva del cronograma.
    const buscarActualizacion = () => { if (registroSW && navigator.onLine) registroSW.update().catch(() => {}); };
    window.addEventListener('online', buscarActualizacion);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') buscarActualizacion();
    });

    // Cuando el nuevo SW toma control, recargar para servir los archivos frescos
    let recargando = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (habiaControlador && !recargando) {
            recargando = true;
            window.location.reload();
        }
    });
}

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    
    // Solo mostramos el anuncio si el usuario no lo ha cerrado previamente
    if (!localStorage.getItem('pwa-banner-dismissed')) {
        setTimeout(() => {
            if (installBanner) installBanner.style.display = 'flex';
        }, 3000);
    }
});

installBtn?.addEventListener('click', async () => {
    if (deferredPrompt) {
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        deferredPrompt = null;
        installBanner.style.display = 'none';
        if (outcome === 'accepted') localStorage.setItem('pwa-banner-dismissed', 'true');
    }
});

closeBtn?.addEventListener('click', () => {
    installBanner.style.display = 'none';
    // Guardamos la elección para no ser intrusivos en el futuro
    localStorage.setItem('pwa-banner-dismissed', 'true');
});

const TURNO_TIMEZONE = "America/Argentina/Buenos_Aires";
const HORA_RELEVO = 8; // A las 08:00 cambia la farmacia; a medianoche, solo la fecha.

/* ===============================
   FICHAS DE FARMACIAS
   Domicilio y teléfono local según la planilla de diciembre 2026.
   maps / whatsapp: enlaces verificados de cada sucursal (los wa.link
   redirigen al mismo número que figura en "telefono").
   Si una farmacia no tiene WhatsApp verificado, dejar whatsapp:"" y el
   botón se desactiva mostrando igual el teléfono.
   ================================= */
const farmacias = {
    andresito: {nombre:"Farmacia Andresito", red:false, domicilio:"Los Helechos y Pioneros", telefono:"15525341",
        maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A", whatsapp:"https://wa.link/ilssy6"},
    avenida:   {nombre:"Farmacia Avenida", red:false, domicilio:"Av. Los Pioneros casi Los Helechos", telefono:"15673710",
        maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9", whatsapp:"https://wa.link/sgxtlc"},
    central:   {nombre:"Central", red:true, domicilio:"Los Pioneros s/n", telefono:"15528702",
        maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9", whatsapp:"https://wa.link/qpba4b"},
    farmanat:  {nombre:"Farmanat", red:false, domicilio:"Av. Ecuador, Quintas Altas, al lado de Libr. Acuarela", telefono:"15674723",
        maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9", whatsapp:"https://wa.link/7g8t67"},
    farmavida: {nombre:"Farmavida", red:true, domicilio:"Av. Neuquén, frente al Gallego", telefono:"15627205",
        maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8", whatsapp:"https://wa.link/mpvw1p"},
    libertad:  {nombre:"Libertad", red:true, domicilio:"Av. Libertador s/n", telefono:"15518656",
        maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6", whatsapp:"https://wa.link/wts1ui"},
    fiorella:  {nombre:"Farma Fiorella", red:false, domicilio:"Frente a la ex terminal", telefono:"15650529",
        maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA", whatsapp:"https://wa.link/vyzpgz"},
    vital:     {nombre:"Farmacia Vital", red:false, domicilio:"Av. Corrientes y Buenos Aires", telefono:"15442816",
        maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA", whatsapp:"https://wa.me/543757442816"}
};

// Nombre "de calendario" (formato histórico de la base) para cada ficha.
const NOMBRE_CALENDARIO = {
    andresito:"Andresito", avenida:"Avenida", central:"Red Farmako Farmacia Central",
    farmanat:"Farmanat", farmavida:"Red Farmako Farmavida", libertad:"Red Farmako Libertad",
    fiorella:"Farma Fiorella (Ex Sol Del Norte)", vital:"Farmacia Vital"
};

// Entrada de calendario vinculada a su ficha (mismo formato que los meses anteriores).
function guardia(id) {
    const f = farmacias[id];
    return { farmacia: NOMBRE_CALENDARIO[id], ficha: id, maps: f.maps, whatsapp: f.whatsapp };
}

/* ===============================
   BASE DE DATOS JUNIO 2026 - ENERO 2027
   Clave = día en que EMPIEZA la guardia (08:00 de ese día a 08:00 del siguiente).
   ================================= */
const turnos = {
    "2026-06-01":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-06-02":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-06-03":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-06-04":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-06-05":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-06-06":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-06-07":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-06-08":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-06-09":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-06-10":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-06-11":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-06-12":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-06-13":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-06-14":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-06-15":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-06-16":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-06-17":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-06-18":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-06-19":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-06-20":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-06-21":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-06-22":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-06-23":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-06-24":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-06-25":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-06-26":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-06-27":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-06-28":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-06-29":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-06-30":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    /* JULIO 2026 */
    "2026-07-01":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-07-02":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-07-03":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-07-04":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-07-05":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-07-06":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-07-07":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-07-08":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-07-09":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-07-10":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-07-11":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-07-12":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-07-13":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-07-14":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-07-15":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-07-16":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-07-17":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-07-18":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-07-19":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-07-20":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-07-21":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-07-22":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-07-23":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-07-24":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-07-25":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-07-26":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-07-27":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-07-28":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-07-29":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-07-30":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-07-31":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    /* AGOSTO 2026 */
    "2026-08-01":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-08-02":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-08-03":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-08-04":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-08-05":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-08-06":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-08-07":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-08-08":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-08-09":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-08-10":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-08-11":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-08-12":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-08-13":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-08-14":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-08-15":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-08-16":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-08-17":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-08-18":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-08-19":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-08-20":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-08-21":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-08-22":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-08-23":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-08-24":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-08-25":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-08-26":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-08-27":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-08-28":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-08-29":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-08-30":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-08-31":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    /* SEPTIEMBRE 2026 */
    "2026-09-01":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-09-02":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-09-03":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-09-04":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-09-05":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-09-06":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-09-07":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-09-08":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-09-09":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-09-10":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-09-11":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-09-12":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-09-13":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-09-14":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-09-15":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-09-16":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-09-17":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-09-18":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-09-19":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-09-20":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-09-21":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-09-22":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-09-23":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-09-24":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-09-25":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-09-26":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-09-27":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-09-28":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-09-29":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-09-30":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    /* OCTUBRE 2026 */
    "2026-10-01":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-10-02":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-10-03":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-10-04":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-10-05":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-10-06":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-10-07":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-10-08":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-10-09":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-10-10":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-10-11":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-10-12":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-10-13":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-10-14":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-10-15":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-10-16":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-10-17":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-10-18":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-10-19":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-10-20":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-10-21":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-10-22":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-10-23":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-10-24":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-10-25":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-10-26":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-10-27":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-10-28":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-10-29":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-10-30":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-10-31":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    /* NOVIEMBRE 2026 */
    "2026-11-01":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-11-02":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-11-03":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-11-04":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-11-05":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-11-06":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-11-07":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-11-08":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-11-09":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-11-10":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-11-11":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-11-12":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-11-13":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-11-14":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-11-15":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-11-16":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-11-17":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-11-18":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-11-19":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-11-20":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-11-21":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-11-22":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    "2026-11-23":{farmacia:"Andresito",maps:"https://maps.app.goo.gl/LvWpQRcGqmw3KtP9A",whatsapp:"https://wa.link/ilssy6"},
    "2026-11-24":{farmacia:"Avenida",maps:"https://maps.app.goo.gl/5bQAsLomLDrukSbV9",whatsapp:"https://wa.link/sgxtlc"},
    "2026-11-25":{farmacia:"Red Farmako Farmacia Central",maps:"https://maps.app.goo.gl/tEC8riH4RKpigxkw9",whatsapp:"https://wa.link/qpba4b"},
    "2026-11-26":{farmacia:"Farmanat",maps:"https://maps.app.goo.gl/mDYA4AhvEz3kJPRH9",whatsapp:"https://wa.link/7g8t67"},
    "2026-11-27":{farmacia:"Red Farmako Farmavida",maps:"https://maps.app.goo.gl/tuUsAGeGT3jeeg7B8",whatsapp:"https://wa.link/mpvw1p"},
    "2026-11-28":{farmacia:"Red Farmako Libertad",maps:"https://maps.app.goo.gl/yzxJ5dzcD6AhPzae6",whatsapp:"https://wa.link/wts1ui"},
    "2026-11-29":{farmacia:"Farma Fiorella (Ex Sol Del Norte)",maps:"https://maps.app.goo.gl/SG5ZjdTk6BvRHFAaA",whatsapp:"https://wa.link/vyzpgz"},
    "2026-11-30":{farmacia:"Farmacia Vital",maps:"https://maps.app.goo.gl/rEbphDL5EbjfG1YZA",whatsapp:"https://wa.me/543757442816"},
    /* DICIEMBRE 2026 — desde el 22 cambia la secuencia: respetar cada asignación */
    "2026-12-01":guardia("andresito"),
    "2026-12-02":guardia("avenida"),
    "2026-12-03":guardia("central"),
    "2026-12-04":guardia("farmanat"),
    "2026-12-05":guardia("farmavida"),
    "2026-12-06":guardia("libertad"),
    "2026-12-07":guardia("fiorella"),
    "2026-12-08":guardia("vital"),
    "2026-12-09":guardia("andresito"),
    "2026-12-10":guardia("avenida"),
    "2026-12-11":guardia("central"),
    "2026-12-12":guardia("farmanat"),
    "2026-12-13":guardia("farmavida"),
    "2026-12-14":guardia("libertad"),
    "2026-12-15":guardia("fiorella"),
    "2026-12-16":guardia("vital"),
    "2026-12-17":guardia("andresito"),
    "2026-12-18":guardia("avenida"),
    "2026-12-19":guardia("central"),
    "2026-12-20":guardia("farmanat"),
    "2026-12-21":guardia("farmavida"),
    "2026-12-22":guardia("vital"),
    "2026-12-23":guardia("fiorella"),
    "2026-12-24":guardia("libertad"),
    "2026-12-25":guardia("farmanat"),
    "2026-12-26":guardia("fiorella"),
    "2026-12-27":guardia("avenida"),
    "2026-12-28":guardia("andresito"),
    "2026-12-29":guardia("farmavida"),
    "2026-12-30":guardia("libertad"),
    "2026-12-31":guardia("central"),
    /* ENERO 2027 — solo el 1 está confirmado; desde el 2 a las 08:00 queda pendiente */
    "2027-01-01":guardia("avenida")
};

/* ===============================
   LÓGICA DE TURNO (RELEVO 08:00, HORA DE MISIONES)
   Todo se calcula con la "hora de pared" de America/Argentina/Buenos_Aires
   expresada como milisegundos UTC (Date.UTC con los componentes locales).
   Así el resultado no depende de la zona horaria ni del horario de verano
   configurados en el celular.
   - A medianoche cambia la FECHA que se muestra.
   - A las 08:00 cambia la FARMACIA (la guardia del día anterior termina).
   ================================= */
const HORA_MS = 60 * 60 * 1000;
const DIA_MS = 24 * HORA_MS;
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
    "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

const formateadorArgentina = new Intl.DateTimeFormat("en-CA", {
    timeZone: TURNO_TIMEZONE,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hourCycle: "h23"
});

function relojArgentina(instante = new Date()) {
    const p = {};
    formateadorArgentina.formatToParts(instante).forEach(parte => {
        if (parte.type !== "literal") p[parte.type] = Number(parte.value);
    });
    return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
}

function isoDe(ms) {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function inicioDeGuardia(iso) {
    const [a, m, d] = iso.split("-").map(Number);
    return Date.UTC(a, m - 1, d, HORA_RELEVO);
}

function fechaLarga(ms, conAnio) {
    const d = new Date(ms);
    const texto = `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
    return conAnio ? `${texto} de ${d.getUTCFullYear()}` : texto;
}

function horaCorta(ms) {
    const d = new Date(ms);
    return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

function capitalizar(texto) {
    return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/* --- Vincular cada turno con la ficha de su farmacia --- */
function normalizar(texto) {
    return String(texto || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");
}

function idPorNombre(nombre) {
    const n = normalizar(nombre);
    if (/fiorel|sol del norte/.test(n)) return "fiorella";
    if (/farma ?vida/.test(n)) return "farmavida";
    if (n.includes("farmanat")) return "farmanat";
    if (n.includes("vital")) return "vital";
    if (n.includes("libertad")) return "libertad";
    if (n.includes("central")) return "central";
    if (n.includes("avenida")) return "avenida";
    if (n.includes("andresito")) return "andresito";
    return null;
}

function urlSegura(url) {
    return typeof url === "string" && /^https:\/\//i.test(url.trim()) ? url.trim() : "";
}

function resolverFicha(entrada) {
    const id = (entrada.ficha && farmacias[entrada.ficha]) ? entrada.ficha : idPorNombre(entrada.farmacia);
    if (id) {
        const f = farmacias[id];
        return { ...f, id, maps: urlSegura(entrada.maps) || f.maps, whatsapp: urlSegura(entrada.whatsapp) || f.whatsapp };
    }
    // Farmacia sin ficha (p. ej. un cambio de emergencia con otro nombre)
    const red = /red farmako/i.test(entrada.farmacia);
    let nombre = String(entrada.farmacia).replace(/red farmako/i, "").trim();
    if (!red && !/^(farmacia|farma)/i.test(nombre)) nombre = "Farmacia " + nombre;
    return { id: null, nombre, red, domicilio: "", telefono: "",
        maps: urlSegura(entrada.maps), whatsapp: urlSegura(entrada.whatsapp) };
}

/* --- Estado del turno para un instante dado --- */
function calcularEstado(instante = new Date()) {
    const ahora = relojArgentina(instante);
    const clave = isoDe(ahora - HORA_RELEVO * HORA_MS); // antes de las 08:00 sigue la guardia de ayer
    const fin = inicioDeGuardia(clave) + DIA_MS;
    const entrada = turnos[clave];
    return {
        ahora,
        hoy: isoDe(ahora),
        clave,
        fin,
        restanteMs: fin - ahora,
        farmacia: entrada ? resolverFicha(entrada) : null
    };
}

function finDeUltimaGuardiaAntesDe(clave) {
    const anteriores = Object.keys(turnos).filter(k => k < clave).sort();
    if (!anteriores.length) return null;
    return inicioDeGuardia(anteriores[anteriores.length - 1]) + DIA_MS;
}

/* ===============================
   PRESENTACIÓN
   ================================= */
const $ = id => document.getElementById(id);
const el = {
    card: $("turno-card"),
    fecha: $("fecha"),
    saludo: $("saludo-fiestas"),
    nombre: $("nombre-farmacia"),
    vigencia: $("turno-vigencia"),
    timer: $("turno-timer"),
    contacto: $("turno-contacto"),
    domicilio: $("turno-domicilio"),
    domicilioTexto: $("domicilio-texto"),
    telefono: $("turno-telefono"),
    telefonoLink: $("telefono-link"),
    logoRed: $("logo-red-wrapper"),
    btnMaps: $("btn-maps"),
    btnWpp: $("btn-wpp"),
    wppDetalle: $("wpp-detalle")
};

/* Ayudantes tolerantes: si una app instalada todavía tiene el index.html
   anterior en caché, el script nuevo no debe romperse mientras el service
   worker nuevo toma el control y recarga la página. */
function poner(nodo, texto) { if (nodo) nodo.textContent = texto; }
function ocultar(nodo, oculto) { if (nodo) nodo.hidden = oculto; }
function alternarClase(nodo, clase, activa) { if (nodo) nodo.classList.toggle(clase, activa); }
function etiqueta(nodo, texto) { if (nodo) nodo.setAttribute("aria-label", texto); }

function configurarEnlace(enlace, url) {
    if (!enlace) return;
    if (enlace.tagName === "BUTTON") { // HTML anterior
        enlace.disabled = !url;
        enlace.onclick = url ? () => window.open(url, "_blank", "noopener") : null;
        return;
    }
    if (url) {
        enlace.href = url;
        enlace.removeAttribute("aria-disabled");
    } else {
        enlace.removeAttribute("href"); // sin href no se puede tocar ni enfocar
        enlace.setAttribute("aria-disabled", "true");
    }
}

function aplicarTemporada(hoy) {
    const temporada = typeof window.aplicarTemporadaFestiva === "function"
        ? window.aplicarTemporadaFestiva(hoy) : null;
    poner(el.saludo, temporada ? temporada.saludo : "");
    ocultar(el.saludo, !temporada);
    return temporada;
}

let ultimaFarmaciaMostrada = "";

function render(estado) {
    poner(el.fecha, capitalizar(fechaLarga(estado.ahora, true)));
    const temporada = aplicarTemporada(estado.hoy);
    const f = estado.farmacia;

    if (f) {
        poner(el.nombre, f.nombre);
        poner(el.vigencia, `De turno hasta el ${fechaLarga(estado.fin)} a las ${horaCorta(estado.fin)}`);
        alternarClase(el.vigencia, "turno-vigencia--pendiente", false);

        poner(el.domicilioTexto, f.domicilio);
        ocultar(el.domicilio, !f.domicilio);
        if (f.telefono && el.telefonoLink) {
            el.telefonoLink.textContent = f.telefono;
            el.telefonoLink.href = "tel:" + f.telefono.replace(/[^\d+]/g, "");
            etiqueta(el.telefonoLink, `Llamar a ${f.nombre}: ${f.telefono}`);
        }
        ocultar(el.telefono, !f.telefono);
        ocultar(el.contacto, !f.domicilio && !f.telefono);

        ocultar(el.logoRed, !f.red);
        if (el.logoRed) el.logoRed.style.display = f.red ? "" : "none";
        alternarClase(el.card, "card--rmk", f.red);
        alternarClase(el.nombre, "nombre-farmacia--rmk", f.red);

        configurarEnlace(el.btnMaps, f.maps);
        configurarEnlace(el.btnWpp, f.whatsapp);
        etiqueta(el.btnMaps, `Cómo llegar a ${f.nombre} (abre Google Maps)`);
        etiqueta(el.btnWpp, f.whatsapp
            ? `Escribir por WhatsApp a ${f.nombre}`
            : `WhatsApp no disponible para ${f.nombre}`);
        poner(el.wppDetalle, f.whatsapp
            ? "Contactar a la farmacia"
            : (f.telefono ? `No disponible · llamá al ${f.telefono}` : "No disponible"));

        if (f.red && !temporada && ultimaFarmaciaMostrada !== f.nombre) lanzarConfetti();
        ultimaFarmaciaMostrada = f.nombre;
    } else {
        // Sin asignación confirmada: nunca dejar activa la guardia vencida.
        const finAnterior = finDeUltimaGuardiaAntesDe(estado.clave);
        poner(el.nombre, "Guardia pendiente de confirmación");
        poner(el.vigencia, finAnterior
            ? `La guardia anterior terminó el ${fechaLarga(finAnterior)} a las ${horaCorta(finAnterior)}. Volvé a consultar más tarde.`
            : "Todavía no hay una guardia confirmada. Volvé a consultar más tarde.");
        alternarClase(el.vigencia, "turno-vigencia--pendiente", true);
        ocultar(el.contacto, true);
        ocultar(el.logoRed, true);
        if (el.logoRed) el.logoRed.style.display = "none";
        alternarClase(el.card, "card--rmk", false);
        alternarClase(el.nombre, "nombre-farmacia--rmk", false);
        configurarEnlace(el.btnMaps, "");
        configurarEnlace(el.btnWpp, "");
        etiqueta(el.btnMaps, "Cómo llegar: no disponible hasta que se confirme la guardia");
        etiqueta(el.btnWpp, "WhatsApp: no disponible hasta que se confirme la guardia");
        poner(el.wppDetalle, "No disponible");
        ultimaFarmaciaMostrada = "";
    }
}

function actualizarContador(estado) {
    if (!el.timer) return;
    if (!estado.farmacia || estado.restanteMs <= 0) {
        el.timer.hidden = true;
        el.timer.style.display = "none";
        el.timer.textContent = "";
        return;
    }
    const totalSeg = Math.ceil(estado.restanteMs / 1000);
    const h = String(Math.floor(totalSeg / 3600)).padStart(2, "0");
    const m = String(Math.floor((totalSeg % 3600) / 60)).padStart(2, "0");
    const s = String(totalSeg % 60).padStart(2, "0");
    el.timer.innerHTML = `<i class="fa-regular fa-clock" aria-hidden="true"></i> Finaliza en ${h}:${m}:${s}`;
    el.timer.hidden = false;
    el.timer.style.display = "";
    el.timer.classList.toggle("urgente", estado.restanteMs <= 2 * HORA_MS);
}

/* Un único "tick" mantiene sincronizados nombre, domicilio, vigencia,
   contador y enlaces: si cambia la guardia, la fecha o los datos, se
   vuelve a pintar todo junto. */
let claveMostrada = null;
let hoyMostrado = null;
let versionDatos = 0;
let versionMostrada = -1;

function tick() {
    const estado = calcularEstado();
    if (estado.clave !== claveMostrada || estado.hoy !== hoyMostrado || versionDatos !== versionMostrada) {
        render(estado);
        claveMostrada = estado.clave;
        hoyMostrado = estado.hoy;
        versionMostrada = versionDatos;
    }
    actualizarContador(estado);
}

tick();
setInterval(tick, 1000);
// Al volver a la app (pantalla bloqueada, pestaña en segundo plano, bfcache)
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") tick(); });
window.addEventListener("pageshow", tick);
window.addEventListener("focus", tick);

/* ===============================
   OVERRIDES DE EMERGENCIA (Firestore)
   Permite cambiar un turno puntual desde el panel admin
   sin modificar el calendario base.
   ================================= */
async function cargarOverrides() {
    try {
        const PROJECT = 'farmacias-de-turno-75b56';
        const API_KEY = 'AIzaSyBO_gf6FCTTce_-wfdI8bfVxIhTd2E4EAQ';
        const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/overrides?key=${API_KEY}`;
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (!data.documents || data.documents.length === 0) return;
        let huboCambio = false;
        data.documents.forEach(doc => {
            const fecha = doc.name.split('/').pop();
            const f = doc.fields || {};
            if (/^\d{4}-\d{2}-\d{2}$/.test(fecha) && f.farmacia && f.farmacia.stringValue) {
                turnos[fecha] = {
                    farmacia: f.farmacia.stringValue,
                    maps:     (f.maps     && f.maps.stringValue)     || '',
                    whatsapp: (f.whatsapp && f.whatsapp.stringValue) || ''
                };
                huboCambio = true;
            }
        });
        if (huboCambio) {
            versionDatos++;
            tick();
        }
    } catch (_) { /* silencioso — muestra datos base si falla */ }
}

cargarOverrides();
window.addEventListener("online", cargarOverrides);

/* ===============================
   TRINEO DE FIESTAS
   Papá Noel con sus renos cruza la pantalla cada tanto y deja una
   cortina de brillitos que cae detrás. Solo con tema-fiestas activo;
   se omite si el sistema pide "reducir movimiento".
   ================================= */
const RENO = (x, nariz) => `
    <g transform="translate(${x} 20)">
        <path d="M30 20 L36 9" stroke="#b47d4a" stroke-width="5" stroke-linecap="round"/>
        <ellipse cx="38.5" cy="8" rx="5.5" ry="3.8" fill="#b47d4a"/>
        <path d="M36 5 l-3 -7 M34.5 1.5 l-4.5 -1 M39 4.5 l1.5 -7 M40 0.5 l3.5 -2.5" stroke="#f4d58a" stroke-width="1.7" stroke-linecap="round" fill="none"/>
        <circle cx="44" cy="8.6" r="${nariz ? 2.4 : 1.3}" fill="${nariz ? "#ff3b30" : "#3a2414"}"/>
        <g stroke="#9c6a3c" stroke-width="2.6" stroke-linecap="round">
            <path d="M10 27 L3 36"/><path d="M14 28 L11 39"/><path d="M27 28 L33 37"/><path d="M31 27 L39 32"/>
        </g>
        <ellipse cx="20" cy="23" rx="14" ry="7" fill="#c08a55"/>
        <ellipse cx="22" cy="26" rx="9" ry="3" fill="#e9c79c"/>
        <path d="M7 20 l-5 -3" stroke="#c08a55" stroke-width="3" stroke-linecap="round"/>
        <path d="M14 18 h12" stroke="#d7101c" stroke-width="3"/>
        <circle cx="20" cy="18" r="1.9" fill="#f4c454"/>
    </g>`;
const TRINEO_SVG = `
<svg viewBox="0 0 300 90" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" focusable="false">
    <path d="M88 46 C130 36 160 40 182 44 M178 44 C200 40 220 41 236 43" stroke="#f2c14e" stroke-width="1.6" fill="none"/>
    ${RENO(130, false)}${RENO(186, false)}${RENO(242, true)}
    <g>
        <path d="M4 76 H82 q12 0 14 -12" stroke="#f2c14e" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <path d="M22 64 v12 M66 64 v12" stroke="#f2c14e" stroke-width="3" stroke-linecap="round"/>
        <circle cx="24" cy="36" r="13" fill="#8b5a2b"/>
        <path d="M16 26 q8 -8 16 0" stroke="#5e3a1a" stroke-width="2" fill="none"/>
        <rect x="27" y="22" width="11" height="11" rx="1.5" fill="#ffffff"/><path d="M32.5 22 v11 M27 27.5 h11" stroke="#e4141f" stroke-width="2"/>
        <circle cx="52" cy="38" r="13" fill="#e4141f"/>
        <path d="M44 40 h18" stroke="#3a1a12" stroke-width="3"/>
        <ellipse cx="57" cy="29" rx="7.5" ry="8.5" fill="#ffffff"/>
        <circle cx="57" cy="22" r="5.2" fill="#f6c9a8"/>
        <path d="M51 19 q5 -14 17 -7 l-3 4 z" fill="#e4141f"/>
        <rect x="50" y="17" width="13" height="4" rx="2" fill="#ffffff"/>
        <circle cx="67" cy="11" r="3.2" fill="#ffffff"/>
        <path d="M6 44 h62 q20 0 24 -18 l5 0 q-2 34 -28 42 H16 q-10 0 -10 -12 z" fill="#d0101b" stroke="#8f0a13" stroke-width="1.5"/>
        <path d="M14 52 q30 6 66 -2" stroke="#f2c14e" stroke-width="2" fill="none"/>
    </g>
</svg>`;

const trineo = (() => {
    let enCurso = false;
    let proximo = null;
    const movimientoReducido = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const activo = () => document.documentElement.classList.contains("tema-fiestas") && !movimientoReducido();

    function programar(ms) {
        clearTimeout(proximo);
        proximo = setTimeout(pasar, ms);
    }

    function soltarBrillos(x, y) {
        for (let i = 0; i < 2; i++) {
            const b = document.createElement("span");
            b.className = Math.random() < 0.3 ? "brillo brillo--estrella" : "brillo";
            b.setAttribute("aria-hidden", "true");
            b.style.setProperty("--x", `${x + (Math.random() * 34 - 17)}px`);
            b.style.setProperty("--y", `${y + Math.random() * 10}px`);
            b.style.setProperty("--caida", `${120 + Math.random() * 170}px`);
            b.style.setProperty("--deriva", `${Math.random() * 30 - 15}px`);
            b.style.setProperty("--dur", `${1.4 + Math.random() * 1.1}s`);
            document.body.appendChild(b);
            setTimeout(() => b.remove(), 2700);
        }
    }

    function pasar() {
        if (enCurso) return;
        if (!activo() || document.visibilityState !== "visible") { programar(20000); return; }
        enCurso = true;

        const nodo = document.createElement("div");
        nodo.className = "trineo";
        nodo.setAttribute("aria-hidden", "true");
        nodo.innerHTML = TRINEO_SVG;
        document.body.appendChild(nodo);

        const ancho = nodo.offsetWidth || 230;
        const alto = nodo.offsetHeight || 70;
        const vw = window.innerWidth;
        const duracion = Math.min(12000, Math.max(7000, vw * 8));
        // Vuela por el cielo de la cabecera (o arriba de todo si se scrolleó)
        const cielo = document.querySelector(".card-header");
        const r = cielo ? cielo.getBoundingClientRect() : { top: 0, height: 200 };
        const yBase = Math.max(6, r.top + 6) + Math.random() * Math.max(10, Math.min(60, r.height * 0.3));
        const inicio = performance.now();
        let ultimoBrillo = 0;

        function cuadro(ahora) {
            const p = Math.min(1, (ahora - inicio) / duracion);
            const x = -ancho + (vw + ancho) * p;
            const y = yBase + Math.sin(p * Math.PI * 3) * 9 - p * 12;
            const giro = Math.cos(p * Math.PI * 3) * 3;
            nodo.style.transform = `translate(${x}px, ${y}px) rotate(${giro}deg)`;
            if (ahora - ultimoBrillo > 45) {
                ultimoBrillo = ahora;
                soltarBrillos(x + ancho * 0.16, y + alto * 0.8); // detrás del trineo, a la altura de los patines
            }
            if (p < 1) {
                requestAnimationFrame(cuadro);
            } else {
                nodo.remove();
                enCurso = false;
                programar(30000 + Math.random() * 25000); // vuelve a pasar cada 30-55 s
            }
        }
        requestAnimationFrame(cuadro);
    }

    return { iniciar: () => programar(3500) };
})();
trineo.iniciar();

/* ===============================
   CONFETTI (solo fuera de la temporada de fiestas: allí la decoración es estática)
   ================================= */
function lanzarConfetti(){
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const colores=["#72bd99","#5da685","#8fd6b7","#4fae88"];
    const cantidad=80;

    for(let i=0;i<cantidad;i++){
        const confetti=document.createElement("div");
        confetti.classList.add("confetti");
        confetti.style.left=(Math.random()*100)+"vw";
        confetti.style.width=(Math.random()*6+3)+"px";
        confetti.style.height=(Math.random()*10+5)+"px";
        confetti.style.backgroundColor=colores[Math.floor(Math.random()*colores.length)];
        const duracion=Math.random()*3+3;
        confetti.style.animationDuration=duracion+"s";
        const delay=Math.random()*0.5;
        confetti.style.animationDelay=delay+"s";
        document.body.appendChild(confetti);
        setTimeout(()=>confetti.remove(),duracion*1000+delay*1000);
    }
}
