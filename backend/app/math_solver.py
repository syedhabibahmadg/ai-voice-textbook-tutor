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
    language: str=Field(default='English',pattern='^(English|Urdu|Roman Urdu|Punjabi)$')

MESSAGES={
 'English': ['Worked solution','Given problem','Simplify both sides','Move the constant','Divide both sides','Check the answer','Quadratic formula','Calculate the roots','Final result','Follow the calculation on the board.','Substitute the answer into the original equation. Both sides match.','No real roots','The discriminant is negative, so this equation has no real roots.','Simplify the expression','Apply the order of operations','Calculate exactly','Local calculation, not a quoted textbook passage.'],
 'Urdu':['سوال کا پورا حل','دیا ہوا سوال','دونوں طرف آسان کریں','عدد دوسری طرف لے جائیں','دونوں طرف تقسیم کریں','جواب چیک کریں','Quadratic formula','جواب نکالیں','آخری جواب','بورڈ پر ہر قدم کا حساب دیکھیں۔','جواب اصل سوال میں رکھیں۔ دونوں طرف ایک ہی عدد آیا ہے۔','کوئی حقیقی جواب نہیں','Discriminant منفی ہے۔ اس لیے کوئی real root نہیں ہے۔','حساب آسان کریں','پہلے بریکٹ، پھر ضرب اور تقسیم','پورا حساب نکالیں','یہ مقامی حساب ہے، کتاب کا حوالہ نہیں۔'],
 'Roman Urdu':['Sawal ka poora hal','Diya hua sawal','Dono taraf asaan karein','Adad doosri taraf le jayein','Dono taraf taqseem karein','Jawab check karein','Quadratic formula','Jawab nikalein','Aakhri jawab','Board par har qadam ka hisaab dekhein.','Jawab asal sawal mein rakhein. Dono taraf aik hi adad aata hai.','Koi real root nahi','Discriminant manfi hai, is liye koi real root nahi.','Hisaab asaan karein','Pehle brackets, phir zarb aur taqseem','Poora hisaab nikalein','Yeh local hisaab hai, kitab ka hawala nahi.']}

MESSAGES['Punjabi'] = [
    'ਸਵਾਲ ਦਾ ਹੱਲ', 'ਦਿੱਤਾ ਸਵਾਲ', 'ਦੋਵੇਂ ਪਾਸੇ ਸੌਖੇ ਕਰੋ', 'ਸਥਿਰ ਅੰਕ ਦੂਜੇ ਪਾਸੇ ਲਿਜਾਓ',
    'ਦੋਵੇਂ ਪਾਸਿਆਂ ਨੂੰ ਵੰਡੋ', 'ਜਵਾਬ ਦੀ ਜਾਂਚ ਕਰੋ', 'ਦੋਘਾਤੀ ਸਮੀਕਰਨ ਦਾ ਸੂਤਰ', 'ਮੂਲ ਕੱਢੋ',
    'ਅੰਤਿਮ ਜਵਾਬ', 'ਹਰ ਕਦਮ ਦਾ ਹਿਸਾਬ ਵੇਖੋ।', 'ਜਵਾਬ ਨੂੰ ਮੂਲ ਸਮੀਕਰਨ ਵਿੱਚ ਰੱਖੋ। ਦੋਵੇਂ ਪਾਸੇ ਬਰਾਬਰ ਹਨ।',
    'ਕੋਈ ਵਾਸਤਵਿਕ ਮੂਲ ਨਹੀਂ', 'ਵਿਵਿਕਤਕ ਰਿਣਾਤਮਕ ਹੈ, ਇਸ ਲਈ ਕੋਈ ਵਾਸਤਵਿਕ ਮੂਲ ਨਹੀਂ ਹੈ।',
    'ਵਿਅੰਜਕ ਸੌਖਾ ਕਰੋ', 'ਗਣਿਤਕ ਕਿਰਿਆਵਾਂ ਦਾ ਕ੍ਰਮ ਵਰਤੋ', 'ਸਹੀ ਮੁੱਲ ਕੱਢੋ', 'ਇਹ ਸਵਾਲ ਦੇ ਅੰਕਾਂ ਤੋਂ ਕੀਤਾ ਹਿਸਾਬ ਹੈ।',
]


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
        if isinstance(n,ast.Constant) and type(n.value) in (int,float) and math.isfinite(n.value) and abs(n.value)<=10**9:return bound((F(ast.get_source_segment(text,n)),F(0),F(0)))
        if isinstance(n,ast.Name) and n.id=='x':return (F(0),F(1),F(0))
        if isinstance(n,ast.UnaryOp) and isinstance(n.op,(ast.USub,ast.UAdd)):
            return tuple(v*(-1 if isinstance(n.op,ast.USub) else 1) for v in visit(n.operand))
        if isinstance(n,ast.BinOp):
            a,b=visit(n.left),visit(n.right)
            if isinstance(n.op,ast.Add):return add(a,b)
            if isinstance(n.op,ast.Sub):return add(a,b,-1)
            if isinstance(n.op,ast.Mult):return multiply(a,b)
            if isinstance(n.op,ast.Div) and not any(b):raise ZeroDivisionError()
            if isinstance(n.op,ast.Div) and not any(b[1:]) and b[0]:return bound(tuple(v/b[0] for v in a))
            if isinstance(n.op,ast.Pow) and not any(b[1:]) and b[0].denominator==1 and 0<=b[0]<=10:
                if not any(a) and not b[0]:raise ValueError('undefined')
                result=(F(1),F(0),F(0))
                for _ in range(int(b[0])):result=multiply(result,a)
                return result
        raise ValueError('unsupported')
    return visit(node)

