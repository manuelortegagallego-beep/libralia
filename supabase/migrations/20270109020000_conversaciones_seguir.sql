-- =====================================================================
-- CORRECCIÓN DEL MISMO 31-12-2026: la última política que seguía
-- preguntando por `contacts`.
--
-- `conversations_insert` llamaba a `private.are_contacts` DIRECTAMENTE, no
-- a través de los dos helpers (`conversacion_mia`,
-- `puedo_escribir_conversacion`) que sí se repuntaron a `follows` en
-- 20270109010000. Como `contacts` se queda inerte pero con los datos de
-- ayer, el efecto era doble y los dos lados estaban mal:
--
--   * dos personas que se siguen mutuamente NO podían abrir una
--     conversación, porque nunca fueron contactos;
--   * dos que fueron contactos y hoy no se siguen SÍ podían abrirla.
--
-- LO CAZÓ LA SUITE pgTAP, no el repaso del código: el caso 111 daba 42501
-- y arrastraba al 113. Después se barrió el esquema vivo entero
-- —`pg_policies`, `pg_proc`, `pg_views`— buscando `are_contacts`, y esta
-- era la ÚNICA que quedaba. Es exactamente el riesgo que quedó anotado al
-- dejar `contacts` viva: lo que siga leyéndola dice la verdad de ayer.
--
-- LA REGLA NO CAMBIA: para escribirse hay que seguirse LOS DOS (§4.20), y
-- por eso `nos_seguimos` y no `me_sigue`. Lo único que cambia es dónde se
-- mira. `is_blocked_between` se conserva explícito aunque `me_sigue` ya lo
-- mire: una política que dice en su propio texto que un bloqueo la cierra
-- se lee sola, y la comprobación de más no cuesta nada.
-- =====================================================================

drop policy conversations_insert on public.conversations;

create policy conversations_insert on public.conversations for insert to authenticated
  with check ((select auth.uid()) in (user_a, user_b)
              and not private.is_blocked_between(user_a, user_b)
              and private.nos_seguimos(user_a, user_b));
