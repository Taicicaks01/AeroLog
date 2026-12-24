#!/usr/bin/env python3
"""Implementasi INDEPENDEN (numpy) dari metrik step response & indeks performa, dengan
definisi yang sama seperti README. Membaca jendela-jendela step + data mentah yang diekspor
oleh compare-metrics.mjs, lalu menghitung ulang. Pemakaian: python ref_metrics.py in.json out.json"""
import json, sys
import numpy as np

inp = json.load(open(sys.argv[1]))
res = []
for w in inp['windows']:
    tr, vr = np.array(w['rt']), np.array(w['rv'])
    ty, vy = np.array(w['yt']), np.array(w['yv'])
    t0, t1, band, pre, dt = w['tStep'], w['tEnd'], w['band'], w['pre'], 0.01
    min_band = w.get('minBand') or 0.0
    ess_win = w.get('essWin') or 0.0
    n = int(np.floor((t1 - (t0 - pre)) / dt)) + 1
    t = (t0 - pre) + np.arange(n) * dt
    R = np.interp(t, tr, vr)
    Y = np.interp(t, ty, vy)
    i_step = int(round(pre / dt))
    r0 = R[:i_step].mean(); y0 = Y[:i_step].mean()
    i_tail = i_step + int(np.floor((n - i_step) * 0.5))
    tail = np.sort(R[i_tail:]); rf = tail[len(tail) // 2]
    delta = rf - y0
    z = (Y[i_step:] - y0) / delta
    ts = t[i_step:]
    def first(c):
        k = np.argmax(c); return ts[k] if c.any() else None
    t10, t90 = first(z >= 0.1), first(z >= 0.9)
    zmax = z.max(); ipk = int(np.argmax(z))
    tol = max(band * abs(delta), min_band if min_band > 0 else 0.0)
    out_band = np.abs(Y[i_step:] - rf) > tol
    if not out_band.any(): settle = 0.0
    else:
        last = np.nonzero(out_band)[0][-1] + i_step
        settle = (t[last + 1] - t0) if last < n - 1 - round(0.2 / dt) else None
    if ess_win > 0:
        n_ss = max(1, min(n - i_step, int(np.floor(ess_win / dt + 0.5))))
    else:
        n_ss = max(1, int(np.floor((n - i_step) * 0.2)))
    i_ss = n - n_ss
    ess = rf - Y[i_ss:].mean()
    e = R[i_step:] - Y[i_step:]
    iae = np.sum(np.abs(e)) * dt; ise = np.sum(e * e) * dt; itae = np.sum((t[i_step:] - t0) * np.abs(e)) * dt
    # chattering: SD (ddof=1) selisih antarsampel mentah RCOU di [t0, t1]
    chat = None
    if w.get('ct'):
        ct, cv = np.array(w['ct']), np.array(w['cv'])
        seg = cv[(ct >= t0) & (ct <= t1)]
        if len(seg) > 2:
            chat = float(np.std(np.diff(seg), ddof=1))
    res.append({
        'chatter': chat,
        'riseTime': (t90 - t10) if (t10 is not None and t90 is not None) else None,
        'peakTime': float(ts[ipk] - t0), 'overshoot': float(max(0, (zmax - 1) * 100)),
        'settlingTime': settle, 'ess': float(ess), 'iae': float(iae), 'ise': float(ise), 'itae': float(itae),
        'rmse': float(np.sqrt(ise / (len(e) * dt))),
    })
json.dump(res, open(sys.argv[2], 'w'))
print(f'{len(res)} jendela dihitung ulang dengan numpy')
