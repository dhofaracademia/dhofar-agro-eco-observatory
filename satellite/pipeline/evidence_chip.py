"""Export reproducible Sentinel-2 evidence, retaining DN bands and footprint mask."""
from pathlib import Path
import json
import numpy as np
import rasterio
from rasterio.transform import from_origin
from PIL import Image
from history_store import ROOT, IDS, STAC, footprints, grids, read, statistics, requests

UNIT, DATE = 'AOU-NJ-000007', '2026-12-08'
DEST = ROOT.parent / 'evidence' / (UNIT + '-' + DATE)
BANDS = ['B04','B03','B02','B08','B11','SCL']


def export(item, load, dest=DEST):
    if item['id'] != IDS[DATE]:
        raise ValueError('Wrong product')
    (x,y,r,t),(h,w),inside = grids({UNIT:footprints(ROOT)[UNIT]})[UNIT]
    pad = 30
    shape = (h+2*pad, w+2*pad)
    bounds = (x-300,y-300,r+300,t+300)
    raw = [load(b, {'context':(bounds,shape,None)}) for b in BANDS]
    mask = np.pad(inside,pad)
    red,green,blue,nir,swir = [a.astype(float)*.0001-.1 for a in raw[:5]]
    valid = np.isin(raw[5],[4,5]) & (red>0) & (nir>0) & (swir>0)
    result = statistics(red,nir,swir,valid & mask,mask)
    dest.mkdir(parents=True, exist_ok=True)
    with rasterio.open(dest/'pixels.tif','w',driver='GTiff',width=shape[1],height=shape[0],
                       count=7,dtype='uint16',compress='deflate',crs=32639,
                       transform=from_origin(bounds[0],bounds[3],10,10)) as dst:
        for i,a in enumerate(raw+[mask],1):
            dst.write(a.astype('uint16'),i)
            dst.set_band_description(i,(BANDS+['footprint'])[i-1])
    rgb = np.clip(np.stack([red,green,blue],axis=-1)/.3,0,1)**.75*255
    ndvi = np.divide(nir-red,nir+red,out=np.zeros(shape),where=valid)
    palette = np.array([[126,73,40],[224,183,119],[251,239,169],[148,201,103],[34,139,70],[0,65,46]])
    colors = np.stack([np.interp(ndvi,[0,.2,.4,.6,.8,1],c) for c in palette.T],axis=-1)
    colors[~valid] = 128
    edge = ~mask & np.logical_or.reduce([np.roll(mask,i,axis=a) for a in (0,1) for i in (-1,1)])
    for name,arr in [('true-colour',rgb),('ndvi',colors)]:
        arr[edge] = [0,224,255]
        Image.fromarray(arr.astype('uint8')).resize((w*8+480,h*8+480),Image.Resampling.NEAREST).save(dest/(name+'.png'))
    info = dict(aou_id=UNIT,date=DATE,source=IDS[DATE],stac=STAC+IDS[DATE],**result,
                reflectance='DN * 0.0001 - 0.1',mask='footprint=1, SCL 4/5, positive red/NIR/SWIR',
                grid='EPSG:32639, 10 m. B11 and SCL resampled from 20 m by nearest neighbour.',
                outline='cyan outside unit',invalid_ndvi='grey',ndvi_palette=dict(zip(['0','.2','.4','.6','.8','1'],palette.tolist())))
    (dest/'measurement.json').write_text(json.dumps(info,indent=2)+'\n')
    print(result)


if __name__ == '__main__':
    response = requests.get(STAC+IDS[DATE],timeout=60)
    response.raise_for_status()
    item = response.json()
    export(item,lambda b,p:read(item,b,p)['context'])
