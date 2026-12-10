# 依整局模擬結果反推 config.expTable，讓中位數等級的到達時間接近企劃節奏
# 用法：python3 tools/calibrate.py [人數=10]（看半活躍組＝一般觀眾的中位數，season.js 的 HIT 可改）
import json, re, subprocess, sys, os
here = os.path.dirname(os.path.abspath(__file__))
cfg = os.path.join(here, '..', 'src', 'config.js')
N = sys.argv[1] if len(sys.argv) > 1 else '10'
src = open(cfg, encoding='utf-8').read()
m = re.search(r'expTable: \[(.*?)\]', src, re.S)
table = [int(x) for x in re.findall(r'\d+', m.group(1))]
# 目標：企劃節奏（以原本的經驗表 ÷ 參考每分經驗 30+10.8×等級 換算成小時）
ORIG = [120,210,310,590,1000,1150,1320,1530,1760,2040,2360,2730,3150,3640,4200,4820,5530,6310,7190,8430,
        9920,11310,12580,13700,14650,15410,15960,16260,16300,16300,16300,16300,16300,16300,16300,16300,16300,16300,16300,16520,
        16790,17100,17450,17830,18250,18710,19220,19780,20380]
target = [0.0]
for L, e in enumerate(ORIG, start=1):
    target.append(target[-1] + e / (30 + 10.8 * L) / 60)
out = subprocess.run(['node', os.path.join(here, 'season.js'), N, '30'], capture_output=True, text=True, env=dict(os.environ, JSON='1')).stdout
hit = json.loads([l for l in out.splitlines() if l.startswith('JSON ')][0][5:])
hit = {int(k): v for k, v in hit.items()}
hit[1] = 0.0
new = []
for L in range(1, 50):
    lo, hi = max(1, L - 2), min(50, L + 3)    # 前後幾級一起看，減少雜訊
    if hi not in hit or lo not in hit or hit[hi] - hit[lo] <= 0:
        new.append(table[L - 1]); continue
    f = (target[hi - 1] - target[lo - 1]) / (hit[hi] - hit[lo])
    f = max(0.5, min(3.0, f))
    new.append(int(round(table[L - 1] * f / 10) * 10))
print('模擬到達（小時）', {L: hit.get(L) for L in (5, 10, 15, 20, 25, 32, 40, 50)})
print('目標（小時）    ', {L: round(target[L - 1], 2) for L in (5, 10, 15, 20, 25, 32, 40, 50)})
lines = ',\n'.join('    ' + ', '.join(str(x) for x in new[i:i + 10]) for i in range(0, 49, 10))
src = src[:m.start()] + 'expTable: [\n' + lines + ',\n  ]' + src[m.end():]
open(cfg, 'w', encoding='utf-8').write(src)
print('新經驗表已寫回 config.js')
