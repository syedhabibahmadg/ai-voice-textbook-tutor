"""Fresh, bounded evidence collection. No fixed answers are returned to the app."""
import concurrent.futures,json,time,sqlite3,sys
from pathlib import Path
import httpx
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
from app.providers import canonical_quote
OUT=ROOT/'evaluation/report-current';OUT.mkdir(exist_ok=True)
questions=json.loads((ROOT/'evaluation/bilingual-page100-questions.json').read_text(encoding='utf8'))
db=sqlite3.connect(ROOT/'data/processed/catalog.sqlite3')
for q in questions:
 text=' '.join(r[0] for r in db.execute('select text from chunks where book_id=? and page=?',(q['textbook'],q['evidence_page'])))
 q['source_quote_verified']=canonical_quote(q['evidence_quote']) in canonical_quote(text)
db.close()
def group_run(group):
 rows=[]
 with httpx.Client(base_url=f'http://127.0.0.1:{8000+group}',timeout=180,trust_env=False) as c:
  for i,q in enumerate(questions):
   if (i//2)%3!=group:continue
   row={**q};start=time.monotonic()
   try:
    r=c.post('/api/v1/chat',json={'grade':q['grade'],'subject':q['subject'],'textbook':q['textbook'],'query':q['question'],'language':q['language']})
    row['http_status']=r.status_code
    data=r.json()
    if r.is_success:row.update(answer=data.get('answer'),provider=data.get('provider'),model=data.get('model'),grounded=data.get('grounded'),citations=data.get('citations'),workflow_present=bool(data.get('workflow')))
    else:row['error']=data.get('detail')
   except Exception as e:row['error_type']=type(e).__name__
   row['seconds']=round(time.monotonic()-start,2);rows.append(row)
   (OUT/f'quality-group-{group}.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding='utf8')
   print(q['id'],row.get('http_status',row.get('error_type')),row['seconds'],flush=True)
 return rows
with concurrent.futures.ThreadPoolExecutor(3) as pool:
 rows=[r for batch in pool.map(group_run,range(3)) for r in batch]
(OUT/'quality-responses.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding='utf8')
