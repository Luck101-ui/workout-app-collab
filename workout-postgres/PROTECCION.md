# Protección y alertas de Workout v419

Después de [actualizar el servidor y la app](README.md#si-ya-instalaste-la-versión-anterior), abre **Settings → Data & sync → Sync center**. La app avisa de errores de sincronización, fallos de las copias y diferencias en los entrenamientos. Mientras la app está abierta, el aviso se actualiza con la sincronización. Para recibir avisos aunque el Mac esté apagado, activa el monitor externo del paso 2.

Los dos pasos siguientes son opcionales e independientes. El instalador normal mantiene sus copias locales. Las tareas adicionales se ejecutan en macOS con el usuario que las instala. Requieren Python 3.9 o posterior, una sesión iniciada y el Mac despierto. Guarda el proyecto en una ubicación privada y permanente fuera de carpetas sincronizadas. En los ejemplos, abre Terminal en la carpeta `workout-postgres` del proyecto completo.

## 1. Segunda copia cifrada en un volumen externo

Usa un disco externo o un recurso de red montado. Para protegerte también ante el robo del Mac o un fallo de toda la instalación, conserva una copia en otra ubicación. Comprueba el espacio libre. Esta tarea conserva todas las copias externas. La rotación de 14 días solo afecta a las automáticas locales, que permanecen **sin cifrar**.

1. Instala [age](https://github.com/FiloSottile/age#installation) en ambos equipos con `brew install age`. Comprueba que `python3 --version` esté disponible en el Mac mini. Si hace falta, instala Python con `brew install python`.
2. En **otro equipo de confianza**, en una carpeta privada fuera de Git y del disco de destino, genera una clave de recuperación y su destinatario público una sola vez.

   ```sh
   umask 077
   age-keygen -o workout-recovery.agekey
   age-keygen -y -o recipient.txt workout-recovery.agekey
   ```

   Guarda la clave privada `workout-recovery.agekey` en dos lugares protegidos e independientes. Perderla impide recuperar las copias cifradas. Entrega al Mac mini únicamente `recipient.txt`. Si ya tienes un par válido, utiliza el destinatario existente. Consulta la [guía de claves y descifrado de age](https://github.com/FiloSottile/age#usage).
3. Crea una carpeta exclusiva, por ejemplo `/Volumes/Respaldo/Workout`. Coloca en ella `recipient.txt` y comprueba que coincide con la clave pública original. El instalador recuerda el destinatario. Una sustitución posterior detiene la copia. Para cambiar de clave, vuelve a instalar con el nuevo destinatario y conserva las claves anteriores.
4. En el **Mac mini**, cambia la ruta del ejemplo por la carpeta real y ejecuta lo siguiente.

   ```sh
   python3 -B protect.py install "/Volumes/Respaldo/Workout"
   ```

   macOS inicia la primera tarea al cargarla y la repite cada 15 minutos. Autoriza el acceso a la unidad en macOS si lo solicita. La tarea comprueba el último respaldo automático local y cifra el archivo antes de escribirlo en el destino. Verifica el archivo cifrado al volver a leerlo. Cada carpeta publicada contiene `workout.dump.age` y su suma de verificación. Un reintento verifica la copia existente sin sobrescribirla. Si faltó el disco varios días, se copiará el último respaldo disponible.
5. En la app, **Encrypted copy → Copied** muestra la fecha del respaldo de origen. Prueba una restauración antes de confiar en la unidad. Si aparece **Copy failed**, comprueba la conexión, los permisos del volumen, la clave pública y el espacio disponible. Con la tarea anterior terminada puedes repetirla con `python3 -B protect.py copy`. Si una copia existente está dañada, consérvala aparte para revisarla antes de repetir el proceso. Un fallo de la unidad externa deja intacto el respaldo local.

## 2. Alertas opcionales con el Mac apagado

1. En [Healthchecks.io](https://healthchecks.io/docs/) crea una comprobación con período de **5 minutos** y margen de **10 minutos**. Habilita el correo u otro canal y prueba su entrega. Usa un nombre genérico. Copia el enlace privado con la forma `https://hc-ping.com/<uuid>`.
2. En el Mac mini ejecuta `python3 -B protect.py install --alerts` y pega el enlace cuando aparezca la solicitud oculta. Si cambiaste el puerto web añade, por ejemplo, `--port 8520`. Puedes combinar las dos opciones con `python3 -B protect.py install "/Volumes/Respaldo/Workout" --alerts`.
3. Comprueba en el panel del monitor que llegó la primera señal. El Mac consulta la API local y el estado de los respaldos configurados. Envía una señal de éxito o [de fallo](https://healthchecks.io/docs/signaling_failures/) cada cinco minutos. Si el Mac pierde la conexión o se apaga, el servicio avisa al vencer el período y el margen. Comprueba también la recepción del aviso de recuperación.

El proveedor recibe el identificador de la comprobación, el resultado, la hora y la dirección IP de salida. La solicitud no incluye archivos, entrenamientos, cuentas ni credenciales de Workout. El enlace privado se guarda en `private/protection.json`. Mantén la carpeta `private/` fuera de Git. La prueba de disponibilidad usa el servicio local. Un problema exclusivo de acceso remoto por Tailscale puede requerir una comprobación adicional desde el teléfono.

## 3. Probar una restauración

Elige una carpeta cifrada de confianza y comprueba su suma. En el equipo que guarda la clave, con acceso al volumen y al proyecto, cambia las rutas del ejemplo. Los comandos usan una carpeta temporal para evitar sobrescribir otra copia.

```sh
umask 077
carpeta="/Volumes/Respaldo/Workout/NOMBRE-DE-LA-COPIA"
destino=$(mktemp -d) &&
python3 -B protect.py check "$carpeta" &&
age -d -i "/ruta/privada/workout-recovery.agekey" -o "$destino/recuperado.dump" "$carpeta/workout.dump.age" &&
printf 'Archivo recuperado en %s\n' "$destino"
```

El archivo recuperado contiene datos privados sin cifrar. Usa un equipo de prueba con Docker y la misma versión del servidor o transfiere el archivo por un canal protegido al Mac de prueba. Desde `workout-postgres` ejecuta `sh verify-backup.sh "/ruta/absoluta/recuperado.dump"`. El script crea una base temporal, verifica el esquema y el catálogo y retira esa base al terminar. Verifica también los registros importantes antes de una recuperación real. Elimina las copias temporales en claro cuando ya no se necesiten. Nunca sustituyas la base en uso durante esta prueba.

## 4. Actualizar, detener y diagnosticar

- Para cambiar de carpeta conserva `.env`, `private/` y `backups/`. Ejecuta primero el instalador habitual y luego `python3 -B protect.py install` desde la nueva carpeta `workout-postgres`. Esto reutiliza la configuración y actualiza las rutas de las tareas. Si cambiaste el puerto, vuelve a instalar las alertas con el puerto correcto.
- Para comprobar las tareas usa `launchctl print "gui/$(id -u)/local.workout.protection.copy"` y `launchctl print "gui/$(id -u)/local.workout.protection.monitor"`. Solo aparecerán las tareas instaladas. Revisa la última salida, los permisos de macOS y la conexión si falla una tarea. Un informe sin renovar durante 45 minutos se muestra como desconocido. Con 26 horas de antigüedad, una copia pasa a vencida.
- Para retirar las alertas, pausa primero la comprobación en Healthchecks.io y revoca su URL. Ejecuta `launchctl bootout "gui/$(id -u)/local.workout.protection.monitor"` y mueve `~/Library/LaunchAgents/local.workout.protection.monitor.plist` fuera de esa carpeta. Para retirar la copia externa haz lo mismo con `local.workout.protection.copy`. Guarda una copia privada de `private/protection.json` fuera de la instalación y configura de nuevo solo las opciones que quieras conservar. Si retiras la copia externa, mueve también `backups/status/external.json` fuera de esa carpeta para marcarla como desactivada. No borres los respaldos ni la clave de recuperación.
