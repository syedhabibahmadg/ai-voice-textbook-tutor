"""Bounded arithmetic / degree <= 2 algebra. Never evaluates user code or uses an LLM."""
from .diagram_spec import attach_scene
import ast
import math
import re
from fractions import Fraction as F
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router=APIRouter()

class MathQuestion(BaseModel):
    expression: str=Field(min_length=1,max_length=180)
    language: str=Field(default='English',pattern='^(English|Urdu|Roman Urdu)$')

MESSAGES={
 'English': ['Worked solution','Given problem','Simplify both sides','Move the constant','Divide both sides','Check the answer','Quadratic formula','Calculate the roots','Final result','Follow the calculation on the board.','Substitute the answer into the original equation. Both sides match.','No real roots','The discriminant is negative, so this equation has no real roots.','Simplify the expression','Apply the order of operations','Calculate exactly','Local calculation, not a quoted textbook passage.'],
 'Urdu':['سوال کا پورا حل','دیا ہوا سوال','دونوں طرف آسان کریں','عدد دوسری طرف لے جائیں','دونوں طرف تقسیم کریں','جواب چیک کریں','Quadratic formula','جواب نکالیں','آخری جواب','بورڈ پر ہر قدم کا حساب دیکھیں۔','جواب اصل سوال میں رکھیں۔ دونوں طرف ایک ہی عدد آیا ہے۔','کوئی حقیقی جواب نہیں','Discriminant منفی ہے۔ اس لیے کوئی real root نہیں ہے۔','حساب آسان کریں','پہلے بریکٹ، پھر ضرب اور تقسیم','پورا حساب نکالیں','یہ مقامی حساب ہے، کتاب کا حوالہ نہیں۔'],
 'Roman Urdu':['Sawal ka poora hal','Diya hua sawal','Dono taraf asaan karein','Adad doosri taraf le jayein','Dono taraf taqseem karein','Jawab check karein','Quadratic formula','Jawab nikalein','Aakhri jawab','Board par har qadam ka hisaab dekhein.','Jawab asal sawal mein rakhein. Dono taraf aik hi adad aata hai.','Koi real root nahi','Discriminant manfi hai, is liye koi real root nahi.','Hisaab asaan karein','Pehle brackets, phir zarb aur taqseem','Poora hisaab nikalein','Yeh local hisaab hai, kitab ka hawala nahi.']}

def fmt(v):
    if isinstance(v,F):return str(v.numerator) if v.denominator==1 else f'{v.numerator}/{v.denominator}'
    return f'{v:.8g}'

def bound(poly):
    if any(abs(v.numerator)>10**24 or v.denominator>10**24 for v in poly):raise ValueError('limit')
    return poly

def add(a,b,sign=1):return bound(tuple(x+sign*y for x,y in zip(a,b)))

def multiply(a,b):
    values=[F(0)]*5
    for i,x in enumerate(a):
        for j,y in enumerate(b):values[i+j]+=x*y
    if any(values[3:]):raise ValueError('degree')
    return bound(tuple(values[:3]))

def parse(text):
    node=ast.parse(text,mode='eval')
    if len(list(ast.walk(node)))>90:raise ValueError('limit')
    def visit(n):
        if isinstance(n,ast.Expression):return visit(n.body)
        if isinstance(n,ast.Constant) and type(n.value) in (int,float) and math.isfinite(n.value) and abs(n.value)<=10**9:return (F(str(n.value)),F(0),F(0))
        if isinstance(n,ast.Name) and n.id=='x':return (F(0),F(1),F(0))
        if isinstance(n,ast.UnaryOp) and isinstance(n.op,(ast.USub,ast.UAdd)):
            return tuple(v*(-1 if isinstance(n.op,ast.USub) else 1) for v in visit(n.operand))
        if isinstance(n,ast.BinOp):
            a,b=visit(n.left),visit(n.right)
            if isinstance(n.op,ast.Add):return add(a,b)
            if isinstance(n.op,ast.Sub):return add(a,b,-1)
            if isinstance(n.op,ast.Mult):return multiply(a,b)
            if isinstance(n.op,ast.Div) and not any(b[1:]) and b[0]:return bound(tuple(v/b[0] for v in a))
            if isinstance(n.op,ast.Pow) and not any(b[1:]) and b[0].denominator==1 and 0<=b[0]<=10:
                result=(F(1),F(0),F(0))
                for _ in range(int(b[0])):result=multiply(result,a)
                return result
        raise ValueError('unsupported')
    return visit(node)

