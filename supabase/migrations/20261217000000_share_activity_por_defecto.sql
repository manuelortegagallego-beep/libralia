-- Una cuenta nueva nace con "compartir mi actividad" activado.
--
-- Esto NO publica nada por sí solo: con el interruptor encendido, cada alta y
-- cada lectura sigue pasando por la pantalla de confirmación ("¿quieres
-- compartirlo con tus contactos?") y solo se marca shared_to_feed = true si el
-- usuario dice que sí. Apagado, no se pregunta nunca. Así que el valor por
-- defecto decide si se pregunta, no si se comparte: el consentimiento sigue
-- siendo por evento y explícito.
--
-- Las filas que ya existen NO se tocan: cambiar el ajuste de privacidad de una
-- cuenta ya creada sin que su dueño lo pida sería otra cosa muy distinta.

alter table public.profiles alter column share_activity set default true;
