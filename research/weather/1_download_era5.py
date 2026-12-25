import s3fs,re,datetime as dt,numpy as np,concurrent.futures as cf,sys,json
import fsspec
from omfiles import OmFileReader
fs=s3fs.S3FileSystem(anon=True,default_block_size=1<<16)
V=['precipitation','wind_gusts_10m','temperature_2m']
r=fs.ls('openmeteo/data/copernicus_era5/precipitation')
ch=sorted(int(re.search(r'chunk_(\d+)',x)[1]) for x in r if 'chunk_' in x)
print(len(ch),ch[:2],ch[-2:],flush=True)
e=lambda c:dt.datetime.utcfromtimestamp(c*504*3600)
print(e(ch[0]),e(ch[-1]),[x[-12:] for x in r if 'year' in x][-3:])
LAT=slice(int((22.5+90)*4),int((25+90)*4)+1);LON=slice(int((120.25+180)*4),int((121.75+180)*4)+1)
def get(v,f,t):
    with OmFileReader.from_fsspec(fs,f'openmeteo/data/copernicus_era5/{v}/{f}') as o: return o[LAT,LON,t]
if len(sys.argv)<2:
    with OmFileReader.from_fsspec(fs,f'openmeteo/data/copernicus_era5/precipitation/chunk_{ch[-1]}.om') as o:print(o.shape,o.chunks)
    import time;t=time.time();a=get('precipitation',f'chunk_{ch[-1]}.om',slice(None));print(a.shape,np.isnan(a).mean(),a.max(),time.time()-t)
else:
    start=dt.datetime(2021,1,1);c0=next(c for c in ch if e(c)>=dt.datetime(2021,1,1)) if e(ch[0])<=dt.datetime(2021,1,22) else None
    jobs=[];
    if c0 is None:
        jobs+=[(v,'year_2021.om',slice(0,8760),dt.datetime(2021,1,1)) for v in V]; use=[c for c in ch if e(c)+dt.timedelta(hours=504)>dt.datetime(2022,1,1)]
    else: use=[c for c in ch if c>=c0]
    jobs+=[(v,f'chunk_{c}.om',slice(None),e(c)) for v in V for c in use]
    def run(j):
        for k in range(4):
            try:return j[0],j[3],get(*j[:3])
            except Exception as x:err=x
        print('FAIL',j[:2],err);return None
    D={v:{} for v in V}
    with cf.ThreadPoolExecutor(12) as ex:
        for q in ex.map(run,jobs):
            if q:
                v,t0,a=q
                for h in range(a.shape[2]):
                    if not np.isnan(a[0,0,h]):D[v][t0+dt.timedelta(hours=h)]=a[:,:,h]
    T=sorted(set.intersection(*[set(D[v]) for v in V]));print(len(T),T[0],T[-1])
    np.savez_compressed('era.npz',t=np.array([x.timestamp() for x in T]),**{v:np.stack([D[v][x] for x in T]).astype('f4') for v in V})
