import { NextResponse } from "next/server";
// Importacion con nombre y no por defecto: web-push es CommonJS y Turbopack
// no le inventa un export default -- el build falla con "Export default
// doesn't exist in target module".
import { setVapidDetails, sendNotification } from "web-push";
import { createClient } from "@supabase/supabase-js";
import {
  describeNotificacion,
  enlaceNotificacion,
  type Notificacion,
} from "@/lib/notificaciones";

// El envío de un aviso push (21-12-2026, CLAUDE.md §4.15).
//
// QUIÉN LLAMA AQUÍ: el trigger `notifications_avisar_push`, por pg_net, en
// cuanto se escribe una fila en `notifications` de las cuatro clases que
// suenan. La app NO llama: si lo hiciera desde las acciones de servidor
// habría que acordarse en cada camino nuevo, que es justo lo que §4.15 evita
// colgando las notificaciones de triggers.
//
// EL CUERPO SOLO TRAE UN ID. El texto se compone aquí, leyendo la fila otra
// vez; así ni los nombres ni los títulos viajan en esa llamada, y si la fila
// se borró entre medias no se manda nada.
//
// SE LEE CON LA CLAVE DE SERVICIO, y hay que entender por qué es seguro: no
// hay sesión detrás de un trigger, así que no hay `auth.uid()` con el que
// aplicar RLS. Lo que se lee se manda EXCLUSIVAMENTE al dueño de esa
// notificación (`user_id`), a nadie más, y la fila ya nació con las reglas
// de bloqueo y visibilidad aplicadas (§4.15). Esta ruta no decide quién ve
// qué: solo toca el timbre de algo que ya se decidió en la base.
//
// NO VIAJA EL CONTENIDO. Ni el texto del mensaje ni el del comentario. El
// aviso dice quién y dónde, porque se lee en la pantalla de bloqueo sin
// desbloquear el teléfono (§4.9).

// Sin `runtime` ni `dynamic`: este proyecto tiene cacheComponents activado y
// Next rechaza esas dos claves de configuracion de segmento. No hacen falta:
// un route handler corre en Node por defecto, y un POST no se prerenderiza.

type Cuerpo = { notification_id?: string };

export async function POST(peticion: Request) {
  const secreto = process.env.PUSH_SECRET;
  const clavePublica = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const clavePrivada = process.env.VAPID_PRIVATE_KEY;
  const sujeto = process.env.VAPID_SUBJECT ?? "mailto:info@libbook.es";

  // Sin configurar no se hace nada, y se dice que no está disponible en vez
  // de reventar: el trigger ya existe antes de que las claves estén puestas.
  if (!secreto || !clavePublica || !clavePrivada) {
    return NextResponse.json({ error: "push sin configurar" }, { status: 503 });
  }

  // Comparación de longitud fija para no filtrar el secreto por el tiempo de
  // respuesta. Es barato y aquí llega cualquiera que encuentre la URL.
  const enviado = peticion.headers.get("x-push-secret") ?? "";
  if (!sonIguales(enviado, secreto)) {
    return NextResponse.json({ error: "no" }, { status: 401 });
  }

  let cuerpo: Cuerpo;
  try {
    cuerpo = (await peticion.json()) as Cuerpo;
  } catch {
    return NextResponse.json({ error: "cuerpo ilegible" }, { status: 400 });
  }
  const id = cuerpo.notification_id;
  if (!id) return NextResponse.json({ error: "falta notification_id" }, { status: 400 });

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );

  const { data: fila } = await admin
    .from("notifications")
    .select(
      `id, kind, created_at, read_at, reaction_kind, alta_id, lectura_id, user_id,
       actor:profiles!notifications_actor_id_fkey ( username, display_name, avatar_url ),
       work:works ( id, original_title, title_es )`
    )
    .eq("id", id)
    .maybeSingle();

  if (!fila) return NextResponse.json({ ok: true, enviados: 0, motivo: "sin fila" });

  const n = normalizar(fila);
  const frase = describeNotificacion(n);
  // La misma frase que se lee dentro de la aplicación, montada en una línea.
  // Reusarla es lo que impide que el aviso del móvil y el de la pantalla
  // acaben diciendo cosas distintas.
  const cuerpoAviso = `${frase.antes}${frase.nombre}${frase.despues}`.trim();
  const url = enlaceNotificacion(n) ?? "/actividad?tab=avisos";

  const { data: suscripciones } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", (fila as { user_id: string }).user_id);

  if (!suscripciones?.length) {
    return NextResponse.json({ ok: true, enviados: 0, motivo: "sin aparatos" });
  }

  setVapidDetails(sujeto, clavePublica, clavePrivada);

  const carga = JSON.stringify({
    titulo: "Libbook",
    cuerpo: cuerpoAviso,
    url,
    // Agrupa por quién y de qué va, así que diez mensajes de la misma persona
    // dejan UN aviso en el móvil. Es la misma idea que el índice único de
    // `notifications` (§4.15).
    tag: `${n.kind}:${n.actor?.username ?? "x"}`,
  });

  const entregadas: string[] = [];
  const caducadas: string[] = [];

  await Promise.all(
    suscripciones.map(async (s) => {
      try {
        await sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          carga
        );
        entregadas.push(s.id);
      } catch (e) {
        // 404 y 410 significan que ese navegador ya no existe o retiró el
        // permiso. Se borra: guardarla solo haría fallar todos los envíos
        // siguientes.
        const codigo = (e as { statusCode?: number }).statusCode;
        if (codigo === 404 || codigo === 410) caducadas.push(s.id);
      }
    })
  );

  if (caducadas.length) {
    await admin.from("push_subscriptions").delete().in("id", caducadas);
  }
  // Solo las que de verdad entregaron. Marcarlas todas por el usuario diria
  // que un aparato sigue vivo cuando acaba de fallar, y `last_ok_at` esta
  // justo para lo contrario: saber cual lleva tiempo sin contestar.
  if (entregadas.length) {
    await admin
      .from("push_subscriptions")
      .update({ last_ok_at: new Date().toISOString() })
      .in("id", entregadas);
  }

  return NextResponse.json({
    ok: true,
    enviados: entregadas.length,
    caducadas: caducadas.length,
  });
}

function sonIguales(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let distinto = 0;
  for (let i = 0; i < a.length; i += 1) distinto |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return distinto === 0;
}

// PostgREST devuelve los joins como objeto o como lista de uno segun el caso.
function normalizar(fila: Record<string, unknown>): Notificacion {
  const uno = <T,>(v: unknown): T | null =>
    Array.isArray(v) ? ((v[0] as T) ?? null) : ((v as T) ?? null);
  return {
    ...(fila as unknown as Notificacion),
    actor: uno(fila.actor),
    work: uno(fila.work),
  };
}
