import os
import fnmatch
import zipfile

root = r'C:\Users\Aman\Downloads\trading-deck-v2'
zip_path = os.path.join(root, 'trading-deck-v2.zip')

# Files/patterns to exclude from the zip
exclude_patterns = [
    '.gitignore',
    '.venv*',
    '.whisper-models',
    'transcribe_jobs*',
    'brain.db*',
    'config.json',
    'core.js.bak',
    'core_original_backup.js',
    'trading-deck-v2.zip',
    '__pycache__',
]

# Always include these core frontend files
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
    'brain.js',
    'run.bat',
    'README.md',
    'requirements.txt',
    'requirements-transcribe.txt',
}

# Collect all files to include
entries = set()

for dirpath, dirnames, filenames in os.walk(root):
    # Skip .git directory
    if '.git' in dirpath:
        dirnames.clear()
        continue
    
    # Remove excluded directories from traversal
    dirnames[:] = [d for d in dirnames if d not in ('.git', '.venv', '.venv-transcribe', '.whisper-models', '__pycache__')]
    
    for fname in filenames:
        fpath = os.path.join(dirpath, fname)
        relpath = os.path.relpath(fpath, root)
        
        # Skip if path contains excluded patterns
        skip = False
        for pat in exclude_patterns:
            if fnmatch.fnmatch(relpath, pat):
                skip = True
                break
            # Also skip if any directory component matches
            if any(fnmatch.fnmatch(part, pat) for part in relpath.split(os.sep)):
                skip = True
                break
        
        if skip:
            continue
        
        # Skip the zip file itself
        if relpath == 'trading-deck-v2.zip':
            continue
        
        # Only include files (not directories)
        if os.path.isfile(fpath):
            entries.add(relpath)

# Make sure we always include the core files
for f in always_include:
    if f not in entries:
        # Try to find the file
        for dirpath, dirnames, filenames in os.walk(root):
            if f in filenames:
                fpath = os.path.join(dirpath, f)
                relpath = os.path.relpath(fpath, root)
                if not any(fnmatch.fnmatch(relpath, pat) for pat in exclude_patterns):
                    entries.add(relpath)
                break

# Sort entries for consistent ordering
sorted_entries = sorted(entries)
print(f"Total zip entries: {len(sorted_entries)}")
for e in sorted_entries:
    print(f"  {e}")

# Create the zip
if len(sorted_entries) > 0:
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
        for entry in sorted_entries:
            full_path = os.path.join(root, entry)
            zf.write(full_path, entry)
    print(f"\nZip created at {zip_path}")
    
    # Test the zip
    try:
        with zipfile.ZipFile(zip_path, 'r') as zf:
            zf.testzip()
        print("Zip test: PASSED")
    except Exception as e:
        print(f"Zip test error: {e}")