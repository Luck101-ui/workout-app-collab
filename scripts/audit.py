"""Check the Git index and optional history, plus the generated app when requested."""
import argparse, os, plistlib, re, subprocess, sys
from pathlib import Path

os.chdir(Path(__file__).resolve().parents[1])
args = argparse.ArgumentParser(description=__doc__)
args.add_argument('--history', action='store_true')
args.add_argument('--package', type=Path)
opt = args.parse_args()
failures = set()
blocked = re.compile(r'(?i)(^|/)(accounts|private|artifacts|backups?|exports?|node_modules|\.git|xcuserdata)(/|$)|(^|/)(\.env(?!\.example$)|credentials\.json|tokens?\.json)|\.(sqlite3?|db)(-.+)?$|\.(log|pid|p8|p12|pfx|key|pem|cer|mobileprovision|ipa|keystore|jks|bundle|zip|tar|xcarchive|map)$')
patterns = [
 rb'-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----', rb'(?:github_pat_|gh[pousr]_|sk-proj-)[\w-]{18,}',
 rb'AKIA[A-Z0-9]{16}', rb'(?i)https?://[^/\s:@]+:[^/\s@]+@',rb'/Use[r]s/[^/\s]+/',rb'\.tail[0-9a-f]+\.ts\.net',
 rb'(?i)(?:api[_-]?key|password|secret|token)\s*[:=]\s*["\x27][A-Za-z0-9_+/=-]{28,}["\x27]',
 rb'(?i)development_team\s*=\s*[A-Z0-9]{10};']
rules = [re.compile(x) for x in patterns]
def check_path(name):
    if blocked.search(name):
        failures.add((name,'private path'))
def check_blob(name,data):
    if data.startswith(b'SQLite format 3'):
        failures.add((name,'database file'))
    if b'\0' not in data[:8192]:
        for i,rule in enumerate(rules):
            if rule.search(data):
                failures.add((name,'content rule '+str(i+1)))
def git(*a):
    return subprocess.check_output(['git',*a])
blobs = {}
def index(raw):
    for entry in raw.split(b'\0'):
        if not entry: continue
        meta, name = entry.decode().split('\t',1)
        mode, obj, stage = meta.split()
        if obj in ("blob", "commit"): obj, stage = stage, obj
        check_path(name)
        if mode == '120000':
            link = git('cat-file','blob',obj).decode()
            if os.path.isabs(link) or not (Path(name).parent/link).resolve().is_relative_to(Path.cwd()):
                failures.add((name,'external link'))
        if mode == '160000' or stage not in ('0','blob'):
            failures.add((name,'unreviewed Git entry'))
        blobs[obj] = name
index(git('ls-files','-s','-z'))
if opt.history:
    for rev in git('rev-list','--all').decode().splitlines():
        index(git('ls-tree','-rz',rev))
        check_blob('commit '+rev,git('cat-file','commit',rev))
with subprocess.Popen(['git','cat-file','--batch'],stdin=subprocess.PIPE,stdout=subprocess.PIPE) as p:
    for obj,name in blobs.items():
        p.stdin.write((obj+'\n').encode())
        p.stdin.flush()
        size = int(p.stdout.readline().split()[2])
        check_blob(name,p.stdout.read(size))
        p.stdout.read(1)
    p.stdin.close()
print(len(blobs),'distinct Git blobs checked')
if opt.package:
    root = opt.package
    if (root/'Info.plist').exists():
        info = plistlib.loads((root/'Info.plist').read_bytes())
        print(info['CFBundleIdentifier'],info['CFBundleShortVersionString'],info['CFBundleVersion'])
        if info['CFBundleIdentifier']!='com.luck101.workout.local': sys.exit('Unexpected app ID')
        plistlib.loads((root/'PrivacyInfo.xcprivacy').read_bytes())
        root /= 'public'
    count = 0
    for path in root.rglob('*'):
        if path.is_symlink(): sys.exit('Link in package '+str(path))
        if not path.is_file(): continue
        name = str(path.relative_to(root))
        count += 1
        check_path(name)
        check_blob(name,path.read_bytes())
    urls = re.findall(r'(?:src|href)="([^"]+)"',(root/'index.html').read_text())
    for url in urls:
        if url != '/' and not (root/url.lstrip('/')).is_file():
            failures.add((url,'missing asset'))
    print(count,'packaged web files,',len(urls),'page references')
    for f in ('native/catalogue.sql','native/migrations.json','native/runtime.js'):
        if not (root/f).is_file(): sys.exit('Missing '+f)
    if (root/'native/catalogue.sql').read_bytes()!=Path('database/seeds/catalogue.sql').read_bytes():
        sys.exit('Catalogue mismatch')
for item in sorted(failures):
    print(*item)
sys.exit(bool(failures))
