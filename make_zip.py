#!/usr/bin/env python3
import os
import fnmatch
import zipfile

root = r'C:\Users\Aman\Downloads\trading-deck-v2'
zip_path = os.path.join(root, 'trading-deck-v2.zip')

exclude_patterns = [
    '.venv*',
    '.whisper-models',
    'transcribe_jobs*',
    'brain.db*',
    'config.json',
    'core.js.bak',
    'core_original_backup.js',
    'trading-deck-v2.zip',
    '__pycache__',
    'build_zip.py',
    'make_zip.py',
]

always_include = {
    'index.html',
    'style.css',
    'app.js',
    'boot.js',
    'core.js',
    'chart.js',
    'chat.js',
    'desk.js',
    'globe.js',
    'market.js',
    'playbook.js',
    'portfolio.js',
    'scanner.js',
    'tradeplan.js',
    'orderflow.js',
    'guide.js',
    'brain.js',
    'server.py',
    'brain.py',
    'run.bat',
    'README.md',
    'requirements.txt',
    'requirements-transcribe.txt',
}

entries = set()

for dirpath, dirnames, filenames in os.walk(root):
    if '.git' in dirpath:
        dirnames.clear()
        continue
    dirnames[:] = [d for d in dirnames if d not in ('.venv', '.venv-transcribe', '.whisper-models', '__pycache__')]
    for fname in filenames:
        fpath = os.path.join(dirpath, fname)
        relpath = os.path.relpath(fpath, root).replace('\\', '/')
        skip = False
        # Exclude nested trading-deck-v2/ directory copies
        if relpath.startswith('trading-deck-v2/') or relpath.startswith('trading-deck-v2\\'):
            skip = True
        for pat in exclude_patterns:
            if fnmatch.fnmatch(relpath, pat):
                skip = True
                break
            if any(fnmatch.fnmatch(part, pat) for part in relpath.replace('\\', '/').split('/')):
                skip = True
                break
        if skip:
            continue
        if relpath == 'trading-deck-v2.zip':
            continue
        if os.path.isfile(fpath):
            entries.add(relpath)

for f in always_include:
    if f not in entries:
        for dirpath, dirnames, filenames in os.walk(root):
            if f in filenames:
                fpath = os.path.join(dirpath, f)
                relpath = os.path.relpath(fpath, root).replace('\\', '/')
                if not any(fnmatch.fnmatch(relpath, pat) for pat in exclude_patterns):
                    entries.add(relpath)
                break

sorted_entries = sorted(entries)
print('Total zip entries: %d' % len(sorted_entries))
for e in sorted_entries:
    print('  ' + e)

if sorted_entries:
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
        for entry in sorted_entries:
            full_path = os.path.join(root, entry)
            zf.write(full_path, entry.replace('\\', '/'))
    print('Zip created: ' + zip_path)
    
    # Test the zip
    with zipfile.ZipFile(zip_path, 'r') as zf:
        bad = zf.testzip()
        if bad is None:
            print('Zip test: PASSED')
        else:
            print('Zip test: FAILED - bad file: ' + bad)
else:
    print('No entries found for zip!')