def normalize(text):
    text=text.strip().lower().translate(str.maketrans('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩੦੧੨੩੪੫੬੭੮੯','012345678901234567890123456789'))
    for old,new in [('×','*'),('÷','/'),('−','-'),('²','^2'),('³','^3')]:text=text.replace(old,new)
    text=text.rstrip(' ?؟۔.!').replace('؛',';').replace('،',',')
    text=re.sub(r'^(?:(?:can you|could you|please|solve(?: for x)?|what is|calculate|find the value of|evaluate|the equation|حل کریں|حل کرو|حساب کریں|براہ کرم)\b[\s,:]*)+','',text)
    text=re.sub(r'[\s,]*(?:step by step|for x|please|کو حل کریں|حل کریں|حل کرو|کیا ہے|کتنا ہے|کتنے ہیں|hal karo|solve karo)$','',text).strip()
    text=re.sub(r'^(?:(?:find )?(?:the )?derivative of|differentiate|d\s*/\s*dx)\s*','d:',text)
    for word,symbol in [('برابر ہے','='),('کے برابر','='),('وائی','y'),('ex','x'),('jama','+'),('zarb','*'),('taqseem','/'),('barabar','=')]:
        text=re.sub(r'(?<!\w)'+word+r'(?!\w)',symbol,text)
    for word,symbol in [('x squared','x^2'),('x square','x^2'),('ایکس کا مربع','x^2'),('multiplied by','*'),('divided by','/'),('is equal to','='),('equals','='),('equal to','='),('plus','+'),('minus','-'),('times','*'),('ایکس','x'),('جمع','+'),('منفی','-'),('ضرب','*'),('تقسیم','/'),('برابر','=')]:
        text=re.sub(r'(?<!\w)'+re.escape(word)+r'(?!\w)',symbol,text)
    # Urdu ASR can join the spoken operator 'جمع تین' into 'جماعتین'.
    # Repair only inside an explicit x equation, never in ordinary textbook prose.
    if 'x' in text and '=' in text:text=re.sub(r'جماع\s*تین','+ 3',text)
    for value,(english,urdu) in enumerate(zip(['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'],['صفر','ایک','دو','تین','چار','پانچ','چھ','سات','آٹھ','نو','دس','گیارہ','بارہ','تیرہ','چودہ','پندرہ','سولہ','سترہ','اٹھارہ','انیس','بیس'])):
        text=re.sub(r'(?<!\w)(?:'+english+'|'+urdu+r')(?!\w)',str(value),text)
    text=re.sub(r'(?<=\d)\s*x\s*(?=\d)','*',text)
    text=re.sub(r'(?<=\d)\s*(?:squared|کا مربع)\b','^2',text)
    if text.count('=')==2:
        text=re.sub(r'\s+(?:and|اور)\s+|[\n,;]+',';',text)
    percent=re.fullmatch(r'(\d+(?:\.\d+)?)\s*(?:%|percent)\s*of\s*(\d+(?:\.\d+)?)',text)
    ur_percent=re.fullmatch(r'(\d+(?:\.\d+)?)\s*(?:کا|کے)\s*(\d+(?:\.\d+)?)\s*(?:%|فیصد)',text)
    if percent or ur_percent:
        a,b=percent.groups() if percent else ur_percent.groups()[::-1]
        text=f'({a}/100)*{b}'
    if re.search(r'\d\s+\d',text):raise ValueError('missing_operator')
    text=re.sub(r'\s+','',text).replace('^','**')
    if not re.fullmatch(r'(?:d:)?[0-9xy.+*/();=\-]+',text):raise ValueError('unsupported')
    text=re.sub(r'(\d|\))(?=[xy]|\()',r'\1*',text)
    return re.sub(r'([xy])(?=\()',r'\1*',text)


