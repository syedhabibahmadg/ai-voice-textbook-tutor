"""Fixed pilot-account assignment. A request never hops accounts on rate limits."""
import os

VARIABLES={'A':'GROQ_API_KEY','B':'GROQ_API_KEY_GROUP_B','C':'GROQ_API_KEY_GROUP_C'}

def group():
 value=os.getenv('TUTOR_PILOT_GROUP','A').upper()
 if value not in VARIABLES:raise ValueError('TUTOR_PILOT_GROUP must be A, B or C')
 return value

def credential():
 key=os.getenv(VARIABLES[group()],'').strip()
 if not key:raise RuntimeError('The selected pilot group has no configured credential')
 return key
