"""Fixed recorded questions; answers are still transcribed, retrieved and generated live."""
from pathlib import Path

ASSETS=Path(__file__).resolve().parents[1]/'assets'
QUESTIONS={
 11:{
  'Computer':('Explain all stages of the software development life cycle.','Software development life cycle کے تمام مرحلے آسان اردو میں سمجھائیں۔'),
  'Biology':('Explain the light dependent reactions and the Calvin cycle in photosynthesis.','Photosynthesis میں light reactions اور Calvin cycle آسان اردو میں سمجھائیں۔'),
  'Chemistry':('Explain covalent bond formation and electron sharing.','Covalent bond میں electrons کی sharing آسان اردو میں سمجھائیں۔'),
  'Physics':('Explain Newton second law and the relationship between force, mass and acceleration.','Newton second law میں force، mass اور acceleration کا تعلق آسان اردو میں سمجھائیں۔'),
  'English':('Explain the plot and characters of The End of the Beginning.','The End of the Beginning کی کہانی اور کردار آسان اردو میں سمجھائیں۔'),
  'Math':('Solve two x plus three equals eleven.','دو ایکس جمع تین برابر گیارہ'),
 },
 12:{
  'Computer':('Explain computer networks and how computers communicate.','Computer networks میں computers آپس میں کیسے بات کرتے ہیں؟ آسان اردو میں سمجھائیں۔'),
  'Biology':('Explain how a neuron transmits a nerve impulse.','Neuron میں nerve impulse کیسے آگے جاتا ہے؟ آسان اردو میں سمجھائیں۔'),
  'Chemistry':('Explain the properties of transition metals.','Transition metals کی خصوصیات آسان اردو میں سمجھائیں۔'),
  'Physics':('Explain electric field and electric force.','Electric field اور electric force آسان اردو میں سمجھائیں۔'),
  'English':('Explain the plot and main message of The Last Lesson.','The Last Lesson کی کہانی اور اہم بات آسان اردو میں سمجھائیں۔'),
 }
}

def demo_asset(subject,grade,language):
    if subject not in QUESTIONS.get(grade,{}):raise ValueError('unsupported_demo')
    return ASSETS/'demos'/f'{grade}-{subject.lower()}-{language.lower()}.mp3'