def normalize(text):
    text=text.strip().lower().translate(str.maketrans('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'))
    for old,new in [('×','*'),('÷','/'),('−','-'),('²','^2'),('³','^3')]:text=text.replace(old,new)
    text=re.sub(r'^(?:please solve|solve|calculate|حل کریں|حل کرو|حساب کریں)\s*:?\s*','',text)
    for word,symbol in [('x squared','x^2'),('x square','x^2'),('ایکس کا مربع','x^2'),('multiplied by','*'),('divided by','/'),('is equal to','='),('equals','='),('equal to','='),('plus','+'),('minus','-'),('times','*'),('ایکس','x'),('جمع','+'),('منفی','-'),('ضرب','*'),('تقسیم','/'),('برابر','=')]:
        text=re.sub(r'(?<!\w)'+re.escape(word)+r'(?!\w)',symbol,text)
    # Urdu ASR can join the spoken operator 'جمع تین' into 'جماعتین'.
    # Repair only inside an explicit x equation, never in ordinary textbook prose.
    if 'x' in text and '=' in text:text=re.sub(r'جماع\s*تین','+ 3',text)
    for value,(english,urdu) in enumerate(zip(['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'],['صفر','ایک','دو','تین','چار','پانچ','چھ','سات','آٹھ','نو','دس','گیارہ','بارہ','تیرہ','چودہ','پندرہ','سولہ','سترہ','اٹھارہ','انیس','بیس'])):
        text=re.sub(r'(?<!\w)(?:'+english+'|'+urdu+r')(?!\w)',str(value),text)
    text=re.sub(r'\s+','',text).replace('^','**')
    if not re.fullmatch(r'[0-9x.+*/()=\-]+',text):raise ValueError('unsupported')
    text=re.sub(r'(\d|\))(?=x|\()',r'\1*',text)
    return re.sub(r'x(?=\()',r'x*',text)

def poly_text(poly):
    c,b,a=poly
    terms=[]
    for v,suffix in [(a,'x²'),(b,'x'),(c,'')]:
        if not v:continue
        body=(fmt(abs(v)) if not suffix or abs(v)!=1 else '')+suffix
        terms.append(('-' if v<0 else '+' if terms else '')+body)
    return ' '.join(terms) or '0'

TEACHING={
 'English':{1:'Start with the original numbers and symbols. Keep both sides of the equation unchanged.',2:'Expand brackets and combine like terms on each side.',3:'Subtract the same terms from both sides. This keeps the equation balanced and isolates the term containing x.',4:'Divide both sides by the coefficient of x. This leaves x on its own.',6:'Read a, b and c from ax² + bx + c = 0. Calculate the discriminant, then use the quadratic formula.',7:'Use both the plus and minus signs in the quadratic formula. A repeated root is listed once.',14:'Work inside brackets first. Then calculate powers, multiplication and division before addition and subtraction.',15:'Calculate this operation using exact fractions. Carry the result into the next operation.'},
 'Urdu':{1:'اصل سوال کے عدد اور نشان دیکھیں۔ ابھی دونوں طرف کچھ نہیں بدلنا۔',2:'بریکٹ کھولیں۔ ایک جیسے حصے آپس میں جمع کریں۔',3:'دونوں طرف سے ایک ہی حصہ نکالیں۔ اس طرح برابری قائم رہتی ہے اور x والا حصہ الگ ہوتا ہے۔',4:'x کے ساتھ جو عدد ضرب ہو رہا ہے، دونوں طرف اسی سے تقسیم کریں۔ اب x اکیلا رہ جائے گا۔',6:'پہلے ax² + bx + c = 0 سے a، b اور c دیکھیں۔ پھر Discriminant نکال کر Quadratic formula میں رکھیں۔',7:'Formula میں جمع اور منفی، دونوں نشان استعمال کریں۔ ایک جواب دو بار آئے تو اسے ایک ہی بار لکھیں۔',14:'پہلے بریکٹ کا حساب کریں۔ پھر طاقت، ضرب اور تقسیم کریں۔ آخر میں جمع اور منفی کریں۔',15:'اس حصے کا حساب کریں۔ کسر کو پورا رکھیں، پھر یہی جواب اگلے حصے میں استعمال کریں۔'},
 'Roman Urdu':{1:'Asal sawal ke adad aur nishan dekhein. Abhi dono taraf kuch nahi badalna.',2:'Brackets kholein. Aik jaise hisse aapas mein jama karein.',3:'Dono taraf se aik hi hissa nikalein. Barabari qaim rahegi aur x wala hissa alag hoga.',4:'x ke sath jo adad zarb ho raha hai, dono taraf usi se taqseem karein. Ab x akela reh jayega.',6:'ax² + bx + c = 0 se a, b aur c dekhein. Phir discriminant nikal kar quadratic formula mein rakhein.',7:'Formula mein plus aur minus dono nishan istemal karein. Aik jawab do baar aaye to aik baar likhein.',14:'Pehle brackets ka hisaab karein. Phir powers, zarb aur taqseem, aakhir mein jama aur manfi karein.',15:'Is hisse ka hisaab exact fraction mein karein. Phir yahi jawab agle hisse mein rakhein.'}
}

