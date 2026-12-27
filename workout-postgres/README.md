# Workout · PostgreSQL para Mac mini

Esta carpeta instala PostgreSQL 17 con **348 ejercicios** y una base vacía de entrenamientos. Incluye comprobaciones, respaldos e importación opcional desde SQLite web. Puedes instalarla al lado del servicio actual sin cambiar la app.

**Alcance actual** — La app sigue utilizando SQLite. Para que PostgreSQL sea la base principal hay que adaptar el backend Python, probar la sincronización y cambiar el servicio en el Mac mini. El instalador deja ese paso pendiente y conserva los datos actuales.

## Instalación en el Mac mini

1. Instala [Docker Desktop para Mac](https://docs.docker.com/desktop/setup/install/mac-install/) y ábrelo. Espera a que el motor esté activo.
2. [Descarga la rama en ZIP](https://github.com/Luck101-ui/workout-app-collab/archive/refs/heads/codex/workout-postgres.zip), descomprímela y guarda la carpeta `workout-postgres` en una ubicación permanente. La puedes mover sola. Evita carpetas compartidas o sincronizadas.
3. Abre Terminal, escribe `cd ` con un espacio al final, arrastra la carpeta `workout-postgres` a la ventana y pulsa Enter. Ejecuta

   ```sh
   sh setup.sh
   ```

La primera vez se descarga la [imagen oficial](https://hub.docker.com/_/postgres), se generan dos contraseñas aleatorias en `.env` y se crea el volumen de datos. La verificación inserta registros ficticios y revierte la transacción. Al terminar debes ver **OK**, **348** y **PostgreSQL listo en 127.0.0.1:5433**. Puedes repetir el comando sin recargar el catálogo ni reemplazar datos.

Si prefieres Git, con Docker abierto puedes hacer la instalación desde una carpeta de trabajo nueva con estos comandos.

```sh
git clone --depth 1 --single-branch --branch codex/workout-postgres https://github.com/Luck101-ui/workout-app-collab.git workout-db-install
cd workout-db-install/workout-postgres
sh setup.sh
```

## Uso diario

Ejecuta los comandos desde `workout-postgres`.

| Tarea | Comando |
| --- | --- |
| Ver estado | `docker compose ps` |
| Iniciar y verificar | `sh setup.sh` |
| Crear un respaldo | `sh backup.sh` |
| Probar un respaldo | `sh verify-backup.sh backups/NOMBRE.dump` |
| Abrir PostgreSQL | `docker compose exec postgres psql -U workout_owner -d workout` |
| Detener y conservar los datos | `docker compose stop` |

El respaldo se guarda en `backups/`. Para probarlo, sustituye `NOMBRE.dump` por el archivo creado. La prueba restaura un archivo de confianza en una base temporal, ejecuta controles y elimina únicamente esa base temporal. Necesita espacio para la copia. Guarda respaldos periódicos fuera del Mac y conserva las credenciales en un lugar privado. El paquete no programa respaldos automáticos.

Los datos se guardan en el volumen Docker `workout-postgres_workout_pg_data`. **Evita `docker compose down -v` y la eliminación del volumen** porque borrarían los datos. Mantén una sola instalación con este nombre de proyecto.

### Funcionamiento continuo

- Activa el inicio de Docker Desktop al iniciar sesión. El contenedor usa `restart: unless-stopped`.
- En macOS, abre Ajustes del Sistema → Energía y evita la suspensión automática. Configura el arranque al recuperar la corriente si está disponible. Consulta la [guía de Apple para el Mac mini](https://support.apple.com/guide/mac-mini/apd05a94454f/mac).
- Tras reiniciar el Mac, verifica el arranque de Docker y ejecuta `docker compose ps`. Docker Desktop puede requerir que alguien inicie sesión. El equipo, la electricidad y la red deben estar disponibles para prestar servicio continuo.

### Si algo falla

- **Puerto ocupado** — Cambia `WORKOUT_PG_PORT=5433` en `.env` por un puerto libre y repite `sh setup.sh`.
- **Ya existe un volumen** — Recupera la carpeta original y su `.env`. Editar las contraseñas de ese archivo no cambia las de una base ya inicializada.
- **Falla la verificación** — Revisa `docker compose logs --tail 50 postgres` en privado. Los scripts de inicialización se ejecutan solo en un volumen vacío. Ante una inicialización parcial, conserva el volumen para diagnosticarlo y evita sustituir datos por una instalación nueva.

## Importar datos web, opcional

Omite esta sección para empezar con una base vacía. El importador admite **una copia independiente y consistente de SQLite web, esquema 8**, obtenida con la función de respaldo del servidor. Usa Python 3.9 o posterior. Evita apuntarlo a un archivo en uso, a la base del iPhone o al registro de cuentas. Si aparece un aviso de WAL o journal, genera un respaldo nuevo y conserva los archivos originales.

Haz primero un respaldo de PostgreSQL. Después usa una ruta real, un identificador de cuenta nuevo y un nombre.

```sh
sh backup.sh
sh import-web.sh "/ruta/copia-web.sqlite3" perfil-1 "Mi perfil"
```

La herramienta abre la copia en modo de solo lectura, comprueba integridad y versiones y ejecuta una transacción. El identificador debe ser único. Un error revierte la importación. La cuenta queda inactiva y sin token hasta que el backend vincule su identidad. El SQL temporal contiene datos privados, se crea con permisos restringidos y se elimina al salir.

Se conservan ejercicios, rutinas, entrenamientos con sus series, planes, fases, equipo, gimnasios, pesos corporales, versiones, historial de importaciones y operaciones procesadas. El importador excluye credenciales, mensajes, contactos, preferencias del navegador, datos locales del iPhone y colas pendientes. Conserva las copias originales y compara recuentos antes de cualquier cambio de servicio.

## Para quien conecte la API

| Parámetro | Valor inicial |
| --- | --- |
| Dirección | `127.0.0.1` |
| Puerto | `5433` |
| Base y esquema | `workout` |
| Usuario del backend | `workout_app` |
| Contraseña del backend | `WORKOUT_APP_PASSWORD` en `.env` |
| Administración local | `workout_owner` |

Mantén PostgreSQL accesible solo desde el Mac mini. Los clientes deberán usar la API autenticada por HTTPS. El usuario del backend tiene acceso a varias cuentas. La API debe autorizar cada petición, comprobar la generación activa y aislar todas las consultas por cuenta y generación. Conserva SQLite en el iPhone e IndexedDB en la web para uso sin conexión. Mantén fuera de Git las credenciales, copias y exportaciones.

- [Esquema inicial](sql/01-schema.sql) — `workout.entities` guarda las nueve clases de registros web en JSONB. Las vistas exponen sesiones, ejercicios, series completadas y ajustes de equipo. Las identidades sociales se asocian a una generación del perfil.
- [Catálogo](sql/02-catalogue.sql) — para una cuenta nueva con espacio creado, `workout.seed_workspace(id, generación)` carga ejercicios sin sobrescribir ediciones.
- [Permisos](sql/03-app-role.sql) y [pruebas transaccionales](sql/90-verify.sql) — el rol de aplicación tiene permisos limitados. La API debe validar entidades y comprobar versiones, guardar el cambio y registrar su `op_id` en una misma transacción. Hay que probar reintentos y conflictos antes de activar la sincronización.
- [Exportador](export_web_sqlite.py) — convierte un respaldo web en SQL. La versión 1 del esquema PostgreSQL es independiente de las versiones de SQLite. Para cambiar una instalación existente usa migraciones versionadas y ensáyalas con una copia.
