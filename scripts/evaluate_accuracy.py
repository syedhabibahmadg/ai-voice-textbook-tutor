"""Run textbook benchmark, then import human-reviewed correctness labels.
Usage: python scripts/evaluate_accuracy.py --dataset evaluation/questions.json --output report.json
       python scripts/evaluate_accuracy.py --review report.json
"""
import argparse,json,sys,hashlib,datetime
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'backend'))

def summarize(rows):
    eligible=[r for r in rows if r.get('status')=='completed']
    judged=[r for r in eligible if r.get('judgment') in ['correct','incorrect','unanswered']]
    correct=sum(r['judgment']=='correct' for r in judged)
    return {'total':len(rows),'completed':len(eligible),'errors':len(rows)-len(eligible),'reviewed':len(judged),'correct':correct,'incorrect':sum(r['judgment']=='incorrect' for r in judged),'unanswered':sum(r['judgment']=='unanswered' for r in judged),'review_coverage_percent':round(100*len(judged)/len(rows),2) if rows else 0,'reviewed_accuracy_percent':round(100*correct/len(judged),2) if judged else None,'benchmark_accuracy_percent':round(100*correct/len(rows),2) if rows and len(judged)==len(rows) else None,'retrieval_hit_rate_percent':round(100*sum(r.get('retrieval_hit') is True for r in eligible)/sum(r.get('retrieval_hit') is not None for r in eligible),2) if any(r.get('retrieval_hit') is not None for r in eligible) else None}

def run(dataset,answerer):
    if not isinstance(dataset,list) or not dataset:raise ValueError('Dataset must be a non-empty list')
    ids=set();rows=[]
    for q in dataset:
        for key in ['id','grade','subject','textbook','question','reference_answer','rubric','evidence_quote','evidence_page']:
            if not q.get(key):raise ValueError('Missing '+key)
        if q['id'] in ids:raise ValueError('Duplicate question ID')
        ids.add(q['id'])
        row={**q,'judgment':None,'reviewer':'','review_notes':''}
        try:
            result=answerer(q)
            row.update(status='completed',answer=result.get('answer',''),provider=result.get('provider'),model=result.get('model'),citations=result.get('citations',[]),latency_ms=result.get('latency_ms'),fallback_reason=result.get('fallback_reason'),retrieval_hit=any(c.get('page')==q['evidence_page'] for c in result.get('citations',[])))
        except Exception as e:row.update(status='error',error_type=type(e).__name__,retrieval_hit=None)
        rows.append(row)
    return rows

def main():
    p=argparse.ArgumentParser();p.add_argument('--dataset');p.add_argument('--output');p.add_argument('--review');args=p.parse_args()
    if args.review:
        path=Path(args.review);report=json.loads(path.read_text(encoding='utf8'))
        for row in report['results']:
            if row.get('judgment') not in [None,'correct','incorrect','unanswered']:raise ValueError('Invalid judgment')
            if row.get('judgment') and (not row.get('reviewer','').strip() or not row.get('review_notes','').strip()):raise ValueError('Reviewed answers require reviewer and review_notes')
        report['metrics']=summarize(report['results'])
        path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    else:
        if not args.dataset or not args.output:p.error('--dataset and --output required')
        from app.main import chat,Question
        from app.catalog import books
        from rag.ingest import connect
        data=Path(args.dataset).read_bytes();questions=json.loads(data)
        # Verify references against actual indexed textbook passages before scoring.
        catalog={b['id']:b for b in books()}
        with connect() as db:
            for q in questions:
                b=catalog.get(q['textbook'])
                if not b or b['grade']!=q['grade'] or b['subject']!=q['subject']:raise ValueError('Book/subject mismatch')
                passages=db.execute('SELECT text FROM chunks WHERE book_id=? AND page=?',(q['textbook'],q['evidence_page'])).fetchall()
                norm=lambda t:' '.join(t.split()).casefold()
                if not any(norm(q['evidence_quote']) in norm(r['text']) for r in passages):raise ValueError('Reference quote not found: '+q['id'])
        rows=run(questions,lambda q:chat(Question(grade=q['grade'],subject=q['subject'],textbook=q['textbook'],chapter=q.get('chapter'),query=q['question'],language=q.get('language','English'))))
        report={'schema_version':1,'timestamp_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'dataset_sha256':hashlib.sha256(data).hexdigest(),'scoring':'Human rubric review; retrieval hits are not answer correctness','metrics':summarize(rows),'results':rows}
        Path(args.output).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps(report['metrics'],indent=2))
if __name__=='__main__':main()