def affine(text):
    # Exact coefficients of x, y and the constant. Reject nonlinear products.
    node=ast.parse(text,mode='eval')
    if len(list(ast.walk(node)))>90:raise ValueError('limit')
    def visit(n):
        if isinstance(n,ast.Name) and n.id in ('x','y'):
            return (F(n.id=='x'),F(n.id=='y'),F(0))
        if isinstance(n,ast.Constant):
            return (F(0),F(0),parse(ast.get_source_segment(text,n))[0])
        if isinstance(n,ast.UnaryOp) and isinstance(n.op,(ast.UAdd,ast.USub)):
            return tuple((-v if isinstance(n.op,ast.USub) else v) for v in visit(n.operand))
        if isinstance(n,ast.BinOp):
            a,b=visit(n.left),visit(n.right)
            if isinstance(n.op,(ast.Add,ast.Sub)):
                return add(a,b,-1 if isinstance(n.op,ast.Sub) else 1)
            if isinstance(n.op,ast.Mult):
                if any(b[:2]):a,b=b,a
                if not any(b[:2]):return bound(tuple(v*b[2] for v in a))
            if isinstance(n.op,ast.Div) and not any(b[:2]):
                return bound(tuple(v/b[2] for v in a))
        raise ValueError('linear_required')
    return visit(node.body)


def system_rows(text):
    equations=text.split(';')
    if len(equations)!=2 or any(eq.count('=')!=1 for eq in equations):raise ValueError('two_equations')
    rows=[]
    for eq in equations:
        left,right=eq.split('=')
        a,b,c=add(affine(left),affine(right),-1)
        rows.append((a,b,-c))
    return rows


def display(text):
    return text.replace('**','^').replace('*',' × ').replace(';','\n')


def poly_text(poly):
    c,b,a=poly
    terms=[]
    for v,suffix in [(a,'x²'),(b,'x'),(c,'')]:
        if not v:continue
        body=(fmt(abs(v)) if not suffix or abs(v)!=1 else '')+suffix
        terms.append(('-' if v<0 else '+' if terms else '')+body)
    return re.sub(r' ([+-])',r' \1 ',' '.join(terms)) or '0'

TEACHING={
 'English':{1:'Start with the original numbers and symbols. Keep both sides of the equation unchanged.',2:'Expand brackets and combine like terms on each side.',3:'Subtract the same terms from both sides. This keeps the equation balanced and isolates the term containing x.',4:'Divide both sides by the coefficient of x. This leaves x on its own.',6:'Read a, b and c from ax² + bx + c = 0. Calculate the discriminant, then use the quadratic formula.',7:'Use both the plus and minus signs in the quadratic formula. A repeated root is listed once.',14:'Work inside brackets first. Then calculate powers, multiplication and division before addition and subtraction.',15:'Calculate this operation using exact fractions. Carry the result into the next operation.'},
 'Urdu':{1:'اصل سوال کے عدد اور نشان دیکھیں۔ ابھی دونوں طرف کچھ نہیں بدلنا۔',2:'بریکٹ کھولیں۔ ایک جیسے حصے آپس میں جمع کریں۔',3:'دونوں طرف سے ایک ہی حصہ نکالیں۔ اس طرح برابری قائم رہتی ہے اور x والا حصہ الگ ہوتا ہے۔',4:'x کے ساتھ جو عدد ضرب ہو رہا ہے، دونوں طرف اسی سے تقسیم کریں۔ اب x اکیلا رہ جائے گا۔',6:'پہلے ax² + bx + c = 0 سے a، b اور c دیکھیں۔ پھر Discriminant نکال کر Quadratic formula میں رکھیں۔',7:'Formula میں جمع اور منفی، دونوں نشان استعمال کریں۔ ایک جواب دو بار آئے تو اسے ایک ہی بار لکھیں۔',14:'پہلے بریکٹ کا حساب کریں۔ پھر طاقت، ضرب اور تقسیم کریں۔ آخر میں جمع اور منفی کریں۔',15:'اس حصے کا حساب کریں۔ کسر کو پورا رکھیں، پھر یہی جواب اگلے حصے میں استعمال کریں۔'},
 'Roman Urdu':{1:'Asal sawal ke adad aur nishan dekhein. Abhi dono taraf kuch nahi badalna.',2:'Brackets kholein. Aik jaise hisse aapas mein jama karein.',3:'Dono taraf se aik hi hissa nikalein. Barabari qaim rahegi aur x wala hissa alag hoga.',4:'x ke sath jo adad zarb ho raha hai, dono taraf usi se taqseem karein. Ab x akela reh jayega.',6:'ax² + bx + c = 0 se a, b aur c dekhein. Phir discriminant nikal kar quadratic formula mein rakhein.',7:'Formula mein plus aur minus dono nishan istemal karein. Aik jawab do baar aaye to aik baar likhein.',14:'Pehle brackets ka hisaab karein. Phir powers, zarb aur taqseem, aakhir mein jama aur manfi karein.',15:'Is hisse ka hisaab exact fraction mein karein. Phir yahi jawab agle hisse mein rakhein.'}
}

