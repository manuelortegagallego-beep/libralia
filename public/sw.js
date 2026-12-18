// Service worker de Libralia.
//
// Existe por UNA razón, y conviene que quede escrita: Chrome solo dispara
// `beforeinstallprompt` —el evento con el que la app puede ofrecer "Instalar"
// en un botón propio, de un toque— si hay un service worker registrado con un
// manejador de `fetch`. Lo dice su propia nota sobre el cambio de criterios:
// quitaron ese requisito para instalar *desde el menú del navegador* (Chrome
// 108 en móvil, 112 en escritorio), pero "the algorithm that displays the
// install prompt still requires the presence of a fetch() handler".
// https://developer.chrome.com/blog/update-install-criteria
//
// Sin él, en Android quedaría solo el camino del menú (⋮ → "Instalar app"),
// que funciona pero son tres toques y hay que explicarlo. En iPhone no cambia
// nada: ahí no existe ninguna API de instalación, con o sin service worker.
//
// NO CACHEA NADA, y es a propósito (CLAUDE.md §4.10). Casi todo lo que sirve
// Libralia depende de quién mire: una respuesta guardada aquí sobreviviría a
// cerrar sesión, a cambiar de cuenta y a "borrar mi cuenta" (§9), y podría
// seguir enseñando algo cuya visibilidad acaba de pasar a privado. Los
// estáticos ya los guardan el navegador y la CDN, así que tampoco hay nada
// que ganar. Por eso el manejador de `fetch` está vacío: no llama a
// `respondWith`, así que el navegador sigue su camino normal, exactamente
// como si este fichero no existiera.
//
// Las notificaciones push, cuando se hagan, vivirán aquí: es el único sitio
// donde pueden vivir. Entonces este fichero tendrá una segunda misión, y
// seguirá sin cachear nada.
//
// Si algún día hay que retirarlo, NO basta con borrar este fichero: a quien ya
// lo tenga registrado no le llegaría la noticia y se quedaría con la última
// copia para siempre. Hay que publicar aquí un `self.registration.unregister()`
// y esperar a que todo el mundo pase por él.

self.addEventListener("install", () => {
  // Entra en servicio sin esperar a que se cierren las pestañas viejas. Como
  // no cachea nada, no hay versión antigua que respetar.
  self.skipWaiting();
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Vacío a propósito. Ver arriba: está para cumplir el criterio de Chrome,
  // no para interceptar nada.
});
