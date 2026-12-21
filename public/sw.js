// Service worker de Libbook.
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
// Libbook depende de quién mire: una respuesta guardada aquí sobreviviría a
// cerrar sesión, a cambiar de cuenta y a "borrar mi cuenta" (§9), y podría
// seguir enseñando algo cuya visibilidad acaba de pasar a privado. Los
// estáticos ya los guardan el navegador y la CDN, así que tampoco hay nada
// que ganar. Por eso el manejador de `fetch` está vacío: no llama a
// `respondWith`, así que el navegador sigue su camino normal, exactamente
// como si este fichero no existiera.
//
// LAS NOTIFICACIONES PUSH VIVEN AQUÍ desde el 21-12-2026, que es su segunda
// misión y el único sitio donde pueden vivir. Sigue sin cachear nada.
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


// ============================ AVISOS PUSH ============================
//
// Llegan de tres cosas y solo de tres: un mensaje directo, un comentario en
// un evento tuyo y una solicitud de contacto.
//
// EL AVISO NO TRAE NI UNA PALABRA DEL CONTENIDO (CLAUDE.md §4.9). El
// servidor manda ya compuesto el "quién y dónde" —"Maripaz te ha escrito"—
// porque una push se lee en la pantalla de bloqueo sin desbloquear el
// teléfono. Para leer el texto hay que abrir la aplicación, donde manda RLS.
// Aquí NO se consulta nada ni se decide nada: este fichero solo pinta lo que
// le llega y abre la pantalla que le dicen.

self.addEventListener("push", (evento) => {
  // Sin datos no se pinta un aviso vacío, pero TAMPOCO se descarta: iOS
  // retira la suscripción a quien recibe un push y no enseña nada, así que
  // ante la duda se enseña algo genérico.
  let datos = { titulo: "Libbook", cuerpo: "Tienes un aviso nuevo", url: "/actividad?tab=avisos" };
  try {
    if (evento.data) datos = { ...datos, ...evento.data.json() };
  } catch {
    // Un cuerpo que no es JSON no debe dejar al usuario sin aviso.
  }

  evento.waitUntil(
    self.registration.showNotification(datos.titulo, {
      body: datos.cuerpo,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      // Agrupa por conversación o por evento: diez mensajes de la misma
      // persona dejan UN aviso, no diez. Es la misma regla que ya sigue la
      // tabla `notifications` con su índice único parcial (§4.15).
      tag: datos.tag || undefined,
      renotify: Boolean(datos.tag),
      data: { url: datos.url },
    })
  );
});

self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  const destino = (evento.notification.data && evento.notification.data.url) || "/";

  evento.waitUntil(
    (async () => {
      const abiertas = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      // Si Libbook ya está abierto se reutiliza esa ventana en vez de abrir
      // otra: en un móvil, dos instancias de la misma app desconciertan.
      for (const cliente of abiertas) {
        if (new URL(cliente.url).origin === self.location.origin) {
          await cliente.focus();
          if ("navigate" in cliente) await cliente.navigate(destino);
          return;
        }
      }
      await self.clients.openWindow(destino);
    })()
  );
});
