"""Per-process Pinecone outage protection; never caches textbook answers."""
from functools import lru_cache
import hashlib
import threading
import time


class CircuitBreaker:
    def __init__(self, threshold=3, cooldown=30, clock=None):
        self.threshold = threshold
        self.cooldown = cooldown
        self.clock = clock or time.monotonic
        self.lock = threading.Lock()
        self.failures = 0
        self.open_until = 0
        self.probing = False

    def admit(self):
        with self.lock:
            if self.open_until:
                if self.clock() < self.open_until or self.probing:
                    return False
                # Only one student request probes a recovering provider.
                self.probing = True
            return True

    def success(self):
        with self.lock:
            self.failures = 0
            self.open_until = 0
            self.probing = False

    def failure(self):
        with self.lock:
            self.failures += 1
            if self.probing or self.failures >= self.threshold:
                self.open_until = self.clock() + self.cooldown
            self.probing = False


@lru_cache(maxsize=16)
def _breaker(identity):
    return CircuitBreaker()


def get_breaker(settings):
    # Different projects/credentials do not accidentally share outage state.
    return _breaker(hashlib.sha256((settings.key + ':' + settings.index).encode()).hexdigest())
