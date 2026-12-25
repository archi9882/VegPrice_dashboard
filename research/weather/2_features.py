import numpy as np,datetime as dt,json
from lunardate import LunarDate
z=np.load('era.npz');d=np.array([(dt.datetime.utcfromtimestamp(x)+dt.timedelta(hours=8)).toordinal() for x in z['t']])
R={};G={}
for q in np.unique(d):
    m=d==q
    if m.sum()==24 or q==d.max():
        R[q]=z['precipitation'][m].sum(0).mean();G[q]=np.sort(z['wind_gusts_10m'][m].max(0).ravel())[-20:].mean()
s=dt.date(2021,1,4).toordinal();W=[]
end=dt.date(2026,12,14).toordinal()
for w in range(s,end+1,7):
    D=[q for q in range(w,w+7) if q in R];W.append((w,sum(R[q] for q in D),max(R[q] for q in D),max(G[q] for q in D),len(D)))
print(W[-1])
w0=np.array([a[0] for a in W]);rain=np.sqrt([a[1] for a in W]);mx=np.array([a[2] for a in W]);g=np.array([a[3] for a in W])
# 氣候值只用驗證期之前（2024-07 以前）估計
ph=2*np.pi*w0/365.25;H=np.column_stack([np.ones(len(w0))]+[f(k*ph) for k in(1,2) for f in(np.sin,np.cos)])
tr=w0<dt.date(2024,7,1).toordinal();b=np.linalg.lstsq(H[tr],rain[tr],rcond=None)[0]
ra=(rain-H@b);ra/=ra[tr].std()
gust=np.maximum(0,g-22)/10;heavy=np.maximum(0,mx-40)/40
hol={}
for n,(m,q) in dict(cny=(1,1),mid=(8,15),ghost=(7,15),dragon=(5,5)).items():hol[n]=[LunarDate(y,m,q).toSolarDate().toordinal() for y in range(2021,2028)]
print({k:[str(dt.date.fromordinal(x)) for x in v] for k,v in hol.items()})
weeks=[int(x) for x in range(s,end+7*30,7)]
def dum(n,off):return [float(any(w<=h+7*off<w+7 for h in hol[n])) for w in weeks]
H={f'{n}{o:+d}':dum(n,o) for n,os in dict(cny=range(-3,4),mid=(-1,0,1),ghost=(-1,0),dragon=(-1,0)).items() for o in os}
json.dump(dict(start=str(dt.date.fromordinal(s)),n=len(W),gust=[round(float(x),3) for x in gust],heavy=[round(float(x),3) for x in heavy],rain=[round(float(x),3) for x in ra],hol=H),open('x.json','w'))
print([(str(dt.date.fromordinal(int(a))),round(float(b),2)) for a,b in zip(w0,gust) if b>0])
