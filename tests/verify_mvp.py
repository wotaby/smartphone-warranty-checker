import subprocess, sys, os, re
d = os.path.dirname(os.path.abspath(__file__))
p = subprocess.run(['node', os.path.join(d, 'cases.js')], capture_output=True, text=True)
print(p.stdout + p.stderr)
html = open(os.path.join(d, '..', 'index.html'), encoding='utf-8').read()
js = open(os.path.join(d, '..', 'app.js'), encoding='utf-8').read()
ids = re.findall(r'id="(\w+)"', html)
need = ['category','price','months','scenario','acMonthly','carrierMonthly','mobileMonthly','hasCardInsurance','usesDocomo','result']
missing = [i for i in need if i not in ids]
print('UI id check missing:', missing)
print('localStorage key ok:', 'bl046_warranty_checker_v1' in js)
print('badge text ok:', '参考目安（2026年12月時点）' in js)
print('no external URLs:', not re.search(r'https?://', js + html))
ok = not (p.returncode or missing) and 'bl046_warranty_checker_v1' in js
sys.exit(0 if ok else 1)
