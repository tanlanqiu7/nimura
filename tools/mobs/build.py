#!/usr/bin/env python3
# 產生 assets/mobs/mobs.webp＋mobs.json（一般怪物的動畫圖集）。需要 Pillow、node 與 playwright。
#   python3 tools/mobs/build.py
# 改長相：parts.py；改動作：anim.py；格數或速度有變，要同步改 src/mob-art.js 的 ACT。
import json, os, subprocess, tempfile
from PIL import Image
from anim import ACT, NAMES, frag

ZH = dict(zip(NAMES, ['圓滾滾', '饅頭怪', '炸蝦獸', '蔓德拉草', '豬排獸', '綠蝸牛', '幽影狐狸', '雪犬師', '神聖鼠人', '倉庫小偷', '流浪商人']))
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/mobs/')
CELL, VX, VY, VW = 168, -300, -490, 1500        # 一格 168px 對應 1500 單位（1000 單位＝112px），留邊給攻擊動作
WIDTH, PAD = 2048, 2
SHOT = '''const { chromium } = require('playwright'), fs = require('fs');
(async () => { const [dir, w] = process.argv.slice(2); const b = await chromium.launch(), p = await b.newPage({ viewport: { width: +w, height: 168 } });
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.svg'))) { await p.setContent('<body style="margin:0;background:transparent">' + fs.readFileSync(dir + '/' + f, 'utf8')); await p.screenshot({ path: dir + '/' + f.replace('.svg', '.png'), omitBackground: true }); }
await b.close(); })();'''

def main():
    items = []
    with tempfile.TemporaryDirectory() as d:
        rows = []
        for m in NAMES:
            for act, (_, n, _, _) in ACT.items():
                if m == 'camel' and act not in ('idle', 'move'): continue
                svg = ''
                for j in range(n):
                    u = j / n if act in ('idle', 'move') else j / (n - 1)
                    svg += f'<svg x="{j*CELL}" y="0" width="{CELL}" height="{CELL}" viewBox="{VX} {VY} {VW} {VW}">{frag(m, act, u, f"{m}{act}{j}_")}</svg>'
                name = f'{m}_{act}'
                open(f'{d}/{name}.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" style="display:block" width="{20*CELL}" height="{CELL}">{svg}</svg>')
                rows.append((m, act, n, name))
        open(d + '/shot.js', 'w').write(SHOT)
        subprocess.run(['node', d + '/shot.js', d, str(20 * CELL)], check=True)
        for m, act, n, name in rows:
            strip = Image.open(f'{d}/{name}.png').convert('RGBA')
            for j in range(n):
                im = strip.crop((j * CELL, 0, (j + 1) * CELL, CELL))
                items.append((f'{ZH[m]}/{act}/{j:02d}', im, im.getchannel('A').getbbox() or (0, 0, 1, 1)))
    # 由高到低一排一排放
    x = y = h = 0; pos = {}
    for k, im, b in sorted(items, key=lambda t: t[2][1] - t[2][3]):
        w, hh = b[2] - b[0], b[3] - b[1]
        if x + w > WIDTH: x, y, h = 0, y + h + PAD, 0
        pos[k] = (x, y); x += w + PAD; h = max(h, hh)
    sheet = Image.new('RGBA', (WIDTH, y + h)); frames = {}
    for k, im, b in items:
        w, hh = b[2] - b[0], b[3] - b[1]; px, py = pos[k]
        sheet.paste(im.crop(b), (px, py))
        frames[k] = dict(frame=dict(x=px, y=py, w=w, h=hh), rotated=False, trimmed=True, sourceSize=dict(w=CELL, h=CELL), spriteSourceSize=dict(x=b[0], y=b[1], w=w, h=hh))
    os.makedirs(OUT, exist_ok=True)
    sheet.save(OUT + 'mobs.webp', quality=92, alpha_quality=95, method=6)
    json.dump(dict(frames=frames, meta=dict(image='mobs.webp', size=dict(w=WIDTH, h=y + h), scale='1')), open(OUT + 'mobs.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(len(items), '格', sheet.size, os.path.getsize(OUT + 'mobs.webp') // 1024, 'KB')

main()
