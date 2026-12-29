# pw-smoke — la batería de pruebas de extremo a extremo

Scripts de Playwright que manejan Libbook como lo haría una persona: se
registran, añaden libros, comentan, bloquean, reaccionan y comprueban que lo
que sale en pantalla es lo que debe salir. No son tests unitarios y no hay
*runner*: cada fichero es un programa de Node que termina con `OK: …` o
lanza una excepción.

Vivieron fuera del repositorio hasta el **29-12-2026**, en una carpeta
temporal, y ese día se perdió `apagar-compartir.js` y dejó trece scripts sin
arrancar. Por eso están aquí.

## Lo primero: NINGÚN SCRIPT MANDA UN CORREO

Desde el 22-12-2026 la confirmación del alta está **encendida** (CLAUDE.md
§9). Pasar por `/registro` manda un correo de verdad a una dirección
`@gmail.com` inventada, que **rebota** contra el SMTP del titular y contra
su reputación de dominio. Lanzar la batería entera serían cientos de
rebotes.

La solución es `registrar()`, en `registrar.js`: crea la cuenta con la clave
de servicio y `email_confirm: true` —lista, sin enviar nada— y después entra
**por el formulario de `/login` de verdad**, que es lo que sí hay que
probar. Lo usan 146 de los 147 ficheros.

El que falta es **`diag-registro.js`**, cuyo objeto de prueba *es* el
formulario de registro. Rellena y valida sin enviar; para enviar de verdad
hay que escribir `--enviar` a mano.

> **Si escribes un script nuevo, usa `registrar()`.** No llames al
> formulario de `/registro` ni inventes otra forma de crear la cuenta.

## Requisitos

1. **Playwright**, que desde el 29-12-2026 **sí está en `package.json`**
   como dependencia de desarrollo. Con un `npm install` del proyecto basta:

   ```sh
   npm install
   npx playwright install chromium   # solo si falta el navegador
   ```

   Hasta ese día no estaba, y los scripts solo arrancaban desde la carpeta
   temporal con enlaces hechos a mano a la copia que usa `npx`. El navegador
   se guarda en la caché del usuario, no en el repositorio.

2. **`.env.local` en la raíz del repo**, de donde los scripts leen la URL de
   Supabase y la clave de servicio. **Nunca hay una clave escrita en estos
   ficheros**, y así tiene que seguir (CLAUDE.md §4.11).

## Cómo se lanzan

```sh
node pw-smoke/smoke3.js                      # contra http://localhost:3000
BASE=https://libralia-five.vercel.app node pw-smoke/smoke3.js
node pw-smoke/run-todos.js                   # la batería entera
```

`BASE` por defecto es el servidor de desarrollo. Para producción se usa
`libralia-five.vercel.app` y no `libbook.app`, que algunas redes
corporativas bloquean.

## Corre contra producción, y eso tiene consecuencias

No hay Supabase local (hace falta Docker, y en el portátil del titular las
políticas de empresa impiden crear la máquina virtual que necesita). Así que
**cada ejecución deja cuentas de prueba en la base de producción**.

Para que se puedan borrar sin riesgo, toda cuenta que crea la batería nace
marcada con **`profiles.is_test`** (CLAUDE.md §9), y la marca la pone
`cuenta-confirmada.js` al crearla — no el código de `src/`, que no sabe ni
debe saber que las pruebas existen.

Se limpian con:

```sh
npx supabase db query --remote --yes -f scripts/limpiar-datos-de-prueba.sql
```

**Antes de lanzarlo de verdad**, cambia su `commit;` final por `rollback;`,
míralo en ensayo y comprueba los números y los avisos. Borra por la marca,
nunca por la forma del nombre.

## Estado, a 29-12-2026

**La batería lleva una semana parada y está sin validar.** De los 56
`smoke*.js` solo se ha comprobado `smoke3.js`. Mientras estuvo parada la
interfaz cambió mucho —rejilla de tres, modal de libro, botones movidos de
sitio—, así que es probable que varios afirmen cosas que ya no son ciertas:
`smoke3.js` exigía el chip «Leído» en Biblioteca, que se quitó el 28-12 al
pasar esa lista a rejilla.

Cuando uno falle, lo primero es preguntarse si el fallo es de la aplicación
o de la prueba. Si la prueba afirma una regla derogada, **se reescribe
diciendo qué decía antes, no se silencia** (CLAUDE.md, passim).

## Mapa rápido

| Fichero | Para qué |
|---|---|
| `registrar.js` | Crea la cuenta sin enviar correo y entra por `/login`. **Empieza aquí.** |
| `cuenta-confirmada.js` | La creación con clave de servicio, y la marca `is_test`. |
| `run-todos.js` | Lanza la batería entera. |
| `marcar-de-prueba.js` | Censo antes/después para marcar lo que aparezca. |
| `apagar-compartir.js` | Deja una cuenta sin `share_activity`, para probar el feed. |
| `smoke*.js` | Los 56 recorridos de extremo a extremo. |
| `diag-*`, `medir-*`, `shot-*` | Diagnóstico y capturas puntuales, no batería. |

Lo que no se puede probar aquí: que suene un teléfono (hace falta un
servicio push real y `web-push` exige `https`), la cámara de un móvil de
verdad, y la barra flotante de Safari en iOS 26.
