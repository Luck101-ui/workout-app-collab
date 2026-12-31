# Workout en un Mac mini

El instalador levanta **la web, la API de Python y PostgreSQL 17**. La API guarda perfiles, entrenamientos y cambios sincronizados en PostgreSQL. Una instalación nueva incluye 356 ejercicios y empieza sin entrenamientos personales. Solo necesitas Docker Desktop para el arranque normal.

## Primera instalación

1. Instala [Docker Desktop para Mac](https://docs.docker.com/desktop/setup/install/mac-install/) y ábrelo. Espera a que el motor esté activo.
2. [Descarga el proyecto completo en ZIP](https://github.com/Luck101-ui/workout-app-collab/archive/refs/tags/v434.zip). Descomprímelo y guarda la carpeta en una ubicación privada y permanente. Deja `workout-postgres`, `backend` y `frontend` juntas en la raíz del proyecto.
3. Abre Terminal, escribe `cd ` con un espacio al final, arrastra **la carpeta descomprimida del proyecto** a Terminal y pulsa Enter. Ejecuta este comando.

   ```sh
   sh workout-postgres/setup.sh
   ```

4. Cuando veas **Workout listo**, abre [Workout en el Mac mini](http://127.0.0.1:8517). En Finder abre `workout-postgres/private/owner-code.txt` y pega el código en **Access code**. Este primer perfil administra las demás cuentas. Guarda su código en privado.

La primera vez se descargan las imágenes y se construye la web. El instalador genera contraseñas locales, prepara la base, comprueba el catálogo y espera a que la API y la web respondan. Para comprobar la conexión, abre [el estado de la API](http://127.0.0.1:8517/api/health). Debe indicar `"ok":true`, `"storage":"postgresql"` y `"storage_version":4`.

Para dar acceso a otra persona, usa **Settings → Alpha testers → Add alpha tester** y entrégale por un canal privado el enlace y el código de su propia cuenta. Si va a conectarse desde otro equipo, configura primero el acceso remoto y crea el enlace desde esa dirección HTTPS. Un enlace con `127.0.0.1` siempre apunta al propio dispositivo.

## Si ya instalaste la versión anterior

- **PostgreSQL de una versión anterior**. Conserva la instalación original. En la carpeta antigua `workout-postgres`, ejecuta `sh backup.sh` y comprueba la copia con `sh verify-backup.sh backups/NOMBRE.dump`. Si ya usas el servicio de copias, detenlo con `docker compose stop backups` antes de cambiar de carpeta y conserva también `backups/`. Copia el archivo oculto `.env` y, si existe, `private/` a la nueva carpeta `workout-postgres` antes de ejecutar el instalador. En Finder puedes ver archivos ocultos con ⌘⇧. El instalador reutiliza el volumen, guarda otro respaldo antes de actualizar los esquemas 1, 2 o 3 al 4 y conserva los datos. Solo debe funcionar una instalación de este proyecto Compose por Mac.
- **Servicio web con SQLite**. El puerto nuevo es 8517. El instalador deja intactos el servicio anterior y sus archivos. No transfiere cuentas, datos ni cambios pendientes automáticamente. Sigue la sección de importación si necesitas historial. Mantén el servicio anterior y sus respaldos hasta comparar los resultados.
- **Nueva descarga del mismo proyecto**. Conserva `.env`, `private/` y las copias. Repetir el instalador respeta la base y el código existente. Si falta `.env` y ya existe el volumen, el instalador se detiene para que recuperes el archivo original.

## Dispositivos y sesiones

En la v434 abre **Settings → Devices & sessions** en tu perfil personal de PostgreSQL. En el iPhone necesitas la app actualizada, una cuenta vinculada y la sincronización activa. Las demos y las sesiones de la web privada con SQLite quedan fuera. Esta descarga corresponde al servidor PostgreSQL y su app. Si también usas la web privada v433 conectada a Social, conserva su instalación, su dirección y la configuración de enlace entre los servicios. Cada perfil de navegador y cada instalación de la app tiene su propia sesión. Safari y la app del mismo teléfono pueden aparecer por separado.

- **Refresh** actualiza la lista. **This device** identifica la sesión actual. El sufijo corto distingue dos equipos con el mismo nombre. **Rename** cambia su etiqueta para esta cuenta.
- **Recent** indica que el servidor recibió una petición en los dos minutos anteriores a la consulta. **Inactive** significa que pasó más tiempo. Ambas sesiones conservan acceso. **Last sync** muestra la última sincronización completada que el cliente pudo comunicar. **Not reported** indica que falta un informe. Para ver si quedan cambios pendientes, revisa **Sync center** en ese equipo.
- Para desconectar un equipo perdido, verifica el nombre y la fecha, pulsa **End session** y confirma. El servidor rechazará las siguientes peticiones de esa sesión. Las demás seguirán abiertas. Para salir de este equipo, guarda y sincroniza los cambios antes de elegir **Sign out**.
- Cerrar una sesión conserva los datos locales, incluidos los cambios pendientes. Para volver a sincronizar, inicia sesión en la misma cuenta y dirección. En la app nativa usa **Connect account** o **Reconnect account**. Evita desinstalar, borrar la caché o repetir la importación.
- Los clientes antiguos con el código privado siguen funcionando y aparecen cuando se actualizan y conectan. Quien conozca ese código puede iniciar otra sesión. Si se ha expuesto, solicita un código nuevo al administrador. Para el propietario ejecuta `sh access.sh rotate` desde `workout-postgres`. El cambio de código y la suspensión cierran todas las sesiones de esa cuenta.
- Para conectar otro dispositivo como administrador, genera un enlace personal desde tu propio perfil web. Sirve una vez durante diez minutos. Otro enlace desde esa sesión reemplaza al anterior. Para dar acceso a otra persona, crea una cuenta independiente.

Las copias manuales y automáticas creadas con esta versión conservan la estructura de las tablas de acceso y omiten sus sesiones y enlaces temporales. Después de restaurar una copia completa hay que iniciar sesión de nuevo. Antes de reabrir el servicio, revisa las cuentas y los códigos que hayan cambiado desde la fecha de la copia.

## Panel de administración del servidor

Con la web actualizada, entra en tu propio perfil y abre **Settings → Server admin**. El panel consulta PostgreSQL al abrirse y al pulsar **Refresh**. Revisa la hora de la consulta y las fechas de **Server backup** y **Encrypted copy**. Si una copia falló o está atrasada, sigue la [guía de protección](PROTECCION.md). Cuando dejas la app en segundo plano o pierdes la conexión, vuelve a pulsar **Refresh** para consultar los datos.

- El propietario ve todas las cuentas y el tamaño de la base completa. Los desarrolladores ven los totales de las cuentas de miembros y demos que administran. Los perfiles de miembro, las demos y el servidor local SQLite carecen de acceso.
- En **Account storage**, busca por nombre, filtra por acceso o cambios pendientes y ordena por uso, entrenamientos o nombre. Toca una cuenta para ver el desglose. **Reported pending** corresponde al último informe que envió un dispositivo. **Not reported** significa que falta ese dato. Para comprobar la cola actual, abre **Sync center** en el dispositivo.
- **Workouts** cuenta las sesiones completadas de la versión actual de cada perfil. **Tracked data** estima los bytes de entrenamientos e importaciones, sincronización y actividad, contenido social y perfil. Incluye ejercicios iniciales y datos que PostgreSQL conserva de versiones anteriores de las demos. Se mide con `pg_column_size` sobre los campos principales. Sirve para comparar cuentas.
- **Database size** usa `pg_database_size` e incluye también índices, tablas compartidas y espacio reservado. Por eso puede ser mayor que la suma por cuenta. Las dos cifras excluyen los archivos de respaldo. Comprueba por separado el espacio libre del Mac.
- En la web, **Manage access** lleva a las herramientas existentes de **Alpha testers** y **Demo profiles**. En el iPhone actualizado, el panel es de consulta y aparece tras sincronizar correctamente el perfil personal vinculado a una cuenta administradora. Mantén la sincronización activa. Usa la web del Mac para administrar cuentas sin vincular un teléfono.

La consulta `GET /api/server-admin` comprueba los permisos en el servidor. La respuesta incluye nombres, métricas y estados. Omite notas de entrenamiento, mensajes y códigos de acceso. La consulta no modifica cuentas, entrenamientos ni copias. La v420 conserva el esquema 3 de PostgreSQL y no requiere volver a importar el historial.

## Uso diario y respaldos

A partir de aquí, ejecuta los comandos **dentro de `workout-postgres`**. Desde la raíz entra con `cd workout-postgres`.

| Tarea | Comando |
| --- | --- |
| Comprobar que los tres servicios indican `healthy` | `docker compose ps` |
| Detener y conservar los datos | `docker compose stop` |
| Volver a iniciar | `docker compose up -d --wait` |
| Reconstruir y verificar tras actualizar el código | `sh setup.sh` |
| Respaldar toda la base | `sh backup.sh` |
| Probar una copia de confianza | `sh verify-backup.sh backups/NOMBRE.dump` |
| Reemplazar el código del propietario | `sh access.sh rotate` |

El último comando **invalida el código anterior** y guarda otro en `private/owner-code.txt`. La próxima vez que el servidor pida acceso, introduce el nuevo. No subas a GitHub ni compartas `.env`, `private/`, `backups/`, enlaces privados o exportaciones.

Los entrenamientos residen en el volumen Docker `workout-postgres_workout_pg_data`. **Eliminar el volumen o ejecutar `docker compose down -v` borra los datos**. Guarda copias periódicas fuera del Mac. Puedes seguir usando `sh backup.sh` para guardar una copia manual adicional, por ejemplo antes de una actualización.

El respaldo se guarda en `backups/`. Sustituye `NOMBRE.dump` por el nombre real. La verificación restaura la copia en una base temporal, ejecuta controles y elimina solo esa base. Requiere espacio libre. Ante una incidencia, conserva el volumen y prueba primero la recuperación en una instalación aislada.

## Copias automáticas del servidor

Tras ejecutar `sh setup.sh`, `backups` comprueba el estado cada 15 minutos. Crea la primera copia al arrancar y una por día UTC a partir de medianoche. Si el Mac estaba apagado, crea la del día en curso al arrancar. No reconstruye días pasados. Al repetir el instalador el mismo día, comprueba la copia existente. La cuenta `workout_backup` tiene acceso de lectura a las tablas y secuencias de Workout. Su contraseña se guarda en `private/backup-password`.

- Cada carpeta `backups/automatic/daily-…/` contiene `workout.dump` y `workout.sha256`. El servicio lee el archivo entero con `pg_restore` y verifica el SHA-256 antes de publicar la carpeta. Elimina las copias automáticas antiguas tras guardar la nueva y conserva los últimos 14 días con copias. No borra respaldos manuales. Conserva por separado archivos dañados para su revisión.
- La copia incluye las cuentas y los hashes de sus códigos de acceso, el historial sincronizado, los grupos y las publicaciones. No incluye cambios que aún estén solo en el móvil, archivos de configuración ni las contraseñas del servidor. El dump contiene datos privados y **no está cifrado**. Mantén el disco protegido y copia periódicamente una carpeta completa a un almacenamiento cifrado fuera del Mac. Guarda `.env` y `private/` por separado.
- Comprueba el estado con `docker compose ps`. Si el respaldo falla, se reintenta en 15 minutos. Un fallo registrado, una copia ausente o con más de 26 horas hace que el servicio pierda su estado saludable. Revisa `docker compose logs --tail 30 backups`, el espacio libre y que `WORKOUT_FILES_USER` en `.env` coincida con el resultado de `echo "$(id -u):$(id -g)"` del usuario que instaló el servidor. La app muestra avisos durante la sincronización. Los [avisos externos](PROTECCION.md) requieren activación independiente.

Para comprobar el último archivo y restaurarlo en una **base temporal**, ejecuta desde `workout-postgres` estos dos comandos, en orden. Solo continúa si el primero tiene éxito.

```sh
copia=$(docker compose exec -T backups python3 -B /opt/automatic_backup.py check)
sh verify-backup.sh "backups/automatic/$copia"
```

La comprobación no sustituye la base en uso. Requiere espacio libre y los roles que crea el instalador. Tras una pérdida completa, prepara una instancia aislada con el mismo esquema y los roles, restaura allí, compara los datos y revisa cambios posteriores antes de cambiar el servicio. No restaures toda la base para recuperar un solo entrenamiento.

## Centro de sincronización y protección de datos

Para actualizar a **v434**, sigue los pasos de [actualización](#si-ya-instalaste-la-versión-anterior) y ejecuta `sh workout-postgres/setup.sh` desde la raíz de la nueva descarga. Se reconstruyen la API y el servicio de copias. El instalador actualiza PostgreSQL al esquema 4. SQLite y la identidad de sincronización se conservan. En la web pulsa **Update App**. Para la app nativa hay que actualizar también el paquete iOS sobre la instalación que ya tiene los entrenamientos. Exporta una copia antes y conserva la app instalada.

Entra en **Settings → Data & sync → Sync center** con tu perfil. Los contadores incluyen los entrenamientos terminados. Excluyen el activo y los eliminados. Una raya indica que falta el dato del servidor. La fecha de la última sincronización correcta empieza a registrarse con esta versión y usa la hora local del dispositivo.

- **Check integrity** comprueba que los identificadores locales sean únicos. En la app nativa revisa además la integridad de SQLite y sus claves foráneas. Con el servidor conectado compara identificadores y versiones del historial terminado de ese perfil. La consulta es de solo lectura. La v419 también compara el orden y los identificadores de ejercicios y series, su tipo, si se completaron, los pesos, repeticiones, tiempos y distancias. Con un servidor anterior, la app indica que solo ha comprobado identificadores y versiones. Los conflictos se resuelven por separado. También puedes comprobar el dispositivo con la sincronización desactivada.
- **Sync Now** intercambia los cambios pendientes. Si hay diferencias o conflictos, usa **Export Backup** antes de continuar. Comprueba el perfil, la conexión y los registros afectados antes de elegir una versión. Los cambios pendientes solo están en el dispositivo.
- **Server backup** indica el estado del archivo automático de todo el servidor y la fecha de la copia, en la zona horaria del dispositivo. **Verified** confirma que se verificó el archivo. Los cambios posteriores pueden quedar fuera. Para probar una restauración completa sigue los pasos de la sección anterior.
- Si aparece **Unknown**, revisa que el servicio esté funcionando y que se haya actualizado el servidor. **Overdue** indica una copia de al menos 26 horas. Ante un fallo, exporta una copia aparte y revisa `docker compose logs --tail 30 backups` en `workout-postgres`.

El servicio de copias vuelve a verificar la suma cada 15 minutos y publica un informe mínimo en `backups/status/backup.json`. La API solo monta ese directorio en modo lectura. No tiene acceso a los archivos de respaldo. A partir de 45 minutos sin un informe nuevo, el estado pasa a desconocido. `GET /api/sync-status` usa los controles de acceso del perfil y devuelve el tipo de almacenamiento, estado, identificadores y versiones de sus entrenamientos terminados y el estado de las copias. Solo al pedir una revisión detallada con `X-Workout-Integrity: sets-v1` incluye los valores que compara la app. Las notas, los nombres y las rutas del servidor quedan fuera del informe. La app sigue funcionando con servidores anteriores. Actualiza el servidor para habilitar el informe completo.

## Protección avanzada y alertas

Si las mediciones de un entrenamiento terminado difieren a igualdad de identificador y versión, la sincronización automática conserva la copia del dispositivo y avisa en la app. El centro muestra hasta dos ejemplos. Exporta una copia antes de editar y comprueba ambas versiones en los dispositivos originales. Las notas y los nombres quedan fuera de la comparación.

El [manual de protección del Mac mini](PROTECCION.md) explica cómo activar cada opción por separado, probar la recuperación y detener los avisos. Las tareas se ejecutan bajo la cuenta del instalador con la sesión iniciada.

- **Encrypted copy** muestra el resultado de la segunda copia cifrada con age en un volumen externo. **Not set up** indica que falta configurarla. Las copias automáticas locales se conservan sin cifrar.
- **Avisos externos**. Un monitor opcional puede avisar de fallos de la API, PostgreSQL o las copias, incluso si el Mac deja de responder. Sin configuración adicional, los avisos se muestran en la aplicación al sincronizar.

## Revisar conflictos y duplicados

Actualiza el servidor y la web. Si utilizas la app nativa, actualízala también sobre la instalación existente. La v421 mantiene los esquemas de almacenamiento y el vínculo de la cuenta. Conserva tu copia exportada. Si la primera transferencia ya estaba en curso, pulsa **Sync Now** para continuar sin importar todo de nuevo.

En el perfil que tiene los entrenamientos, abre **Settings → Data & sync → Sync center → Review workouts**. También puedes tocar el aviso de sincronización para entrar en **Data & sync**. Cierra el editor del entrenamiento antes de confirmar una decisión.

1. **Dos versiones del mismo entrenamiento.** Compara el dispositivo y el servidor. Para dos versiones completadas con ejercicios y series compatibles, elige qué lado conservar en cada diferencia. Las entradas que solo aparecen en un lado se incluyen por defecto. Elige **Absent** para excluir una serie. Pulsa **Preview merge** y revisa el resultado completo. También puedes elegir una versión entera con **Keep device** o **Keep server**. Si cambiaron el orden o las referencias y la app no puede emparejarlos, solo ofrece versiones enteras.
2. **Dos entrenamientos con identificadores distintos.** La app sugiere comprobar horarios idénticos y también sesiones que empiezan y terminan con hasta dos minutos de diferencia y tienen los mismos ejercicios en el mismo orden. Puedes conservar las dos con **Keep both** o mover una a **Deleted workouts**. En una primera transferencia solo puedes archivar la copia del dispositivo. Revisa especialmente las sesiones realizadas en paralelo. Archivar cambia los totales y puede modificar el progreso de los retos.
3. **Antes de guardar.** Vuelve atrás para corregir la selección o pulsa **Confirm**. Si la cuenta está vinculada, archivar requiere conexión para comprobar la otra copia. En el iPhone sin vincular puedes revisar duplicados locales sin conexión. Si se corta la red, recupera la conexión, pulsa **Sync Now** y comprueba que la cola se vacíe.
4. **Deshacer.** En **Decision history**, abre la decisión y utiliza **Undo decision** o elige cuál de las dos versiones anteriores a la fusión quieres restaurar. Se comprueba la versión antes de guardar el cambio. Si hay cambios posteriores o una sincronización pendiente, la app puede bloquear la restauración. Exporta una copia antes de seguir. En un duplicado con horarios idénticos, utiliza la decisión guardada para deshacer el archivado.

El historial muestra decisiones de entrenamiento entre los últimos 20 registros de recuperación de ese perfil y dispositivo. Las dos versiones se guardan en la misma transacción local que la decisión. El panel de administración no recibe estas copias. **Check integrity** sigue siendo de solo lectura. Si avisa de diferencias de series, sincroniza antes de abrir la revisión. Los avisos de posibles duplicados se revisan de forma manual.

## Recuperar un entrenamiento

Abre **History → Deleted workouts** o **Settings → Data & sync → Deleted workouts** en la cuenta correcta. Comprueba la fecha, las notas y las series, y pulsa **Restore to History**. Se mantiene el identificador original. Las versiones anteriores guardaban juntas sesiones eliminadas y canceladas con hora de fin. Verifica que querías dar por terminada esa sesión. Al recuperarla pueden cambiar las estadísticas y los retos en los que participas.

Puedes recuperar una sesión sin conexión si el registro está en el dispositivo. Después vuelve a conectarte y deja que termine la sincronización. La recuperación no tiene el límite de 14 copias del servidor. Funciona mientras exista el registro descartado. Si hay otra sesión completada con idéntico inicio y fin, revisa el historial antes de continuar. Una importación CSV anulada se gestiona en **Import data**.

## Mantenerlo disponible

Activa el inicio de Docker Desktop al iniciar sesión. En los ajustes de Energía de macOS evita la suspensión automática y, si el equipo lo permite, activa el arranque al volver la corriente. Los tres servicios usan [reinicio automático de Docker](https://docs.docker.com/engine/containers/start-containers-automatically/) con `unless-stopped`. Después de reiniciar el Mac, comprueba que Docker haya arrancado y los tres servicios estén sanos. Puede hacer falta iniciar sesión. El servicio depende del Mac, la red y la corriente.

### Acceso privado desde otro equipo (opcional)

La configuración inicial publica la web en `127.0.0.1:8517` y PostgreSQL en `127.0.0.1:5433`. Para usar la web fuera del Mac mini puedes configurar [Tailscale Serve](https://tailscale.com/docs/reference/tailscale-cli/serve). Mantén cerrados los puertos del router y PostgreSQL fuera de Internet.

1. Conecta el Mac mini y los dispositivos autorizados a tu red privada de Tailscale. Habilita HTTPS y la herramienta de terminal de Tailscale. Comprueba con `tailscale serve status` que el puerto HTTPS elegido esté libre. Conserva las rutas del servicio anterior.
2. Para usar el puerto 8517 en esa red privada, ejecuta `tailscale serve --bg --https=8517 http://127.0.0.1:8517`. Si cambiaste el puerto web local, ajusta el destino.
3. En `.env` añade o edita `WORKOUT_ALLOWED_HOST` con el nombre y puerto de la URL que devuelve Tailscale, por ejemplo `WORKOUT_ALLOWED_HOST=mi-mac.mi-red.ts.net:8517`. Omite `https://` y la barra final. Ejecuta `sh setup.sh` y abre la URL HTTPS desde el otro dispositivo. Comprueba primero `/api/health` y luego el inicio de sesión.

Cada dirección tiene su propia caché y cola de cambios. Sincroniza antes de cambiar de dirección. La app nativa conserva su SQLite local. El servidor Docker no activa la integración privada de contabilidad de tiempo.

## Conectar el iPhone con historial

1. En la app instalada exporta **Settings → Data & sync → Export Backup**. Guarda también **Groups & goals backup** si lo usas. Anota el número de entrenamientos y comprueba las fechas del primero y del último. Conserva una copia verificable de los datos del dispositivo, incluidas las operaciones pendientes. No borres ni reinstales la app.
2. Instala una actualización firmada del mismo proyecto sobre la app actual. La web del Mac mini por sí sola no actualiza la app ni puede leer su SQLite. Para preparar el código en un Mac con Xcode, clona el proyecto con Git conservando sus enlaces internos y sigue la [guía nativa](../native/README.md). Mantén el mismo equipo de firma y bundle ID, con un número de compilación nuevo.
3. Con Tailscale conectado, abre en Safari la invitación HTTPS personal y completa la configuración si es una cuenta nueva. Guarda el enlace original en privado. Cada persona debe tener su propia cuenta. El propietario puede usar su dirección HTTPS y su código.
4. En la **app nativa**, abre **Settings → Data & sync**, activa **Sync · Pro** y pulsa **Connect account**. Pega la invitación completa, incluido el fragmento de acceso, o la dirección HTTPS de tu perfil y tu código. Verifica el servidor y el perfil antes de confirmar. La app guarda la credencial en el llavero del iPhone. Cada base personal queda vinculada a un solo perfil del servidor. Los perfiles de demostración permanecen locales.
5. Mantén la app abierta hasta que no queden cambios pendientes. Si se interrumpe la red, vuelve a abrirla y pulsa **Sync Now**. La app también reintenta al guardar, al recuperar conexión o al volver al primer plano. Compara el historial, las series de varias sesiones y sus fechas en el móvil y en la web del mismo perfil. Si ya había entrenamientos en el servidor, comprueba la unión de ambos historiales.
6. La primera conexión guarda una copia local previa que puedes exportar con **Export pre-sync backup**. Si la transferencia se detiene por un conflicto o posible duplicado, abre [Review workouts](#revisar-conflictos-y-duplicados). Las operaciones ya confirmadas se conservan. Reanuda la sincronización tras revisar las copias. No uses el importador web de SQLite con el archivo del iPhone.

## Social

El historial sincronizado es privado de cara a otros usuarios. Para compartir un entrenamiento, selecciona su audiencia o configura el envío de entrenamientos futuros. Elige **Only me** al terminar para mantenerlo privado. Intercambia códigos de actividad en ambos sentidos para aparecer como amigos mutuos. Solo los miembros activos acceden al grupo. Los administradores pueden incorporar amigos y gestionar permisos.

Las publicaciones, encuestas, votos, reacciones, comentarios, objetivos de grupo, progreso y retos se guardan en el servidor. Los retos requieren inscripción. Los entrenamientos en pareja se publican cuando los dos lo autorizan. Se necesita conexión para las acciones de grupo. Las audiencias elegidas al terminar sin red esperan a que se sincronice el entrenamiento. Los grupos locales antiguos, perfiles de prueba y metas personales se conservan en el dispositivo y no se publican automáticamente. Los mensajes y archivos compartidos también ocupan espacio en los respaldos del servidor.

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

La [API Python](../backend/server.py) se inicia con `--postgres` y usa [psycopg](../backend/postgres.py) con el rol limitado `workout_app`. El rol `workout_owner` se reserva para administración. El [esquema inicial](sql/01-schema.sql) guarda los registros en JSONB. La [migración 2](sql/04-backend.sql) añade vistas por perfil y generación. La [migración 3](sql/05-sync-social.sql) asigna la identidad de sincronización y añade las tablas de Social. La [migración 4](sql/07-device-sessions.sql) añade sesiones por dispositivo y enlaces de uso único. La imagen incluye Node 24 para ejecutar las mismas reglas de grupos y retos que la app. Las escrituras validan versiones y registran cada operación en la misma transacción para admitir reintentos. Sin `--postgres`, el servidor de desarrollo conserva SQLite.

Para las [pruebas de integración](../tests/test_postgres.py), prepara el cliente con `npm ci && npm run build` y usa un servidor de pruebas aislado con el esquema 4, el catálogo, permisos equivalentes y **sin cuentas**. Configura las variables de libpq `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD` y `PGDATABASE` para una base desechable cuyo nombre empiece por `workout_test_`. Con las dependencias de `requirements.txt` instaladas, desde la raíz ejecuta `WORKOUT_TEST_PG=1 PYTHONPATH=.:backend:tests python3 -B -m unittest -v test_postgres`. Para incluir la prueba entre servicios, apunta `WORKOUT_PRIVATE_TEST_SOURCE` a una copia del código fuente de la web privada v433. Las pruebas dejan datos sintéticos en esa base. Nunca uses la base de servicio.


## Shared Social for the private web app

The private web service calls the PostgreSQL API on loopback. Set WORKOUT_SOCIAL_BRIDGE_SECRET_FILE on the API to a read-only file shared with the private service. The private service reads Accounts/social-bridge.token. PostgreSQL accepts Social, invitations and account-access updates on this channel. Personal workout storage stays on the service where the person logs in.

Run `setup.sh` for new installations and upgrades. It applies `sql/06-social-bridge.sql` before `sql/07-device-sessions.sql` and updates the backup role. Verify a separate backup before upgrading and check both services afterwards. Earlier clients can still use their account codes. Keep any private bridge configuration outside source control.

New profiles get a private-to-hosted identity mapping after setup. To retain an existing hosted identity, the owner can pair the exact private profile from the new account invitation before its first Social connection. Run python /app/workout-postgres/link-social-profile.py --private-space ID --generation N inside the API container. The hosted account holder supplies the existing hosted sign-in code at the hidden prompt. A conflicting mapping stops the operation. Friend invitations carry their own short-lived token and cannot be used for pairing accounts.
