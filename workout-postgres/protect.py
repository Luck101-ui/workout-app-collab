"""Optional Mac jobs. Never change a primary archive or the running database."""
import argparse
import fcntl
import getpass
import hashlib
import http.client
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile

from automatic_backup import digest, status, write_report

BASE = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE.parent / 'backend'))
from backup_report import backup_status

PRIVATE = BASE / 'private'
CONFIG = PRIVATE / 'protection.json'
REPORTS = BASE / 'backups/status'
SOURCE = BASE / 'backups/automatic'
AGENTS = Path.home() / 'Library/LaunchAgents'
PING = re.compile(r'https://hc-ping\.com/([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})')
CIPHER = 'workout.dump.age'
SUM = CIPHER + '.sha256'


def drive(path):
    # Never create a mount point or silently fall back to the startup disk.
    folder = Path(path).expanduser().resolve(strict=True)
    if (not folder.is_dir() or folder.stat().st_dev == BASE.stat().st_dev
            or folder.stat().st_dev == Path.home().stat().st_dev
            or folder.stat().st_dev == SOURCE.stat().st_dev):
        raise ValueError('Elige una carpeta en otro volumen montado.')
    return folder


def recipient(folder):
    # Only a public age recipient belongs here. Pin it at installation.
    key = folder / 'recipient.txt'
    if key.is_symlink() or not key.is_file() or key.stat().st_size > 4096:
        raise ValueError('Falta recipient.txt con la clave pública.')
    public = key.read_text(encoding='ascii').strip()
    if not re.fullmatch(r'age1[a-z0-9]{50,4000}', public):
        raise ValueError('Usa una clave pública age.')
    return public


def verify_cipher(folder):
    archive, checksum = folder / CIPHER, folder / SUM
    if (folder.is_symlink() or not folder.is_dir() or
            any(p.is_symlink() or not p.is_file() for p in (archive, checksum)) or
            not archive.stat().st_size or checksum.stat().st_size != 65 or
            digest(archive) != checksum.read_text(encoding='ascii').strip()):
        raise ValueError('La copia cifrada no supera la verificación.')
    return archive


def encrypt(archive, folder, public, executable):
    """Publish only ciphertext and its checksum. Never replace an existing copy."""
    fingerprint = hashlib.sha256(public.encode('ascii')).hexdigest()[:16]
    target = folder / (archive.parent.name + '-' + fingerprint)
    if target.exists() or target.is_symlink():
        return verify_cipher(target)
    with tempfile.TemporaryDirectory(prefix='.copy-', dir=folder) as tmp:
        stage = Path(tmp)
        checksum = hashlib.sha256()
        with archive.open('rb') as source, (stage / CIPHER).open('xb') as output:
            with subprocess.Popen([executable, '-r', public], stdin=source, stdout=subprocess.PIPE,
                                  stderr=subprocess.DEVNULL) as age:
                try:
                    for block in iter(lambda: age.stdout.read(1024 * 1024), b''):
                        output.write(block)
                        checksum.update(block)
                    if age.wait():
                        raise ValueError('No se pudo cifrar el archivo.')
                finally:
                    if age.poll() is None:
                        age.kill()
            output.flush()
            os.fsync(output.fileno())
        (stage / SUM).write_text(checksum.hexdigest() + '\n', encoding='ascii')
        verify_cipher(stage)
        stage.rename(target)
    return verify_cipher(target)


