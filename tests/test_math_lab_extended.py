"""Regression tests for typed examples and transcribed questions."""
import importlib
from fractions import Fraction
import pytest
from fastapi.testclient import TestClient
from app.math_solver import solve

main=importlib.import_module('app.main')


@pytest.mark.parametrize('problem,result',[
    ('What is 3 x 4?', '12'), ('Please solve two x plus three equals eleven step by step.', 'x = 4'),
    ('دو ایکس جمع تین برابر گیارہ حل کریں۔','x = 4'), ('۲۴۰ کا ۱۵ فیصد کیا ہے؟','36'),
    ('15% of 240','36'), ('What is five percent of twenty?', '1'),
    ('2x + y = 11; x − y = 1', 'x = 4, y = 3'),
    ('x/2 + y = 3\nx-y=3', 'x = 4, y = 1'),
    ('x=1; y=2', 'x = 1, y = 2'),
    ('2x+y=2 and 4x+2y=5','No solution'),
    ('x+y=3;2x+2y=6','Infinitely many solutions'),
    ('d/dx (3x² + 2x − 5)','d/dx (3x² + 2x - 5) = 6x + 2'),
    ('Find the derivative of x squared minus five x','d/dx (x² - 5x) = 2x - 5'),
    ('differentiate 42', 'd/dx (42) = 0'),
    ('7×3=22','False'),('1/2=0.5','True'),
    ('0.123456789012345678+0.1',str(Fraction('0.223456789012345678')))
])
def test_worked(problem,result):
    out=solve(problem)
    assert out['result']==result and out['verified']
    assert all(step['formula'] and step['detail'] for step in out['workflow']['steps'])
    assert result in out['answer']


def test_system_exact_substitution():
    for a in range(-4,5):
        for b in range(-3,4):
            if a==-b:continue
            out=solve(f'{a}x+({b})y=7;x-y=2')
            x=Fraction(7+2*b,a+b)
            assert out['result']==f'x = {x}, y = {x-2}'
            assert '×' in out['workflow']['steps'][-1]['formula']


@pytest.mark.parametrize('bad',['x*y=5;x+y=6','x^2+y=5;x-y=1','d/dx sin(x)','1 2','x/y=1;y=2','0^0','x=1;y=2;x+y=3'])
def test_no_fabricated_solution(bad):
    with pytest.raises((SyntaxError,ValueError)):
        solve(bad)


def test_large_root_and_approximate():
    graph=solve('2x=1000')['graph']
    assert graph['xMin']<500<graph['xMax']
    assert '≈' in solve('x²=2')['result']


def test_voice_route_and_undefined_math(monkeypatch):
    monkeypatch.setattr(main,'books',lambda:[dict(id='math',grade=11,subject='Math')])
    monkeypatch.setattr(main,'retrieve',lambda *_:pytest.fail('Should calculate locally'))
    with TestClient(main.app) as client:
        for query,language,expected in [
            ('What is fifteen percent of 240?', 'English','36'),
            ('دو ایکس جمع تین برابر گیارہ حل کریں۔','Urdu','x = 4'),
            ('2x+y=11; x-y=1','English','x = 4, y = 3')]:
            body=dict(grade=11,subject='Math',textbook='math',query=query,language=language)
            r=client.post('/api/v1/chat',json=body).json()
            assert r['provider']=='local_math' and r['result']==expected
        body.update(query='12 divided by zero')
        assert client.post('/api/v1/chat',json=body).status_code==422
