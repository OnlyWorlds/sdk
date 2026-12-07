"""Record the Python package's Kanka door on each export here, as python-door.json (convert-kanka.test.mjs holds
convertKanka to it).

    cd test/fixtures/kanka
    uv run --no-project --with onlyworlds==<version> python -I record-python-door.py python-door.json

Each export is read by its bare file name (the test passes `source: name`), written by import_kanka to a fresh
temporary folder, and recorded as the sha256 of every file by its posix path, in code point order, and of the
report as rendered for an out folder named `folder` (the name the test gives kankaReportText). The exports keep
the order the file already has. Run it with the version that made the file first: it must reproduce the file
byte for byte before a newer version records it again.
"""
import hashlib
import json
import sys
import tempfile
from pathlib import Path

import onlyworlds
from onlyworlds.kanka import import_kanka

out_path = Path(sys.argv[1])
here = Path(".")
old = json.loads((here / "python-door.json").read_text(encoding="utf-8"))
exports = {}
for name in old["exports"]:
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp) / "folder"
        report = import_kanka(name, folder)
        report.out = Path("folder")  # the SDK renders the report naming the out folder as given: "folder"
        files = {}
        for p in sorted(folder.rglob("*")):
            if p.is_file():
                files[p.relative_to(folder).as_posix()] = hashlib.sha256(p.read_bytes()).hexdigest()
        exports[name] = {
            "files": dict(sorted(files.items(), key=lambda kv: [ord(c) for c in kv[0]])),
            "report": hashlib.sha256(report.render().encode("utf-8")).hexdigest(),
        }
rec = {"about": old["about"], "producer": {"tool": "onlyworlds", "version": onlyworlds.__version__}, "exports": exports}
text = json.dumps(rec, ensure_ascii=False, indent=2) + "\n"
out_path.write_text(text, encoding="utf-8", newline="\n")
print(f"recorded {len(exports)} exports with onlyworlds {onlyworlds.__version__}")
