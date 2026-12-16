"""Bounded per-process admission for the shared LAN testing server."""
import asyncio
from contextlib import asynccontextmanager
import os
import time
import uuid
from starlette.responses import JSONResponse


class Busy(Exception):
    def __init__(self, reason, status=429):
        self.reason, self.status = reason, status


class Admission:
    def __init__(self, active=2, waiting=10, timeout=120):
        self.limit, self.queue_limit, self.timeout = active, waiting, timeout
        self.gate = asyncio.Semaphore(active)
        self.slots = asyncio.Semaphore(active + waiting)
        self.active = self.waiting = self.completed = self.rejected = 0

    @asynccontextmanager
    async def enter(self):
        if self.slots.locked():
            self.rejected += 1
            raise Busy('The classroom queue is full. Please retry in a few seconds.')
        await self.slots.acquire()
        acquired = False
        started = time.monotonic()
        self.waiting += 1
        try:
            try:
                await asyncio.wait_for(self.gate.acquire(), self.timeout)
                acquired = True
            except (TimeoutError, asyncio.TimeoutError):
                self.rejected += 1
                raise Busy('Your request waited too long in the classroom queue. Please retry.', 503)
            finally:
                self.waiting -= 1
            self.active += 1
            try:
                yield round((time.monotonic() - started) * 1000)
                self.completed += 1
            finally:
                self.active -= 1
        finally:
            if acquired:
                self.gate.release()
            self.slots.release()

    def status(self):
        return dict(active_limit=self.limit, queue_limit=self.queue_limit,
                    active=self.active, waiting=self.waiting,
                    completed_requests=self.completed, rejected_requests=self.rejected)


_loop = None
_queues = None


def runtime():
    global _loop, _queues
    loop = asyncio.get_running_loop()
    if loop is not _loop:
        _loop = loop
        _queues = {
            '/api/v1/chat': Admission(max(1,min(4,int(os.getenv('CLASSROOM_CHAT_ACTIVE', '2')))), 10, 150),
            '/api/v1/speech/transcribe': Admission(max(1,min(4,int(os.getenv('CLASSROOM_STT_ACTIVE', '2')))), 10, 40),
        }
    return _queues


def capacity_status():
    from .speech import speech_capacity
    from .pilot_accounts import group
    return dict(testing_device_target=int(os.getenv('CLASSROOM_DEVICE_TARGET','10')),pilot_group=group(),scope='Single laptop process; requests are queued. This is not a measured simultaneous voice-user capacity.',
                queues={path: gate.status() for path, gate in runtime().items()},speech=speech_capacity())


class ClassroomAdmission:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http':
            return await self.app(scope, receive, send)
        request_id = uuid.uuid4().hex
        wait_ms = 0

        async def reply(message):
            if message['type'] == 'http.response.start':
                message = dict(message)
                message['headers'] = list(message.get('headers', [])) + [
                    (b'x-request-id', request_id.encode()),
                    (b'x-queue-wait-ms', str(wait_ms).encode()),
                ]
            await send(message)

        gate = runtime().get(scope['path']) if scope['method'] == 'POST' else None
        if gate is None:
            return await self.app(scope, receive, reply)
        try:
            async with gate.enter() as waited:
                wait_ms = waited
                await self.app(scope, receive, reply)
        except Busy as exc:
            await JSONResponse({'detail': exc.reason, 'code': 'classroom_busy', 'request_id': request_id},
                               status_code=exc.status, headers={'Retry-After': '5'})(scope, receive, reply)