def copy_once(config):
    with (PRIVATE / '.copy.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        try:
            target = drive(config['folder'])
            if config['recipient'] != recipient(target):
                raise ValueError('El destinatario ha cambiado.')
            archive = status(SOURCE, full=True)
            saved = int(archive.stat().st_mtime)
            encrypt(archive, target, config['recipient'], config['age'])
            write_report(REPORTS / 'external.json', {'state': 'verified', 'saved': saved})
        except Exception:
            write_report(REPORTS / 'external.json', {'state': 'failed'})
            raise


def local_health(port):
    # No redirects, credentials, proxy or configurable remote host.
    conn = http.client.HTTPConnection('127.0.0.1', port, timeout=10)
    try:
        conn.request('GET', '/api/health')
        response = conn.getresponse()
        if response.status != 200:
            return False
        data = json.loads(response.read(65536))
        return isinstance(data, dict) and data.get('ok') is True and data.get('storage') == 'postgresql'
    finally:
        conn.close()


def healthy(config):
    if not local_health(config['port']):
        return False
    location = REPORTS / 'backup.json'
    primary = backup_status(filename=location)
    if primary['state'] != 'verified':
        return False
    if config.get('folder'):
        external = backup_status(filename=location, external=True)
        if external['state'] != 'verified':
            return False
    return True


def signal_health(url, ok):
    # Opt-in, fixed provider. A stopped Mac is detected by a missing heartbeat.
    match = PING.fullmatch(url)
    if not match:
        raise ValueError('URL de monitor no válida.')
    conn = http.client.HTTPSConnection('hc-ping.com', timeout=10)
    try:
        conn.request('GET', '/' + match[1] + ('' if ok else '/fail'))
        if conn.getresponse().status != 200:
            raise OSError('El monitor no confirmó la señal.')
    finally:
        conn.close()


def monitor(config):
    try:
        ok = healthy(config)
    except (OSError, ValueError, http.client.HTTPException):
        ok = False
    signal_health(config['ping'], ok)


def schedule(job):
    label = 'local.workout.protection.' + job
    return dict(Label=label, RunAtLoad=True, StartInterval=900 if job == 'copy' else 300,
                ProgramArguments=[sys.executable, '-B', str(Path(__file__).resolve()), job])


def install_jobs(config):
    AGENTS.mkdir(mode=0o700, parents=True, exist_ok=True)
    domain = 'gui/' + str(os.getuid())
    for job, option in [('copy', 'folder'), ('monitor', 'ping')]:
        if not config.get(option):
            continue
        spec = schedule(job)
        file = AGENTS / (spec['Label'] + '.plist')
        with tempfile.NamedTemporaryFile(dir=AGENTS, delete=False) as output:
            plistlib.dump(spec, output)
        Path(output.name).replace(file)
        subprocess.run(['launchctl', 'bootout', domain + '/' + spec['Label']],
                       stderr=subprocess.DEVNULL, check=False)
        subprocess.run(['launchctl', 'bootstrap', domain, str(file)], check=True)


def configure(args, config):
    if args.folder:
        folder = drive(args.folder)
        public = recipient(folder)
        binary = shutil.which('age')
        if not binary:
            raise ValueError('Instala age antes de continuar.')
        # Check recipient compatibility before replacing the configuration.
        subprocess.run([binary, '-r', public], input=b'', stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, check=True, timeout=15)
        config.update(folder=str(folder), recipient=public, age=str(Path(binary).absolute()))
    if args.alerts:
        url = getpass.getpass('URL de ping privada de Healthchecks.io (oculta): ').strip()
        if not PING.fullmatch(url):
            raise ValueError('Usa el enlace HTTPS con el UUID de tu comprobación.')
        config.update(ping=url, port=args.port)
    if not config or not (1 <= config.get('port', 8517) <= 65535):
        raise ValueError('Indica un destino o activa las alertas con un puerto válido.')
    with tempfile.NamedTemporaryFile(mode='w', dir=PRIVATE, delete=False) as output:
        json.dump(config, output)
    Path(output.name).replace(CONFIG)
    if config.get('folder') and not (REPORTS / 'external.json').exists():
        write_report(REPORTS / 'external.json', {'state': 'pending'})
    install_jobs(config)
    print('Protección programada. Comprueba el estado en Settings → Data & sync.')


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('job', choices=('install', 'copy', 'monitor', 'check'))
    parser.add_argument('folder', nargs='?')
    parser.add_argument('--alerts', action='store_true')
    parser.add_argument('--port', type=int, default=8517)
    args = parser.parse_args()
    if args.job == 'check':
        if not args.folder:
            parser.error('Indica la carpeta de la copia cifrada.')
        print('Archivo cifrado verificado:', verify_cipher(Path(args.folder)))
        return
    config = json.loads(CONFIG.read_text()) if CONFIG.exists() else {}
    if args.job == 'install':
        configure(args, config)
    elif args.job == 'copy':
        copy_once(config)
        print('Copia cifrada verificada.')
    else:
        monitor(config)


if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        # Never log the private monitor URL or configuration contents.
        print('No se pudo completar la protección.', type(exc).__name__, file=sys.stderr)
        if isinstance(exc, ValueError) and not isinstance(exc, (json.JSONDecodeError, UnicodeError)):
            print(str(exc), file=sys.stderr)
        sys.exit(1)
