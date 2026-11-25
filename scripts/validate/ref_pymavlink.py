#!/usr/bin/env python3
"""Referensi independen: membaca .BIN dengan pymavlink (pustaka resmi ArduPilot) dan
menulis ringkasan per pesan (jumlah baris + sampel nilai) ke JSON, untuk dibandingkan
dengan parser AeroLog. Pemakaian: python ref_pymavlink.py LOG.BIN out.json"""
import json, sys, math
from pymavlink import DFReader

path, out = sys.argv[1], sys.argv[2]
r = DFReader.DFReader_binary(path, zero_time_base=False)
data = {}
while True:
    m = r.recv_msg()
    if m is None:
        break
    t = m.get_type()
    if t in ('FMT', 'FMTU', 'UNIT', 'MULT', 'FILE'):
        continue
    d = data.setdefault(t, {'rows': []})
    d['rows'].append(m.to_dict())

summary = {}
for t, d in data.items():
    rows = d['rows']
    n = len(rows)
    idx = sorted(set([0, n - 1] + [int(i * (n - 1) / 49) for i in range(50)])) if n else []
    cols = [k for k in rows[0].keys() if k != 'mavpackettype']
    samp = []
    for i in idx:
        row = {}
        for c in cols:
            v = rows[i][c]
            if isinstance(v, bytes):
                v = v.decode('latin1', 'replace')
            if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
                v = None
            if isinstance(v, (list, tuple)):
                v = None
            row[c] = v
        samp.append({'i': i, 'v': row})
    summary[t] = {'count': n, 'samples': samp}
json.dump(summary, open(out, 'w'))
print(f'{len(summary)} tipe pesan ditulis ke {out}')
