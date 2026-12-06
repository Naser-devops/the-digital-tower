import hashlib
import json
import os
from pathlib import Path

root = Path(__file__).resolve().parents[1]

def sha(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()

assets = json.loads(
    (root / "qa/approved-tower-sha256.json").read_text(
        encoding="utf-8-sig"
    )
)

baseline = json.loads(
    (root / "qa/approved-release-sha256.json").read_text(
        encoding="utf-8-sig"
    )
)

assert len(assets) == 92

for relative, expected in assets.items():
    assert sha(root / "public/tower" / relative) == expected, relative
    assert sha(root / "dist/tower" / relative) == expected, relative

assert len(baseline["engine"]) == 22

for relative, expected in baseline["engine"].items():
    assert sha(root / relative) == expected, relative

assert len(baseline["artwork"]) == 6

for name, expected in baseline["artwork"].items():
    assert sha(root / "public/portfolio/covers" / name) == expected
    assert sha(root / "dist/portfolio/covers" / name) == expected

    for width in (960, 1440):
        derivative = Path("portfolio/covers") / (
            Path(name).stem + "-" + str(width) + ".webp"
        )
        assert sha(root / "public" / derivative) == sha(
            root / "dist" / derivative
        )

registry = json.loads(
    (root / "src/exhibitions/registry.json").read_text(encoding="utf-8")
)

assert not any("sources" in entry for entry in registry.values())

cv = Path("portfolio/Naser-Bader-CV.pdf")

assert registry["profile.CV"]["download"] == "/" + cv.as_posix()
assert sha(root / "public" / cv) == baseline["cv"]
assert sha(root / "dist" / cv) == baseline["cv"]

for path in (root / "dist").rglob("*"):
    if path.suffix.lower() == ".pdf":
        assert path.relative_to(root / "dist") == cv

    assert path.suffix.lower() not in {
        ".mp4", ".webm", ".pem", ".key"
    }

    assert not path.name.startswith(".env")

report = {
    "verification_mode": "standalone",
    "tower_assets": len(assets),
    "engine_files_verified": len(baseline["engine"]),
    "artwork_verified": len(baseline["artwork"]),
    "approved_cv_sha256": baseline["cv"],
    "source_checkpoints_verified": False
}

output = root / os.environ.get("TOWER_QA_DIR", "qa/release")
output.mkdir(parents=True, exist_ok=True)

(output / "integrity.json").write_text(
    json.dumps(report, indent=2), encoding="utf-8"
)

print("PASS: 92 tower assets verified.")
print("PASS: 22 engine files verified.")
print("PASS: 6 project covers verified.")
print("PASS: CV and production files verified.")
print("SUCCESS: Project verification is now independent.")
