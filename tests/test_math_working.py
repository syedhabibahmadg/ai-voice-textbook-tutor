"""Check actual working, not just matching a final answer."""
from fractions import Fraction
import pytest
from app.math_solver import solve

@pytest.mark.parametrize('language',['English','Urdu','Roman Urdu'])
def test_actual_linear_operations_and_original_substitution(language):
    result=solve('3(x+2)=18',language)
    formulas=[s['formula'] for s in result['workflow']['steps']]
    assert result['result']=='x = 4' and result['verified']
    assert any('18 − (6) = 12' in f for f in formulas)
    assert any('x = (12) / (3) = 4' in f for f in formulas)
    assert '3×((4)+2) = 18' in formulas[-1]
    assert '18 = 18' in formulas[-1]

def test_fraction_common_denominator_is_calculated():
    result=solve('1/2+3/4')
    formulas='\n'.join(s['formula'] for s in result['workflow']['steps'])
    assert '(2 + 3) / 4' in formulas and '5/4' in formulas
    assert result['result']=='5/4'

def test_quadratic_substitutes_coefficients_and_both_roots():
    result=solve('x^2-5x+6=0')
    formulas='\n'.join(s['formula'] for s in result['workflow']['steps'])
    assert 'a = 1, b = -5, c = 6' in formulas
    assert '(-5)² − 4 × (1) × (6)' in formulas
    assert 'x₁ = (5 + 1) / (2) = 3' in formulas
    assert 'x₂ = (5 − 1) / (2) = 2' in formulas
    assert '(3)^2-5×(3)+6 = 0' in formulas
    assert '(2)^2-5×(2)+6 = 0' in formulas

@pytest.mark.parametrize('expression',['x^2-2=0','-2x^2+3x+1=0','x^2+1=0','x+1=x+2','2x+3=2x+3'])
def test_special_cases_still_verified(expression):
    assert solve(expression)['verified']

@pytest.mark.parametrize('coefficient,constant,rhs',[(2,3,11),(-3,7,2),(Fraction(1,2),-4,9),(5,-3,-9)])
def test_substitution_holds_for_fractional_negative_answers(coefficient,constant,rhs):
    result=solve(f'({coefficient})*x+({constant})={rhs}')
    root=Fraction(result['result'].split(' = ')[1])
    assert coefficient*root+constant==rhs
    assert result['verified']

def test_manipulatives_use_exact_operands():
    division=solve('12/3')['workflow']['steps']
    assert any(s.get('math_visual')==dict(kind='division',groups=3,each=4,total=12) for s in division)
    multiplication=solve('3*4')['workflow']['steps']
    assert any(s.get('math_visual')==dict(kind='multiplication',groups=3,each=4,total=12) for s in multiplication)
    fractions=solve('1/2+3/4')['workflow']['steps']
    assert any(s.get('math_visual')==dict(kind='fractions',operator='+',denominator=4,numerators=[2,3,5],labels=['1/2','3/4','5/4']) for s in fractions)

def test_balance_removes_same_quantity_from_both_sides():
    steps=solve('2x+3=11')['workflow']['steps']
    assert steps[1]['math_visual']==dict(kind='balance',coefficient=2,constant=3,rhs=11)
    assert steps[2]['math_visual']==dict(kind='balance',coefficient=2,constant=3,rhs=11,remove=True)
    assert steps[3]['math_visual']==dict(kind='division',groups=2,each=4,total=8)

@pytest.mark.parametrize('expression',['-8/2','1000000/2','1/99+1/100','2x-10=-12','7/2'])
def test_out_of_range_manipulatives_are_not_fabricated(expression):
    steps=solve(expression)['workflow']['steps']
    assert not any(s.get('math_visual') for s in steps)
