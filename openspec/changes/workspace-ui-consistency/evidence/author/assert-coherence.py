import json,sys
data=json.load(open(sys.argv[1]))
baseline=next(x for x in data['results'] if x['view']=='strategy')
failures=[]
for entry in data['results']:
    for label,actual,expected in [
        ('navigation width',entry['nav']['width'],baseline['nav']['width']),
        ('main origin',entry['main']['x'],baseline['main']['x']),
        ('sidebar style',entry['sidebar'],baseline['sidebar']),
        ('topbar style',entry['topbar'],baseline['topbar']),
        ('root palette',entry['tokens'],baseline['tokens']),
    ]:
        if actual!=expected:failures.append({'view':entry['view'],'mismatch':label,'actual':actual,'expected':expected})
print(json.dumps({'failures':failures,'routes':len(data['results'])},ensure_ascii=False,indent=2))
assert not failures,'Public shell/theme differs by route'
