import json,glob,sys,numpy as np
per=sys.argv[1];import collections
o=[r for f in sorted(glob.glob(f'r-{per}-*.json')) for r in json.load(open(f))['out']]
x=json.load(open('x.json'));g=np.array(x['gust'])+np.array(x['heavy']);off=35
off=35
ks=[k for k in o[0] if k not in('o','c','base','none')]
O=sorted({r['o'] for r in o});rng=np.random.default_rng(0)
print(len(O),'origins',len({r['c'] for r in o}),'crops')
for b in('arima','stl'):
    q=[r for r in o if r['base']==b and r['none'][0] is not None]
    def M(k,s):return np.mean([r[k][0] for r in s])
    print(b,'none',round(M('none',q),3),'cover',round(np.mean([r['none'][1] for r in q]),3))
    by={w:[r for r in q if r['o']==w] for w in O}
    ty=[w for w in O if max(g[w+off-3:w+off])>1.0]
    for k in ks:
        d=np.array([np.mean([r[k][0]-r['none'][0] for r in by[w]]) for w in O]);
        # 區塊拔靴（連續 8 週）
        L=5 if per=="val" else 8;bs=[np.mean(np.concatenate([d[(s+np.arange(L))%len(d)] for s in rng.integers(0,len(d),int(np.ceil(len(d)/L)))])) for _ in range(2000)]
        base=M('none',q);t=[r for w in ty for r in by[w]]
        cr=collections.defaultdict(list);[cr[r['c']].append(r[k][0]-r['none'][0]) for r in q]
        print(f"  {k:14s} {M(k,q):.3f} {100*d.mean()/base:+.1f}% CI [{100*np.percentile(bs,2.5)/base:+.1f},{100*np.percentile(bs,97.5)/base:+.1f}] crops better {np.mean([np.mean(v)<0 for v in cr.values()]):.0%} | after storm n={len(ty)} {100*(M(k,t)/M('none',t)-1) if t else float('nan'):+.1f}% cov {np.mean([r[k][1] for r in q]):.3f}")
