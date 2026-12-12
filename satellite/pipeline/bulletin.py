"""Render the last 14 days against the preceding 14 in two languages."""
from datetime import date
from html import escape
from pathlib import Path
from statistics import median
import json
import os
import re

APP = Path(__file__).resolve().parents[2]/'app'
DATA = APP/'public/data'


def counts(ledger, registry, end):
    result = dict(green=0, down=0, new=0, gap=0)
    units = {u['aou_id']:u['observations'] for u in ledger['units']}
    latest=None
    for unit in registry['units']:
        first = unit.get('first_seen_date')
        if first and 0 <= (end-date.fromisoformat(first)).days < 14:
            result['new'] += 1
        by_date = {r['date']:r for r in units.get(unit['aou_id'],[])
                   if r.get('series_scope') in ('aou_members_aggregate','aou_pixel_median')
                   and r.get('assessability')=='assessable'
                   and r.get('observation_role') in ('current_observation','historical_observation')
                   and (r.get('valid_area_fraction') or 0)>=.2 and r.get('ndvi') is not None
                   and r.get('tile') and r['date']<=end.isoformat()}
        if by_date:
            latest=max(latest or '',max(by_date))
        by_date={d:r for d,r in by_date.items() if (end-date.fromisoformat(d)).days<28}
        weeks = [[],[]]
        if by_date:
            tile = by_date[max(by_date)]['tile']
            for day,row in by_date.items():
                if row['tile']==tile:
                    weeks[(end-date.fromisoformat(day)).days//14].append(row['ndvi'])
        if min(map(len,weeks))<2:
            result['gap'] += 1
            continue
        delta = round(median(weeks[0])-median(weeks[1]),6)
        if abs(delta)>=.04:
            result['green' if delta>0 else 'down'] += 1
    if result["gap"]==len(registry["units"]):
        return dict(last=latest,recent=bool(latest and (end-date.fromisoformat(latest)).days<14))
    return result


def render(folder,lang,s,stats,end,rid):
    from PIL import Image, ImageDraw, ImageFont
    ar = lang=='ar'
    direction = 'rtl' if ar else 'ltr'
    def digits(v):
        return str(v).translate(str.maketrans('0123456789','٠١٢٣٤٥٦٧٨٩')) if ar else str(v)
    title=s['title']+'  ·  '+digits(end.strftime('%d / %m / %Y'))
    lines=[] if 'last' in stats else [s[k]+' : '+(digits(v) if v is not None else s['na']) for k,v in stats.items()]
    if 'last' in stats:
        lines=[s['sparse' if stats['recent'] else 'none']]
        if stats['last']:lines.append(s['last']+' : '+digits(stats['last']))
    pic=Image.new('RGB',(1080,960),'#f7f4e8')
    draw=ImageDraw.Draw(pic)
    face=os.getenv('BULLETIN_FONT') if ar else None
    def center(y,text,size,fill):
        layout='ltr' if text.startswith('@') else direction
        while True:
            font=ImageFont.truetype(face or 'DejaVuSans-Bold.ttf',size)
            if draw.textlength(text,font=font,direction=layout)<980:break
            size-=1
        draw.text((540,y),text,fill=fill,font=font,anchor='mm',direction=layout)
    draw.rectangle((0,0,1080,170),'#123f32')
    center(84,title,64,'white')
    for i,line in enumerate(lines):
        y=250+148*i
        draw.rounded_rectangle((62,y-58,1018,y+58),26,fill='white')
        center(y,line,60,['#156842','#902b36','#123f32','#614c23'][i])
    center(800,'@DrTariqAlAmri',33,'#123f32')
    center(882,s['note'],39,'#123f32')
    pic.save(folder/(lang+'.png'),optimize=True)
    body=''.join('<p>'+escape(v)+'</p>' for v in lines)
    html=f"""<!doctype html><html lang="{lang}" dir="{direction}"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>{title}</title>
<style>body{{background:#f7f4e8;color:#123f32;max-width:38rem;padding:1rem;margin:auto;font:18px/1.6 'Thmanyah Serif Display','Noto Sans Arabic',Tahoma,system-ui,sans-serif}}h1{{font-size:1.6rem}}p{{background:white;border-radius:1rem;padding:1rem;font-weight:700}}a{{color:inherit}}small{{display:block;margin:1rem 0}}</style>
<main><h1>{title}</h1>{body}<strong>{s['note']}</strong><small>{s['help']}</small>
<a href="{lang}.png" download>{s['image']}</a><small dir="ltr">{rid}</small></main></html>"""
    (folder/(lang+'.html')).write_text(html)


def main():
    pointer=json.loads((DATA/'latest_release.json').read_text())
    rid=pointer['release_id']
    if not re.fullmatch('[a-zA-Z0-9_-]+',rid):raise ValueError('Invalid release')
    def read(path):
        doc=json.loads((DATA/'releases'/rid/path).read_text())
        if doc['release_id']!=rid:raise ValueError('Mixed releases')
        return doc
    end=date.fromisoformat(read('meta/run_meta.json')['observation_date'])
    stats=counts(read('aou/aou_observations.json'),read('aou/aou_registry.json'),end)
    folder=DATA/'bulletins'/rid
    if folder.exists():return
    tmp=folder.with_suffix('.tmp')
    tmp.mkdir(parents=True,exist_ok=True)
    for lang,s in json.loads((APP/'src/i18n/locales/Bulletin.json').read_text()).items():
        render(tmp,lang,s,stats,end,rid)
    tmp.rename(folder)
    print(rid,end,stats)


if __name__=='__main__':
    main()
