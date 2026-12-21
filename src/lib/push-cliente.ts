"use client";

// Suscribir y dar de baja este navegador a los avisos push (21-12-2026).
//
// Todo esto vive en el cliente porque las piezas que hacen falta —el permiso,
// el service worker y la suscripción— son del navegador y no existen en el
// servidor. Lo que NO vive aquí es ninguna decisión sobre quién recibe qué:
// eso lo deciden la base y la ruta /api/push (CLAUDE.md §4.1).

import { createClient } from "@/lib/supabase/client";

export type EstadoPush =
  | "no-soportado" // El navegador no tiene Push API. Safari de escritorio viejo, y cualquier iPhone sin instalar la app.
  | "denegado" // El usuario dijo que no. No se puede volver a preguntar: hay que ir a los ajustes del navegador.
  | "activo"
  | "inactivo";

// La clave pública VAPID viaja al navegador a propósito: identifica al
// servidor que manda los avisos y no sirve para enviarlos.
function claveAplicacion(): Uint8Array<ArrayBuffer> {
  const base64 = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
  // base64url -> base64, que es lo que entiende atob.
  const normal = (base64 + "=".repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const binario = atob(normal);
  // El ArrayBuffer se crea a mano, y no con Uint8Array.from, porque
  // `applicationServerKey` exige un buffer normal: el tipo por defecto
  // admite tambien SharedArrayBuffer y TypeScript lo rechaza.
  const bytes = new Uint8Array(new ArrayBuffer(binario.length));
  for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

export function soportaPush(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window &&
    Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY)
  );
}

export async function estadoPush(): Promise<EstadoPush> {
  if (!soportaPush()) return "no-soportado";
  if (Notification.permission === "denied") return "denegado";
  const registro = await navigator.serviceWorker.getRegistration();
  if (!registro) return "inactivo";
  const sus = await registro.pushManager.getSubscription();
  return sus ? "activo" : "inactivo";
}

// Activar. Devuelve el estado al que se ha llegado, para que la pantalla
// pueda explicar qué ha pasado sin adivinarlo.
export async function activarPush(): Promise<EstadoPush> {
  if (!soportaPush()) return "no-soportado";

  // El permiso se pide AQUÍ, dentro del gesto del usuario que pulsa el botón:
  // pedirlo al cargar la página es lo que hace que la gente diga que no sin
  // leer, y un "no" no se puede deshacer desde la web.
  const permiso = await Notification.requestPermission();
  if (permiso !== "granted") return permiso === "denied" ? "denegado" : "inactivo";

  const registro = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;

  // Si ya había una suscripción se reutiliza: volver a suscribir generaría
  // otro endpoint y dejaría el anterior muerto en la base.
  const sus =
    (await registro.pushManager.getSubscription()) ??
    (await registro.pushManager.subscribe({
      // Obligatorio en todos los navegadores actuales, y además es lo
      // correcto: iOS retira la suscripción a quien manda avisos que no se
      // ven. Los nuestros siempre se ven.
      userVisibleOnly: true,
      applicationServerKey: claveAplicacion(),
    }));

  const datos = sus.toJSON();
  if (!datos.endpoint || !datos.keys?.p256dh || !datos.keys?.auth) {
    return "inactivo";
  }

  // La guarda una función `security definer` que NO recibe el id del usuario
  // (§12): al no recibirlo, no hay forma de apuntar un aparato a otra cuenta.
  const supabase = createClient();
  const { error } = await supabase.rpc("guardar_suscripcion_push", {
    p_endpoint: datos.endpoint,
    p_p256dh: datos.keys.p256dh,
    p_auth: datos.keys.auth,
  });
  if (error) {
    // Si no se ha podido guardar, no se deja la suscripción viva en el
    // navegador: diría "activo" y no llegaría nada.
    await sus.unsubscribe();
    throw new Error(error.message);
  }
  return "activo";
}

export async function desactivarPush(): Promise<EstadoPush> {
  const registro = await navigator.serviceWorker.getRegistration();
  const sus = await registro?.pushManager.getSubscription();
  if (!sus) return "inactivo";

  // Primero la base y luego el navegador: al revés, si falla la red, el
  // navegador ya no tendría la suscripción pero la base seguiría mandando
  // avisos a un endpoint muerto.
  const supabase = createClient();
  await supabase.rpc("borrar_suscripcion_push", { p_endpoint: sus.endpoint });
  await sus.unsubscribe();
  return "inactivo";
}
