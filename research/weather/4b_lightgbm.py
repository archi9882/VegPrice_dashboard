import json,sys,numpy as np,pandas as pd,lightgbm as lgb,datetime as dt
A,B=(148,216) if sys.argv[1]=='val' else (224,268)
J=json.load(open('../../data/history.json'))['rows'];x=json.load(open('x.json'));off=35;N=276;H=8
cr=[r for r in J if sum(v!='' for v in r['每週均價'].split(','))>=249 and r['每週均價'].split(',')[0]!='' and r['每週均價'].split(',')[-1]!='']
P=np.array([[np.log(float(v)) if v else np.nan for v in r['每週均價'].split(',')] for r in cr]);V=np.array([[np.log1p(float(v)) if v else 0 for v in r['每週公噸'].split(',')] for r in cr])
raw=P.copy();F=pd.DataFrame(P.T).ffill().values.T;C=len(cr)
cat=pd.factorize(np.array([r['作物名稱'].split('-')[0] for r in cr]))[0]
g=np.array(x['gust']);hv=np.array(x['heavy']);rn=np.array(x['rain']);mo=np.array([(dt.date.fromisoformat(x['start'])+dt.timedelta(7*i)).month for i in range(len(g))])
st=np.minimum(3,np.where((mo>=5)&(mo<=11),np.maximum(0,g-.4)+hv,0)) # 颱風豪雨指標，排除冬季季風
mk=np.nanmean(F-np.nanmean(F[:,:120],1,keepdims=True),0) # 市場整體水準
hol=x['hol']
def feats(o,h):
    d={};y=F[:,:o];last=y[:,-1]
    for l in(1,2,3,4,8,13,26):d[f'd{l}']=last-y[:,-1-l]
    m=np.array([o+h-52*k for k in range(1,6) if o+h-52*k>=1]);m0=np.array([o-1-52*k for k in range(1,6) if o-1-52*k>=1])
    sm=lambda c:np.mean([F[:,max(0,c-j):c+j+1].mean(1) for j in(1,)],0)
    d['sgap']=np.mean([sm(k) for k in m],0)-last;d['sdiff']=np.mean([sm(a) for a in m],0)-np.mean([sm(b) for b in m0],0)
    d['y1']=F[:,o+h-52]-F[:,o-1-52];d['lev']=last-y[:,-52:].mean(1);d['sd']=np.diff(y[:,-52:],axis=1).std(1);d['mk1']=np.full(C,mk[o-1]-mk[o-2]);d['mk4']=np.full(C,mk[o-1]-mk[o-5])
    d['mlev']=np.full(C,mk[o-1]-mk[o-53:o-1].mean());d['vol']=V[:,o-1]-V[:,o-13:o].mean(1);d['cat']=cat;d['crop']=np.arange(C);w=(o+h)/52.18*2*np.pi;d['s']=np.full(C,np.sin(w));d['c']=np.full(C,np.cos(w));d['h']=np.full(C,h)
    k=o+off
    for l in range(1,7):d[f'W_st{l}']=np.full(C,st[k-l])
    d['W_st4']=np.full(C,st[k-4:k].sum());d['W_st8']=np.full(C,st[k-8:k].sum())
    for a,b in((1,1),(1,2),(1,4),(4,8)):d[f'W_r{a}{b}']=np.full(C,rn[k-b:k-a+1].mean())
    d['W_stv']=st[k-3:k].sum()*(last-y[:,-5:-1].mean(1))
    for n,os in dict(cny=range(-3,4),mid=(-1,0,1),ghost=(-1,0)).items():
        t=[i for i in range(len(hol[n+'+0'])) if hol[n+'+0'][i]];T=k+h;d['H_'+n]=np.full(C,min((T-i for i in t),key=abs) if t else 99).clip(-8,8);d['H0_'+n]=np.full(C,min((k-1-i for i in t),key=abs)).clip(-8,8)
    return pd.DataFrame(d)
cache={}
def get(o,h):
    if (o,h) not in cache:cache[o,h]=feats(o,h)
    return cache[o,h]
sets={'none':lambda c:c[0]!='W' and c[:2] not in('H_','H0'),'天氣':lambda c:c[:2] not in('H_','H0'),'節慶':lambda c:c[0]!='W','天氣節慶':lambda c:True}
rows=[];S=8
for o0 in range(A,B+1,S):
    tr=[(o,h) for o in range(60,o0) for h in range(H) if o+h<o0]
    X=pd.concat([get(*t) for t in tr],ignore_index=True);last=np.concatenate([F[:,t[0]-1] for t in tr]);Y=np.concatenate([raw[:,t[0]+t[1]] for t in tr])-last;sd=X['sd'].values.clip(.03);ok=~np.isnan(Y);yy=np.clip(Y/sd,-8,8)
    for name,f in sets.items():
        cols=[c for c in X if f(c)];p=0
        for seed in range(2):
            m=lgb.train(dict(objective='l1',learning_rate=.05,num_leaves=31,min_data_in_leaf=200,feature_fraction=.6,bagging_fraction=.6,bagging_freq=1,lambda_l2=10,verbose=-1,num_threads=int(sys.argv[2]),seed=seed),lgb.Dataset(X.loc[ok,cols],yy[ok]),150)
            p=p+np.array([m.predict(get(o,h)[cols])*get(o,h)['sd'].clip(.03) for o in range(o0,min(o0+S,B+1)) for h in range(H)])/2
        i=0
        for o in range(o0,min(o0+S,B+1)):
            for h in range(H):
                rows.append(pd.DataFrame(dict(o=o,h=h,c=[r['作物名稱'] for r in cr],set=name,pred=F[:,o-1]+p[i],act=raw[:,o+h],sc=np.abs(np.diff(np.exp(F[:,:o]),axis=1)).mean(1),st=st[o+off-3:o+off].max(),stf=st[o+off:o+off+8].max() if o+off<len(st) else 0)));i+=1
    print(o0,len(X),flush=True)
pd.concat(rows).to_parquet(f'ml-{sys.argv[1]}.pq')