def operation_visual(a,b,operator):
    """Bounded manipulatives derived from exact operands, never from guessed text."""
    if operator in ('+','−'):
        result=a+b if operator=='+' else a-b
        denominator=math.lcm(a.denominator,b.denominator)
        if denominator<=12 and (a.denominator>1 or b.denominator>1) and all(0<=v<=3 for v in (a,b,result)):
            return dict(kind='fractions',operator=operator,denominator=denominator,
                        numerators=[int(v*denominator) for v in (a,b,result)],
                        labels=[fmt(v) for v in (a,b,result)])
    if a.denominator==b.denominator==1:
        a,b=int(a),int(b)
        if operator=='×' and 1<=a<=8 and 1<=b<=8:
            return dict(kind='multiplication',groups=a,each=b,total=a*b)
        if operator=='÷' and 1<=b<=8 and 0<=a<=48 and a%b==0 and a//b<=12:
            return dict(kind='division',groups=b,each=a//b,total=a)
    return None


def visual_explanation(visual,language):
    if not visual:return None
    if visual['kind']=='fractions':
        d=visual['denominator'];a,b,result=visual['numerators'];op=visual['operator']
        return {
            'English':f'Split each whole into {d} equal pieces. The first amount has {a} pieces and the second has {b}. Calculate {a} {op} {b} = {result}. Keep the denominator {d}.',
            'Urdu':f'ہر پورے حصے کو {d} برابر ٹکڑوں میں بانٹیں۔ پہلے میں {a} اور دوسرے میں {b} ٹکڑے ہیں۔ اب {a} {op} {b} = {result} کریں۔ نیچے والا عدد {d} ہی رہے گا۔',
            'Roman Urdu':f'Har poore hisse ke {d} barabar tukre karein. Pehle mein {a}, doosre mein {b} tukre hain. Ab {a} {op} {b} = {result} karein. Neeche {d} hi rahega.',
            'Punjabi':f'ਹਰ ਪੂਰੇ ਨੂੰ {d} ਬਰਾਬਰ ਹਿੱਸਿਆਂ ਵਿੱਚ ਵੰਡੋ। ਫਿਰ {a} {op} {b} = {result} ਕਰੋ। ਹੇਠਾਂ {d} ਹੀ ਰਹੇਗਾ.',
        }[language]
    if visual['kind'] not in ('division','multiplication'):return None
    g,e,total=visual['groups'],visual['each'],visual['total']
    if visual['kind']=='division':
        return {
            'English':f'Share {total} objects equally among {g} groups. Each group gets {e}. So {total} divided by {g} equals {e}.',
            'Urdu':f'{total} چیزیں {g} گروپوں میں برابر بانٹیں۔ ہر گروپ میں {e} چیزیں آئیں گی۔ اس لیے {total} تقسیم {g} برابر {e} ہے۔',
            'Roman Urdu':f'{total} cheezein {g} groups mein barabar baantein. Har group mein {e} cheezein hain. Is liye {total} taqseem {g} barabar {e}.',
            'Punjabi':f'{total} ਚੀਜ਼ਾਂ ਨੂੰ {g} ਬਰਾਬਰ ਸਮੂਹਾਂ ਵਿੱਚ ਵੰਡੋ। ਹਰ ਸਮੂਹ ਵਿੱਚ {e} ਚੀਜ਼ਾਂ ਹਨ.',
        }[language]
    return {
        'English':f'Make {g} equal groups with {e} objects in each. Counting every group gives {total}. So {g} multiplied by {e} equals {total}.',
        'Urdu':f'{g} گروپ بنائیں اور ہر گروپ میں {e} چیزیں رکھیں۔ سب کو گنیں تو {total} چیزیں ہیں۔ اس لیے {g} ضرب {e} برابر {total} ہے۔',
        'Roman Urdu':f'{g} groups banayein, har group mein {e} cheezein. Kul {total} cheezein hain. Is liye {g} zarb {e} barabar {total}.',
        'Punjabi':f'{g} ਸਮੂਹ ਬਣਾਓ, ਹਰ ਸਮੂਹ ਵਿੱਚ {e} ਚੀਜ਼ਾਂ ਰੱਖੋ। ਕੁੱਲ {total} ਚੀਜ਼ਾਂ ਹਨ.',
    }[language]


def arithmetic_working(text,with_visuals=False):
    lines=[]
    def line(formula,visual=None):
        lines.append((formula,visual) if with_visuals else formula)
    def visit(node):
        if isinstance(node,ast.BinOp):
            visit(node.left);visit(node.right)
            a=parse(ast.get_source_segment(text,node.left))[0];b=parse(ast.get_source_segment(text,node.right))[0]
            op={ast.Add:'+',ast.Sub:'−',ast.Mult:'×',ast.Div:'÷',ast.Pow:'^'}[type(node.op)]
            visual=operation_visual(a,b,op)
            common_fraction=isinstance(node.op,(ast.Add,ast.Sub)) and (a.denominator!=1 or b.denominator!=1)
            if common_fraction:
                denominator=math.lcm(a.denominator,b.denominator)
                numerator=a.numerator*(denominator//a.denominator)+(1 if isinstance(node.op,ast.Add) else -1)*b.numerator*(denominator//b.denominator)
                exact=fmt(F(numerator,denominator));raw=f'{numerator}/{denominator}'
                ending=raw if raw==exact else raw+' = '+exact
                line(f'{fmt(a)} {op} {fmt(b)}\n= ({a.numerator*(denominator//a.denominator)} {op} {b.numerator*(denominator//b.denominator)}) / {denominator}\n= {ending}',visual)
            else:line(f'({fmt(a)}) {op} ({fmt(b)}) = {fmt(parse(ast.get_source_segment(text,node))[0])}',visual)
        elif isinstance(node,ast.UnaryOp):visit(node.operand)
    visit(ast.parse(text,mode='eval').body)
    return lines


def solve(expression,language='English'):
    text=normalize(expression)
    m=MESSAGES[language];steps=[]
    def step(index,formula,detail=None):
        explanation=detail or TEACHING.get(language, {}).get(index,m[9])
        steps.append(dict(label=m[index],detail=explanation,explanation=explanation+' '+formula,formula=formula,source_id='math:calculation',shape='document',visual='none'))
    def result(value,roots=None,poly=None,verified=True):
        graph=None
        if poly and any(poly[1:]):
            span=max(5,max([abs(float(v)) for v in (roots or [])]+[0])*1.1+2)
            points=[dict(x=round(-span+2*span*i/80,8),y=float(poly[0]+poly[1]*F(str(-span+2*span*i/80))+poly[2]*F(str(-span+2*span*i/80))**2)) for i in range(81)]
            graph=dict(points=points,xMin=-span,xMax=span,yMin=min(0,min(p['y'] for p in points)),yMax=max(0,max(p['y'] for p in points)),roots=[float(v) for v in (roots or [])],equation='y = '+poly_text(poly))
        intro={'English':'We will solve this problem one step at a time. Follow the working, then check the result.','Urdu':'ہم اس سوال کو چھوٹے حصوں میں حل کریں گے۔ ہر قدم کا حساب دیکھیں، پھر جواب چیک کریں۔','Roman Urdu':'Hum is sawal ko chhote hisson mein hal karein ge. Har qadam ka hisaab dekhein, phir jawab check karein.','Punjabi':'ਅਸੀਂ ਸਵਾਲ ਨੂੰ ਕਦਮ ਦਰ ਕਦਮ ਹੱਲ ਕਰਾਂਗੇ। ਹਿਸਾਬ ਵੇਖੋ ਅਤੇ ਫਿਰ ਜਵਾਬ ਦੀ ਜਾਂਚ ਕਰੋ।'}[language]
        conclusion={'English':f'The calculated result is {value}. The working above shows how we reached this result.','Urdu':f'حساب سے جواب {value} آیا ہے۔ اوپر کے قدم بتاتے ہیں کہ یہ جواب کیسے نکلا۔','Roman Urdu':f'Hisaab se jawab {value} aaya hai. Upar ke qadam batate hain ke yeh jawab kaise nikla.','Punjabi':f'ਹਿਸਾਬ ਦਾ ਜਵਾਬ {value} ਹੈ। ਉੱਪਰਲੇ ਕਦਮਾਂ ਵਿੱਚ ਇਸ ਦਾ ਹੱਲ ਦਿੱਤਾ ਹੈ।'}[language]
        workflow=dict(kind='flow',subject='mathematics',title=m[0],introduction=intro,conclusion=conclusion,complete_sections=True,steps=steps)
        attach_scene(workflow,None,{'math:calculation':{'text':expression}},language,expression)
        if 'x' in text and text.count('=')==1 and ';' not in text:
            lp,rp=parse(text.split('=')[0]),parse(text.split('=')[1])
            if lp[2]==rp[2]==rp[1]==0 and lp[1].denominator==1 and 1<=lp[1]<=4 and lp[0].denominator==rp[0].denominator==1 and 0<=lp[0]<=6 and 0<=rp[0]<=12:
                root=(rp[0]-lp[0])/lp[1]
                if root.denominator==1 and 0<=root<=12:workflow['simulation']={'kind':'balance','mode':'calculated','values':{'coefficient':int(lp[1]),'constant':int(lp[0]),'rhs':int(rp[0]),'solution':int(root)}}
        return dict(answer=intro+'\n\n'+'\n\n'.join(f"{i+1}. {s['label']}\n{s['formula']}\n{s['detail']}" for i,s in enumerate(steps))+'\n\n'+{'Urdu':'خلاصہ','Roman Urdu':'Khulasa','Punjabi':'ਸਾਰ'}.get(language,'Conclusion')+'\n'+conclusion,result=value,verified=verified,mode='local_math',notice=m[16],graph=graph,workflow=workflow)
    def tr(en,ur,roman,pa):
        return {'English':en,'Urdu':ur,'Roman Urdu':roman,'Punjabi':pa}[language]
    def custom(label,formula,detail):
        step(15,formula,detail)
        steps[-1]['label']=label
    percent=re.fullmatch(r'\(([\d.]+)/100\)\*([\d.]+)',text) if re.search(r'%|percent|فیصد',expression,re.I) else None
    step(1,display(text.replace('d:','d/dx ')))
    if percent:
        rate,base=percent.groups()
        formula=f'{rate}% × {base} = ({rate} ÷ 100) × {base}'
        steps.clear()
        custom(tr('Convert the percentage','فیصد کو کسر بنائیں','Feesad ko fraction banayein','ਫ਼ੀਸਦੀ ਨੂੰ ਭਿੰਨ ਬਣਾਓ'),formula,
               tr('Percent means per hundred. Divide the rate by 100 before multiplying by the amount.',
                  'فیصد کا مطلب ہر سو میں سے ہے۔ پہلے سو سے تقسیم کریں، پھر اصل عدد سے ضرب دیں۔',
                  'Feesad ka matlab har sau mein se hai. Pehle sau se divide karein, phir zarb dein.',
                  'ਪਹਿਲਾਂ ਸੌ ਨਾਲ ਵੰਡੋ, ਫਿਰ ਰਕਮ ਨਾਲ ਗੁਣਾ ਕਰੋ।'))
    if text.startswith('d:'):
        c,b,a=parse(text[2:])
        derivative=poly_text((b,2*a,F(0)))
        custom(tr('Collect terms','ایک جیسے حصے ملائیں','Terms milayein','ਪਦ ਜੋੜੋ'),
               'f(x) = '+poly_text((c,b,a)),m[2])
        custom(tr('Power rule','طاقت کا اصول','Power rule','ਘਾਤ ਦਾ ਨਿਯਮ'),
               f'd/dx ({fmt(a)}x²) = 2 × ({fmt(a)}) × x = {poly_text((F(0),2*a,F(0)))}\n'
               f'd/dx ({fmt(b)}x) = {fmt(b)}\nd/dx ({fmt(c)}) = 0',
               tr('Multiply each coefficient by its power, then reduce the power by one. A constant has zero slope.',
                  'ہر عدد کو x کی طاقت سے ضرب دیں۔ پھر طاقت ایک کم کریں۔ مستقل عدد کا مشتق صفر ہے۔',
                  'Har coefficient ko power se zarb dein aur power aik kam karein. Constant ka derivative zero hai.',
                  'ਗੁਣਾਂਕ ਨੂੰ ਘਾਤ ਨਾਲ ਗੁਣਾ ਕਰੋ ਅਤੇ ਘਾਤ ਇੱਕ ਘਟਾਓ। ਸਥਿਰ ਅੰਕ ਦਾ ਅਵਕਲਜ ਸਿਫ਼ਰ ਹੈ।'))
        value='d/dx ('+poly_text((c,b,a))+') = '+derivative
        # A centred difference is exact here. Two points determine a linear derivative.
        fn=lambda x:a*x*x+b*x+c
        if any((fn(x+1)-fn(x-1))/2!=2*a*x+b for x in (0,1)):raise ValueError('precision')
        step(8,value,tr('Combine the derivatives of the individual terms.','ہر حصے کا مشتق جمع کریں۔','Har hissay ka derivative jama karein.','ਹਰ ਪਦ ਦਾ ਅਵਕਲਜ ਜੋੜੋ।'))
        return result(value)
    if ';' in text:
        rows=system_rows(text)
        (a,b,c),(d,e,f)=rows
        def row(x,y,z):
            return f'{fmt(x)}x {"−" if y<0 else "+"} {fmt(abs(y))}y = {fmt(z)}'
        step(2,row(*rows[0])+'\n'+row(*rows[1]))
        det=a*e-b*d
        if not det:
            inconsistent=any(not (u or v) and w for u,v,w in rows) or a*f!=d*c or b*f!=e*c
            value=tr('No solution','کوئی جواب نہیں','Koi jawab nahi','ਕੋਈ ਹੱਲ ਨਹੀਂ') if inconsistent else tr('Infinitely many solutions','لامحدود حل','Beshumar hal','ਅਨੰਤ ਹੱਲ')
            step(8,f'({fmt(a)}) × ({fmt(e)}) − ({fmt(b)}) × ({fmt(d)}) = 0\n{value}',
                 tr('The coefficients are dependent. Compare the constants as well to check consistency.',
                    'دونوں مساوات میں ایکس اور وائی کے عدد کا تناسب دیکھیں اور مستقل عدد بھی ملائیں۔',
                    'Dono equations ke coefficients aur constants ka tanasub check karein.',
                    'ਦੋਵੇਂ ਸਮੀਕਰਨਾਂ ਦੇ ਗੁਣਾਂਕ ਅਤੇ ਸਥਿਰ ਅੰਕ ਮਿਲਾਓ।'))
            return result(value)
        x,y=(c*e-b*f)/det,(a*f-c*d)/det
        custom(tr('Eliminate y','وائی ختم کریں','y hatayein','y ਹਟਾਓ'),
               f'({fmt(e)}) × ({row(a,b,c)})\n− ({fmt(b)}) × ({row(d,e,f)})\n{fmt(det)}x = {fmt(c*e-b*f)}\nx = ({fmt(c*e-b*f)}) ÷ ({fmt(det)}) = {fmt(x)}',
               tr('Scale the equations so that the y terms cancel when we subtract. Divide to find x.',
                  'دونوں مساوات میں وائی کا عدد برابر کریں۔ منفی کرنے پر وائی ختم ہو جاتا ہے۔ اب تقسیم کر کے ایکس نکالیں۔',
                  'y ke coefficients barabar kar ke minus karein. Phir divide kar ke x nikalein.',
                  'y ਦੇ ਗੁਣਾਂਕ ਬਰਾਬਰ ਕਰ ਕੇ ਘਟਾਓ ਤੇ x ਕੱਢੋ।'))
        u,v,w=rows[0] if b else rows[1]
        custom(tr('Find y','وائی نکالیں','y nikalein','y ਕੱਢੋ'),
               f'({fmt(u)}) × ({fmt(x)}) + ({fmt(v)})y = {fmt(w)}\ny = ({fmt(w)} − ({fmt(u*x)})) ÷ ({fmt(v)}) = {fmt(y)}',
               tr('Substitute x into an equation containing y, then divide by the coefficient of y.',
                  'ایکس کی قیمت رکھیں۔ وائی والے عدد سے تقسیم کریں۔','x ki qeemat rakhein aur y ke coefficient se divide karein.','x ਦਾ ਮੁੱਲ ਰੱਖ ਕੇ y ਦਾ ਮੁੱਲ ਲੱਭੋ।'))
        if any(u*x+v*y!=w for u,v,w in rows):raise ValueError('precision')
        step(5,'\n'.join(f'({fmt(u)}) × ({fmt(x)}) + ({fmt(v)}) × ({fmt(y)}) = {fmt(w)}' for u,v,w in rows),m[10])
        return result(f'x = {fmt(x)}, y = {fmt(y)}')
    if '=' not in text:
        p=parse(text)
        if any(p[1:]):raise ValueError('equation_required')
        step(14,display(text))
        for formula,visual in arithmetic_working(text,with_visuals=True):
            step(15,formula,visual_explanation(visual,language))
            if visual:steps[-1]['math_visual']=visual
        step(8,fmt(p[0]))
        return result(fmt(p[0]))
    if text.count('=')!=1:raise ValueError('unsupported')
    left,right=text.split('=');l,r=parse(left),parse(right);p=add(l,r,-1);c,b,a=p
    if 'x' not in text:
        for side in (left,right):
            for formula,visual in arithmetic_working(side,with_visuals=True):
                step(15,formula,visual_explanation(visual,language))
                if visual:steps[-1]['math_visual']=visual
        value=tr('True','درست','Durust','ਸਹੀ') if not c else tr('False','غلط','Ghalat','ਗਲਤ')
        step(5,fmt(l[0])+(' = ' if not c else ' ≠ ')+fmt(r[0]),value)
        return result(value)
    step(2,poly_text(l)+' = '+poly_text(r))
    balance=None
    if not l[2] and not any(r[1:]) and l[1].denominator==l[0].denominator==r[0].denominator==1 and 1<=l[1]<=6 and 0<=l[0]<=12 and 0<=r[0]<=48:
        balance=dict(kind='balance',coefficient=int(l[1]),constant=int(l[0]),rhs=int(r[0]))
        steps[-1]['math_visual']=balance
    if not a:
        if not b:
            value='All real x' if not c else 'No solution'
            if language=='Urdu':value='ہر real x جواب ہے' if not c else 'کوئی جواب نہیں'
            elif language=='Roman Urdu':value='Har real x jawab hai' if not c else 'Koi jawab nahi'
            elif language=='Punjabi':value='ਹਰ ਵਾਸਤਵਿਕ x ਹੱਲ ਹੈ' if not c else 'ਕੋਈ ਹੱਲ ਨਹੀਂ'
            step(8,value);return result(value)
        root=-c/b
        operation=poly_text((l[0],r[1],F(0)))
        step(3,f'{poly_text(l)} − ({operation}) = {poly_text(r)} − ({operation})\n{fmt(b)}x = {fmt(r[0])} − ({fmt(l[0])}) = {fmt(-c)}')
        if balance and balance['rhs']>=balance['constant']:
            steps[-1]['math_visual']={**balance,'remove':True}
        step(4,f'x = ({fmt(-c)}) / ({fmt(b)}) = {fmt(root)}')
        visual=operation_visual(-c,b,'÷')
        if visual:
            steps[-1]['math_visual']=visual
            detail=visual_explanation(visual,language)
            steps[-1]['detail']=detail;steps[-1]['explanation']=detail+' '+steps[-1]['formula']
        lv=sum(v*root**i for i,v in enumerate(l));rv=sum(v*root**i for i,v in enumerate(r))
        assert lv==rv
        substitution=lambda source:source.replace('**','^').replace('x','('+fmt(root)+')').replace('*','×')
        step(5,f'x = {fmt(root)}\n{substitution(left)} = {substitution(right)}\n{fmt(lv)} = {fmt(rv)}',m[10])
        return result('x = '+fmt(root),[root],p)
    if l!=p or any(r):
        descriptions={
            'English':('Write standard form','Subtract the right-hand side from both sides to write ax² + bx + c = 0.'),
            'Urdu':('سوال کو standard form میں لکھیں','دائیں طرف والے حصے دونوں طرف سے نکالیں۔ اب دائیں طرف صفر ہوگا۔'),
            'Roman Urdu':('Standard form mein likhein','Dayein taraf ke hisse dono taraf se nikalein. Ab dayein taraf zero hoga.'),
            'Punjabi':('ਮਿਆਰੀ ਰੂਪ ਲਿਖੋ','ਸੱਜੇ ਪਾਸੇ ਦੇ ਪਦ ਦੋਵੇਂ ਪਾਸਿਆਂ ਤੋਂ ਘਟਾਓ ਤਾਂ ਕਿ ਸੱਜੇ ਪਾਸੇ ਸਿਫ਼ਰ ਹੋਵੇ।'),
        }
        label,detail=descriptions[language]
        step(3,poly_text(p)+' = 0',detail);steps[-1]['label']=label
    d=b*b-4*a*c
    step(6,f'a = {fmt(a)}, b = {fmt(b)}, c = {fmt(c)}\nD = b² − 4ac\n= ({fmt(b)})² − 4 × ({fmt(a)}) × ({fmt(c)})\n= {fmt(b*b)} − ({fmt(4*a*c)}) = {fmt(d)}\nx = (−b ± √D) / (2a)')
    if d<0:
        step(11,f'D = {fmt(d)} < 0',m[12]);return result(m[11],[],p)
    n=math.isqrt(d.numerator);den=math.isqrt(d.denominator)
    sqrt=F(n,den) if n*n==d.numerator and den*den==d.denominator else math.sqrt(float(d))
    roots=list(dict.fromkeys([(-b+sqrt)/(2*a),(-b-sqrt)/(2*a)]))
    sign='=' if isinstance(sqrt,F) else '≈'
    value=', '.join(f'x {sign} '+fmt(x) for x in roots)
    step(7,f'x = ({fmt(-b)} ± √({fmt(d)})) / ({fmt(2*a)})\nx₁ = ({fmt(-b)} + {fmt(sqrt)}) / ({fmt(2*a)}) {sign} {fmt(roots[0])}\nx₂ = ({fmt(-b)} − {fmt(sqrt)}) / ({fmt(2*a)}) {sign} {fmt(roots[-1])}')
    residuals=[float(c+b*x+a*x*x) for x in roots]
    verified=all(abs(v)<=1e-7*max(1,abs(float(c)),abs(float(b*x)),abs(float(a*x*x))) for x,v in zip(roots,residuals))
    if not verified:raise ValueError('precision')
    checks=[]
    for x,residual in zip(roots,residuals):
        lv=sum(float(v)*float(x)**i for i,v in enumerate(l));rv=sum(float(v)*float(x)**i for i,v in enumerate(r))
        substituted=lambda source:source.replace('**','^').replace('x','('+fmt(x)+')').replace('*','×')
        checks.append(f'x {sign} {fmt(x)}: {substituted(left)} {sign} {substituted(right)}\n{fmt(lv)} ≈ {fmt(rv)}; residual ≈ {fmt(residual)}')
    step(5,'\n\n'.join(checks),m[10])
    return result(value,roots,p,verified)

def division_error(language):
    return HTTPException(422,{'Urdu':'صفر سے تقسیم ممکن نہیں۔ کوئی دوسرا عدد لکھیں۔','Roman Urdu':'Zero se taqseem mumkin nahi.'}.get(language,'Division by zero is undefined. Use a nonzero divisor.'))


@router.post('/api/v1/math/solve')
def math_solve(q:MathQuestion):
    try:return solve(q.expression,q.language)
    except ZeroDivisionError:
        raise division_error(q.language)
    except (ValueError,SyntaxError,OverflowError,RecursionError):
        message={'Urdu':'ابھی عددی حساب، کسر اور x والی linear یا quadratic equation لکھیں۔ مثال: 2x+3=11۔','Roman Urdu':'Abhi numeric hisaab, fractions aur x wali linear ya quadratic equation likhein. Misal: 2x+3=11.'}.get(q.language,'Enter arithmetic, fractions, or a linear/quadratic equation in x, for example 2x+3=11. For a system use x+y=5; x-y=1. For a derivative use d/dx (x²+3x).')
        raise HTTPException(422,message)
