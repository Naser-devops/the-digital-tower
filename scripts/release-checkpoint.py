import hashlib
import json
import tarfile
from pathlib import Path

root = Path.cwd()
archive = root / 'checkpoints' / 'digital-tower-release.tar'
report = root / 'qa' / 'release' / 'checkpoint.json'
files = [root / name for name in (
    '.gitignore', '.oxlintrc.json', 'DESIGN.md', 'PRODUCT.md', 'README.md', 'RELEASE_PROGRESS.md',
    'RELEASE_REPORT.md', 'package.json', 'package-lock.json', 'index.html', 'vite.config.js',
    'qa/build.log', 'qa/lint.log', 'qa/approved-tower-sha256.json',
)]
for directory in ('src','public','scripts','dist','qa/release'):
    files.extend(
        path for path in (root / directory).rglob('*')
        if path.is_file() and not path.is_symlink() and path != report
        and path.suffix.lower() not in {'.pdf','.pem','.key','.pfx','.har','.pyc'}
        and not path.name.startswith('.env')
    )

with tarfile.open(archive, 'x') as output:
    for file in files:
        output.add(file, arcname=file.relative_to(root), recursive=False)
with tarfile.open(archive) as saved:
    entries = saved.getmembers()
    assert len(entries) == len(files)
    for entry in entries:
        with saved.extractfile(entry) as restored, (root / entry.name).open('rb') as live:
            assert hashlib.file_digest(restored,'sha256').digest() == hashlib.file_digest(live,'sha256').digest(),entry.name
with archive.open('rb') as stream:
    digest = hashlib.file_digest(stream,'sha256').hexdigest()
report.write_text(json.dumps({'files':len(files),'sha256':digest,'archive':archive.name},indent=2))
print(report.read_text())
