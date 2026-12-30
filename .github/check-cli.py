"""Exercise the patched CLI in a temporary directory. Pass a patched MAT checkout as argv[1]."""
import hashlib, json, shutil, subprocess, sys, tempfile
from pathlib import Path

root = Path(sys.argv[1] if len(sys.argv) > 1 else '.').resolve()
cli = 'scripts/audit-provenance.mjs'
index = 'data/indexes/source-navigation.json'
detail = 'data/indexes/source-navigation-occurrences.json.gz'
registry = 'data/registries/sources.yaml'
report = 'data/quality/provenance-coverage.'
with tempfile.TemporaryDirectory() as folder:
    tmp = Path(folder)
    for name in (cli, 'scripts/provenance-counts.mjs', 'scripts/provenance-audit-lib.mjs',
                 index, detail, registry, report + 'md', report + 'json', 'package.json'):
        (tmp/name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(root/name, tmp/name)

    def run(label, expected=''):
        p = subprocess.run(['node', cli, '--check'], cwd=tmp, text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        if expected and (p.returncode == 0 or expected not in p.stderr):
            raise RuntimeError((label, p.returncode, p.stderr[:320]))
        if not expected and p.returncode != 0:
            raise RuntimeError((label, p.returncode, p.stderr[:320]))
        print('PASS', label, 'exit', p.returncode, expected)

    run('original comparison')
    for name in (detail, registry, report + 'md', report + 'json'):
        original = (tmp/name).read_bytes()
        (tmp/name).write_bytes(original + b' ')
        run('changed ' + name, 'Input digest mismatch' if name in (detail, registry) else 'report is stale')
        (tmp/name).write_bytes(original)
    original = (tmp/index).read_bytes()
    def swapped(caption, navigation, msg):
        (tmp/index).write_text(json.dumps(navigation),encoding='utf-8')
        run(caption, msg)
        (tmp/index).write_bytes(original)

    nav = json.loads(original)
    nav['summary']['citation_occurrences'] += 1
    swapped('wrong headline total',nav,'Navigation summary mismatch')
    nav = json.loads(original)
    x = next(row for row in nav['unresolved_references'] if row['occurrence_count'] > 1)
    y = next(row for row in nav['unresolved_references'] if row['source_id'] != x['source_id'])
    x['occurrence_count'] -= 1
    y['occurrence_count'] += 1
    swapped('redirected mention, unchanged total',nav,'Occurrence group mismatch')
    nav = json.loads(original)
    del nav['detail_index']
    swapped('missing detail descriptor',nav,'Missing or unexpected input path')
    nav = json.loads(original)
    (tmp/detail).write_bytes(b'broken gzip')
    nav['detail_index']['sha256']=hashlib.sha256((tmp/detail).read_bytes()).hexdigest()
    swapped('malformed gzip with matching digest',nav,'incorrect header check')
    shutil.copyfile(root/detail,tmp/detail)
    run('restored comparison')
