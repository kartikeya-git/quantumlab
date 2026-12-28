"""The part models the bench loads (static/models.bin, built by tools/build_models.py)."""
import json
import re
import struct
from pathlib import Path

import optics

STATIC = Path(__file__).resolve().parents[1] / 'static'


def test_models_file_holds_every_part_the_bench_asks_for():
    data = (STATIC / 'models.bin').read_bytes()
    n = struct.unpack('<I', data[:4])[0]
    parts = json.loads(data[4:4 + n])
    table = re.search(r'const MODELLED = \{(.*)\};', (STATIC / 'view3d.js').read_text(encoding='utf-8'))[1]
    assert set(re.findall(r'(\w+): \{', table)) | {'stand'} <= set(parts)
    assert set(optics.CATALOG) | {'stand'} <= set(parts)
    for part in parts.values():
        for offset, length in [part['lines']] + [m[k] for m in part['meshes'] for k in ('pos', 'nrm', 'idx')]:
            assert 4 + n + offset + 4 * length <= len(data)
