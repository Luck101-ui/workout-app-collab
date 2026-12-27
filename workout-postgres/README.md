# Workout en un Mac mini

El instalador levanta **la web, la API de Python y PostgreSQL 17**. La API guarda perfiles, entrenamientos y cambios sincronizados en PostgreSQL. Una instalación nueva incluye 348 ejercicios y empieza sin entrenamientos personales. Solo necesitas Docker Desktop para el arranque normal.

## Primera instalación

1. Instala [Docker Desktop para Mac](https://docs.docker.com/desktop/setup/install/mac-install/) y ábrelo. Espera a que el motor esté activo.
2. [Descarga el proyecto completo en ZIP](https://github.com/Luck101-ui/workout-app-collab/archive/refs/heads/codex/workout-postgres.zip). Descomprímelo y guarda la carpeta en una ubicación privada y permanente. Deja `workout-postgres`, `backend` y `frontend` juntas en la raíz del proyecto.
3. Abre Terminal, escribe `cd ` con un espacio al final, arrastra **la carpeta descomprimida del proyecto** a Terminal y pulsa Enter. Ejecuta este comando.

   ```sh
   sh workout-postgres/setup.sh
   ```

4. Cuando veas **Workout listo**, abre [Workout en el Mac mini](http://127.0.0.1:8517). En Finder abre `workout-postgres/private/owner-code.txt` y pega el código en **Access code**. Este primer perfil administra las demás cuentas. Guarda su código en privado.

La primera vez se descargan las imágenes y se construye la web. El instalador genera contraseñas locales, prepara la base, comprueba el catálogo y espera a que la API y la web respondan. Para comprobar la conexión, abre [el estado de la API](http://127.0.0.1:8517/api/health). Debe indicar `"ok":true` y `"storage":"postgresql"`.

Para dar acceso a otra persona, usa **Settings → Alpha testers → Add alpha tester** y entrégale únicamente su enlace privado. Si va a conectarse desde otro equipo, configura primero el acceso remoto y crea el enlace desde esa dirección HTTPS. Un enlace con `127.0.0.1` siempre apunta al propio dispositivo.

## Si ya instalaste la versión anterior

- **PostgreSQL independiente**. Conserva la instalación original. En la carpeta antigua `workout-postgres`, ejecuta `sh backup.sh` y comprueba la copia. Copia el archivo oculto `.env` y, si existe, `private/` a la nueva carpeta `workout-postgres` antes de ejecutar el instalador. En Finder puedes ver archivos ocultos con ⌘⇧. El instalador reutiliza el volumen, guarda otro respaldo antes de pasar del esquema 1 al 2 y conserva los datos. Solo debe funcionar una instalación de este proyecto Compose por Mac.
- **Servicio web con SQLite**. El puerto nuevo es 8517. El instalador deja intactos el servicio anterior y sus archivos. No transfiere cuentas, datos ni cambios pendientes automáticamente. Sigue la sección de importación si necesitas historial. Mantén el servicio anterior y sus respaldos hasta comparar los resultados.
- **Nueva descarga del mismo proyecto**. Conserva `.env`, `private/` y las copias. Repetir el instalador respeta la base y el código existente. Si falta `.env` y ya existe el volumen, el instalador se detiene para que recuperes el archivo original.

## Uso diario y respaldos

A partir de aquí, ejecuta los comandos **dentro de `workout-postgres`**. Desde la raíz entra con `cd workout-postgres`.

| Tarea | Comando |
| --- | --- |
| Comprobar que ambos servicios indican `healthy` | `docker compose ps` |
| Detener y conservar los datos | `docker compose stop` |
| Volver a iniciar | `docker compose up -d --wait` |
| Reconstruir y verificar tras actualizar el código | `sh setup.sh` |
| Respaldar toda la base | `sh backup.sh` |
| Probar una copia de confianza | `sh verify-backup.sh backups/NOMBRE.dump` |
| Reemplazar el código del propietario | `sh access.sh rotate` |

El último comando **invalida el código anterior** y guarda otro en `private/owner-code.txt`. La próxima vez que el servidor pida acceso, introduce el nuevo. No subas a GitHub ni compartas `.env`, `private/`, `backups/`, enlaces privados o exportaciones.

Los entrenamientos residen en el volumen Docker `workout-postgres_workout_pg_data`. **Eliminar el volumen o ejecutar `docker compose down -v` borra los datos**. Guarda copias periódicas fuera del Mac. Los respaldos son manuales. Para PostgreSQL usa `sh backup.sh` en lugar del botón de respaldo SQLite por perfil.

El respaldo se guarda en `backups/`. Sustituye `NOMBRE.dump` por el nombre real. La verificación restaura la copia en una base temporal, ejecuta controles y elimina solo esa base. Requiere espacio libre. Ante una incidencia, conserva el volumen y prueba primero la recuperación en una instalación aislada.

## Mantenerlo disponible

Activa el inicio de Docker Desktop al iniciar sesión. En los ajustes de Energía de macOS evita la suspensión automática y, si el equipo lo permite, activa el arranque al volver la corriente. Los dos servicios usan [reinicio automático de Docker](https://docs.docker.com/engine/containers/start-containers-automatically/) con `unless-stopped`. Después de reiniciar el Mac, comprueba que Docker haya arrancado y ambos servicios estén sanos. Puede hacer falta iniciar sesión. El servicio depende del Mac, la red y la corriente.

### Acceso privado desde otro equipo (opcional)

La configuración inicial publica la web en `127.0.0.1:8517` y PostgreSQL en `127.0.0.1:5433`. Para usar la web fuera del Mac mini puedes configurar [Tailscale Serve](https://tailscale.com/docs/reference/tailscale-cli/serve). Mantén cerrados los puertos del router y PostgreSQL fuera de Internet.

1. Conecta el Mac mini y los dispositivos autorizados a tu red privada de Tailscale. Habilita HTTPS y la herramienta de terminal de Tailscale. Comprueba con `tailscale serve status` que el puerto HTTPS elegido esté libre. Conserva las rutas del servicio anterior.
2. Para usar el puerto 8517 en esa red privada, ejecuta `tailscale serve --bg --https=8517 http://127.0.0.1:8517`. Si cambiaste el puerto web local, ajusta el destino.
3. En `.env` añade o edita `WORKOUT_ALLOWED_HOST` con el nombre y puerto de la URL que devuelve Tailscale, por ejemplo `WORKOUT_ALLOWED_HOST=mi-mac.mi-red.ts.net:8517`. Omite `https://` y la barra final. Ejecuta `sh setup.sh` y abre la URL HTTPS desde el otro dispositivo. Comprueba primero `/api/health` y luego el inicio de sesión.

Cada dirección tiene su propia caché y cola de cambios. Sincroniza antes de cambiar de dirección. La app nativa del iPhone conserva su SQLite local. Este paquete no cambia su configuración ni activa la integración privada de contabilidad de tiempo.

## Importar una copia de SQLite web (opcional)

Necesitas Python 3.9 o posterior en el Mac y **una copia independiente y consistente del esquema web 8**. Usa el respaldo del servidor web, nunca el archivo en uso, la base del iPhone ni el registro de cuentas. Si el exportador detecta un diario o WAL con datos, crea otra copia sin borrar los archivos originales.

```sh
sh backup.sh
sh import-web.sh "/ruta/copia-web.sqlite3" perfil-1 "Mi perfil"
```

Elige un identificador nuevo con letras minúsculas, números y guiones, que empiece con letra o número. `owner` está reservado. La copia se lee sin modificarla. La importación crea un perfil independiente y suspendido en una sola transacción. En **Settings → Alpha testers**, abre el perfil, pulsa **Issue access code** y después **Manage profile → Restore access**. Para este ejemplo la ruta es `/space/perfil-1/1/`. Completa la configuración y compara el historial antes de dejar de usar la base anterior.

Se incluyen ejercicios, rutinas, entrenamientos con series, planes, fases, equipo, gimnasios, pesos corporales, versiones, historial de importaciones y operaciones ya procesadas. Quedan fuera credenciales, mensajes, contactos, preferencias locales y colas pendientes. El SQL temporal se elimina al salir.

## Diagnóstico

- Si un puerto está ocupado, elige otro libre en `.env` mediante `WORKOUT_WEB_PORT` o `WORKOUT_PG_PORT` y repite `sh setup.sh`. Usa la dirección que imprima el instalador.
- Si falla el arranque, revisa en privado `docker compose logs --tail 50 postgres api`. No cambies las contraseñas en `.env` para una base ya inicializada. Hacerlo no modifica las credenciales almacenadas.
- Si el código del propietario se perdió, utiliza la rotación local indicada arriba. Si necesitas volver al servicio anterior, detén esta instalación sin eliminar su volumen. Los cambios nuevos de PostgreSQL no se copian a SQLite.

## Referencia para desarrollo

La [API Python](../backend/server.py) se inicia con `--postgres` y usa [psycopg](../backend/postgres.py) con el rol limitado `workout_app`. El rol `workout_owner` se reserva para administración. El [esquema inicial](sql/01-schema.sql) guarda los registros en JSONB. La [migración 2](sql/04-backend.sql) añade vistas por perfil y generación. Las escrituras validan versiones y registran cada operación en la misma transacción para admitir reintentos. Sin `--postgres`, el servidor de desarrollo conserva SQLite.

Para las [pruebas de integración](../tests/test_postgres.py), usa un servidor de pruebas aislado con el esquema 2, el catálogo, permisos equivalentes y **sin cuentas**. Configura las variables de libpq `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD` y `PGDATABASE` para una base desechable cuyo nombre empiece por `workout_test_`. Con las dependencias de `requirements.txt` instaladas, desde la raíz ejecuta `WORKOUT_TEST_PG=1 PYTHONPATH=.:backend:tests python3 -B -m unittest -v test_postgres`. Las pruebas dejan datos sintéticos en esa base. Nunca uses la base de servicio.