def arithmetic_working(text):
    lines=[]
    def visit(node):
        if isinstance(node,ast.BinOp):
            visit(node.left);visit(node.right)
            a=parse(ast.unparse(node.left))[0];b=parse(ast.unparse(node.right))[0]
            op={ast.Add:'+',ast.Sub:'−',ast.Mult:'×',ast.Div:'÷',ast.Pow:'^'}[type(node.op)]
            lines.append(f'({fmt(a)}) {op} ({fmt(b)}) = {fmt(parse(ast.unparse(node))[0])}')
        elif isinstance(node,ast.UnaryOp):visit(node.operand)
    visit(ast.parse(text,mode='eval').body)
    return lines

def solve(expression,language='English'):
    text=normalize(expression)
    m=MESSAGES[language];steps=[]
    def step(index,formula,detail=None):
        explanation=detail or TEACHING[language].get(index,m[9])
        steps.append(dict(label=m[index],detail=explanation,explanation=explanation+' '+formula,formula=formula,source_id='math:calculation',shape='document',visual='none'))
    def result(value,roots=None,poly=None,verified=True):
        graph=None
        if poly and any(poly[1:]):
            span=min(100,max(5,max([abs(float(v)) for v in (roots or [])]+[0])+2))
            points=[dict(x=round(-span+2*span*i/80,8),y=float(poly[0]+poly[1]*F(str(-span+2*span*i/80))+poly[2]*F(str(-span+2*span*i/80))**2)) for i in range(81)]
            graph=dict(points=points,xMin=-span,xMax=span,yMin=min(0,min(p['y'] for p in points)),yMax=max(0,max(p['y'] for p in points)),roots=[float(v) for v in (roots or [])],equation='y = '+poly_text(poly))
        intro={'English':'We will solve this problem one step at a time. Follow the working, then check the result.','Urdu':'ہم اس سوال کو چھوٹے حصوں میں حل کریں گے۔ ہر قدم کا حساب دیکھیں، پھر جواب چیک کریں۔','Roman Urdu':'Hum is sawal ko chhote hisson mein hal karein ge. Har qadam ka hisaab dekhein, phir jawab check karein.'}[language]
        conclusion={'English':f'The calculated result is {value}. The working above shows how we reached this result.','Urdu':f'حساب سے جواب {value} آیا ہے۔ اوپر کے قدم بتاتے ہیں کہ یہ جواب کیسے نکلا۔','Roman Urdu':f'Hisaab se jawab {value} aaya hai. Upar ke qadam batate hain ke yeh jawab kaise nikla.'}[language]
        workflow=dict(kind='flow',subject='mathematics',title=m[0],introduction=intro,conclusion=conclusion,complete_sections=True,steps=steps)
        attach_scene(workflow,None,{'math:calculation':{'text':expression}},language,expression)
        if 'x' in text and text.count('=')==1:
            lp,rp=parse(text.split('=')[0]),parse(text.split('=')[1])
            if lp[2]==rp[2]==rp[1]==0 and lp[1].denominator==1 and 1<=lp[1]<=4 and lp[0].denominator==rp[0].denominator==1 and 0<=lp[0]<=6 and 0<=rp[0]<=12:
                root=(rp[0]-lp[0])/lp[1]
                if root.denominator==1 and 0<=root<=12:workflow['simulation']={'kind':'balance','mode':'calculated','values':{'coefficient':int(lp[1]),'constant':int(lp[0]),'rhs':int(rp[0]),'solution':int(root)}}
        return dict(answer=intro+'\n\n'+'\n\n'.join(f"{i+1}. {s['label']}\n{s['formula']}\n{s['detail']}" for i,s in enumerate(steps))+'\n\n'+{'Urdu':'خلاصہ','Roman Urdu':'Khulasa'}.get(language,'Conclusion')+'\n'+conclusion,result=value,verified=verified,mode='local_math',notice=m[16],graph=graph,workflow=workflow)
    step(1,expression.strip())
    if '=' not in text:
        p=parse(text)
        if any(p[1:]):raise ValueError('equation_required')
        step(14,text.replace('**','^'))
        for line in arithmetic_working(text):step(15,line)
        step(8,fmt(p[0]))
        return result(fmt(p[0]))
    if text.count('=')!=1:raise ValueError('unsupported')
    left,right=text.split('=');l,r=parse(left),parse(right);p=add(l,r,-1);c,b,a=p
    step(2,poly_text(l)+' = '+poly_text(r))
    if not a:
        if not b:
            value='All real x' if not c else 'No solution'
            if language=='Urdu':value='ہر real x جواب ہے' if not c else 'کوئی جواب نہیں'
            elif language=='Roman Urdu':value='Har real x jawab hai' if not c else 'Koi jawab nahi'
            step(8,value);return result(value)
        root=-c/b
        step(3,f'{fmt(b)}x = {fmt(-c)}')
        step(4,f'x = ({fmt(-c)}) / ({fmt(b)}) = {fmt(root)}')
        lv=sum(v*root**i for i,v in enumerate(l));rv=sum(v*root**i for i,v in enumerate(r))
        assert lv==rv
        step(5,f'{fmt(lv)} = {fmt(rv)}',m[10])
        return result('x = '+fmt(root),[root],p)
    step(3,poly_text(p)+' = 0')
    d=b*b-4*a*c
    step(6,f'D = b² - 4ac = {fmt(d)}\nx = (-b ± √D) / (2a)')
    if d<0:
        step(11,f'D = {fmt(d)} < 0',m[12]);return result(m[11],[],p)
    n=math.isqrt(d.numerator);den=math.isqrt(d.denominator)
    sqrt=F(n,den) if n*n==d.numerator and den*den==d.denominator else math.sqrt(float(d))
    roots=list(dict.fromkeys([(-b+sqrt)/(2*a),(-b-sqrt)/(2*a)]))
    value=', '.join('x = '+fmt(x) for x in roots)
    step(7,value)
    residuals=[float(c+b*x+a*x*x) for x in roots]
    verified=all(abs(v)<=1e-7*max(1,abs(float(c)),abs(float(b*x)),abs(float(a*x*x))) for x,v in zip(roots,residuals))
    if not verified:raise ValueError('precision')
    step(5,'; '.join(f'x = {fmt(x)} → residual ≈ {fmt(v)}' for x,v in zip(roots,residuals)),m[10])
    return result(value,roots,p,verified)

@router.post('/api/v1/math/solve')
def math_solve(q:MathQuestion):
    try:return solve(q.expression,q.language)
    except (ValueError,SyntaxError,ZeroDivisionError,OverflowError,RecursionError):
        message={'Urdu':'ابھی عددی حساب، کسر اور x والی linear یا quadratic equation لکھیں۔ مثال: 2x+3=11۔','Roman Urdu':'Abhi numeric hisaab, fractions aur x wali linear ya quadratic equation likhein. Misal: 2x+3=11.'}.get(q.language,'Enter arithmetic, fractions, or a linear/quadratic equation in x, for example 2x+3=11. Functions and higher-degree equations are not supported yet.')
        raise HTTPException(422,message)
