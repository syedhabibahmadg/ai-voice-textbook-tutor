"""Run one fixed account's server. Credentials remain in the ignored backend/.env."""
import argparse
import os
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
parser=argparse.ArgumentParser()
parser.add_argument('--group',choices=['A','B','C'],required=True)
parser.add_argument('--port',type=int,required=True)
args=parser.parse_args()
os.environ['TUTOR_PILOT_GROUP']=args.group
os.environ['CLASSROOM_DEVICE_TARGET']='4' if args.group=='A' else '3'
os.environ.setdefault('CLASSROOM_GROQ_WAIT_SECONDS','60')
os.environ.setdefault('TUTOR_OFFLINE_ENGLISH','1')
# Serialize generation within each fixed account; the three groups still run
# concurrently. Do not let quota retries race another generation in that group.
os.environ['CLASSROOM_CHAT_ACTIVE']='1'
from dotenv import load_dotenv
load_dotenv(ROOT/'backend/.env')
from backend.app.pilot_accounts import credential
credential()
import uvicorn
uvicorn.run('backend.app.main:app',host='0.0.0.0',port=args.port,workers=1)
