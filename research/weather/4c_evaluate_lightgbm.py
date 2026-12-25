import pandas as pd,numpy as np,sys,json,glob
per=sys.argv[1];d=pd.read_parquet(f'ml-{per}.pq').dropna(subset=['act'])
d['e']=np.abs(np.exp(d.pred)-np.exp(d.act))/d.sc
w=d.pivot_table(index=['o','h','c'],columns='set',values='e');w['st']=d[d.set=='none'].set_index(['o','h','c']).st
b=[]
for f in glob.glob('d-*.json'):
    for r in json.load(open(f)):
        for h in range(8):b.append((r['o'],h,r['c'],r['arima'][h],r['stl'][h]))
if b:
    b=pd.DataFrame(b,columns=['o','h','c','arima','stl']).set_index(['o','h','c']);n=d.pivot_table(index=['o','h','c'],columns='set',values='pred');q=d[d.set=='none'].set_index(['o','h','c'])
    j=w.join(b,how='left')
    for k in('arima','stl'):w[k]=np.abs(np.exp(j[k])-np.exp(q.act))/q.sc
    j['avg2']=(j.arima+j.stl)/2;w['ARIMA+STL平均']=np.abs(np.exp(j.avg2)-np.exp(q.act))/q.sc
    for s in('none','節慶','天氣','天氣節慶'):
        for k in('stl','avg2'):w[f'{s}&{k}']=np.abs(np.exp((n[s]+j[k])/2)-np.exp(q.act))/q.sc
rng=np.random.default_rng(1);O=w.index.get_level_values(0).unique()
def cmp(a,ref,m=None):
    x=(w[a]-w[ref]) if m is None else (w[a]-w[ref])[m];r=w[ref] if m is None else w[ref][m];t=x.groupby(level=0).mean().values;bs=[np.concatenate([t[(s+np.arange(8))%len(t)] for s in rng.integers(0,len(t),-(-len(t)//8))]).mean() for _ in range(3000)]
    return f"{100*x.mean()/r.mean():+.1f}% [{100*np.percentile(bs,2.5)/r.mean():+.1f},{100*np.percentile(bs,97.5)/r.mean():+.1f}]"
print(len(O),'origins');print(w.drop(columns='st').mean().round(3).to_string())
for a in('天氣','節慶','天氣節慶'):
    print(a,'vs none 全部',cmp(a,'none'),'颱風豪雨後',cmp(a,'none',w.st>.8),'crops better',f"{((w[a]-w['none']).groupby(level=2).mean()<0).mean():.0%}",'h1-2',cmp(a,'none',w.index.get_level_values(1)<2))
w=w.dropna(subset=['stl']) if 'stl' in w else w
if 'stl' in w:
    print(w.groupby(level=0).size().size,'org');print(w.drop(columns='st').mean().round(3).to_string())
    best=w[['arima','stl']].groupby(level=2).mean()
    for a in w.columns.drop('st'):
        if a!='stl':print(a,'vs stl',cmp(a,'stl'))
