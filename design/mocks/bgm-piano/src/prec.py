# python prec.py out.wav 秒 轨...  只录 Ableton 进程 (WASAPI process loopback)
import sys, time, threading, subprocess, ctypes as C
from ctypes import wintypes as W
import numpy as np
from comtypes import GUID, COMMETHOD, HRESULT, IUnknown, COMObject
from pycaw.pycaw import AudioUtilities, IAudioClient
from live import Live

class IAgileObject(IUnknown):
    _iid_ = GUID('{94EA2B94-E9CC-49E0-C0FF-EE64CA8F5B90}'); _methods_ = []
class IOp(IUnknown):
    _iid_ = GUID('{72A22D78-CDE4-431D-B8CC-843A71199B6D}')
    _methods_ = [COMMETHOD([], HRESULT, 'GetActivateResult', (['in'], C.POINTER(HRESULT), 'hr'), (['in'], C.POINTER(C.POINTER(IUnknown)), 'u'))]
class IHandler(IUnknown):
    _iid_ = GUID('{41D949AB-9862-444A-80F6-C261334DA5EB}')
    _methods_ = [COMMETHOD([], HRESULT, 'ActivateCompleted', (['in'], C.POINTER(IOp), 'op'))]
class ICap(IUnknown):
    _iid_ = GUID('{C8ADBD64-E71E-48A0-A4DE-185C395CD317}')
    _methods_ = [
        COMMETHOD([], HRESULT, 'GetBuffer', (['in'], C.POINTER(C.c_void_p), 'd'), (['in'], C.POINTER(C.c_uint32), 'n'), (['in'], C.POINTER(W.DWORD), 'f'), (['in'], C.POINTER(C.c_uint64), 'p'), (['in'], C.POINTER(C.c_uint64), 'q')),
        COMMETHOD([], HRESULT, 'ReleaseBuffer', (['in'], C.c_uint32, 'n')),
        COMMETHOD([], HRESULT, 'GetNextPacketSize', (['in'], C.POINTER(C.c_uint32), 'n'))]
class H(COMObject):
    _com_interfaces_ = [IHandler, IAgileObject]
    def __init__(s):
        super().__init__(); s.e = threading.Event()
    def ActivateCompleted(s, *a):
        s.e.set(); return 0
class FMT(C.Structure):
    _pack_ = 1
    _fields_ = [('t', W.WORD), ('c', W.WORD), ('r', W.DWORD), ('b', W.DWORD), ('a', W.WORD), ('bits', W.WORD), ('x', W.WORD)]
class PAR(C.Structure):
    _fields_ = [('type', C.c_int), ('pid', W.DWORD), ('mode', C.c_int)]
class PV(C.Structure):
    _fields_ = [('vt', C.c_ushort), ('r', C.c_ushort * 3), ('cb', C.c_ulong), ('p', C.c_void_p)]

def ok(r): assert r == 0, hex(r & 0xffffffff)
pid = next(s.ProcessId for s in AudioUtilities.GetAllSessions() if s.Process and s.Process.name().startswith('Ableton Live'))
par = PAR(1, pid, 0)
pv = PV(65, (0, 0, 0), C.sizeof(par), C.addressof(par))
h = H(); op = C.POINTER(IOp)()
fn = C.WinDLL('Mmdevapi').ActivateAudioInterfaceAsync
fn.restype = C.c_long
fn.argtypes = [W.LPCWSTR, C.POINTER(GUID), C.c_void_p, C.POINTER(IHandler), C.POINTER(C.POINTER(IOp))]
ok(fn('VAD\\Process_Loopback', C.byref(IAudioClient._iid_), C.addressof(pv), h.QueryInterface(IHandler), C.byref(op)))
assert h.e.wait(8), 'activation timeout'
hr = HRESULT(); u = C.POINTER(IUnknown)()
op.GetActivateResult(C.byref(hr), C.byref(u))
assert u, hr
ac = u.QueryInterface(IAudioClient)
f = FMT(3, 2, 48000, 384000, 8, 32, 0)
this = C.cast(ac, C.c_void_p)
vt = C.cast(C.cast(ac, C.POINTER(C.c_void_p))[0], C.POINTER(C.c_void_p))
ok(C.WINFUNCTYPE(C.c_long, C.c_void_p, C.c_int, W.DWORD, C.c_longlong, C.c_longlong, C.c_void_p, C.c_void_p)(vt[3])(this, 0, 0x20000, 5000000, 0, C.addressof(f), None))
cp = C.c_void_p()
ok(C.WINFUNCTYPE(C.c_long, C.c_void_p, C.POINTER(GUID), C.POINTER(C.c_void_p))(vt[14])(this, C.byref(ICap._iid_), C.byref(cp)))
cap = C.cast(cp, C.POINTER(ICap))

out, sec, tr = sys.argv[1], float(sys.argv[2]), [int(x) for x in sys.argv[3:]]
L = Live(); L('stop_playback'); L('set_current_song_time', time=0.0)
for t in range(4, 9):
    for c in (0, 1): L('stop_clip', track_index=t, clip_index=c)
done = threading.Event()
def go():
    try:
        L('start_playback'); a = L('get_session_info')['current_song_time']
        for t in tr: L('fire_clip', track_index=t, clip_index=1)
        b = L('get_session_info')['current_song_time']; print('触发区间(拍)', round(a, 2), round(b, 2), '同一小节', a // 4 == b // 4)
        time.sleep(sec)
    finally:
        L('stop_playback'); done.set()
buf = []; gl = 0
n = C.c_uint32(); d = C.c_void_p(); fl = W.DWORD(); p = C.c_uint64(); q = C.c_uint64()
ac.Start(); threading.Thread(target=go).start()
while not done.is_set():
    cap.GetNextPacketSize(C.byref(n))
    if not n.value:
        time.sleep(.005); continue
    cap.GetBuffer(C.byref(d), C.byref(n), C.byref(fl), C.byref(p), C.byref(q))
    buf.append(bytes(n.value * 8) if fl.value & 2 else C.string_at(d.value, n.value * 8))
    if fl.value & 1 and len(buf) > 1: gl += 1
    cap.ReleaseBuffer(n.value)
ac.Stop()
x = np.frombuffer(b''.join(buf), np.float32)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', out], input=x.tobytes(), check=True)
print('pid', pid, '秒', round(len(x) / 96000, 2), '断点', gl, '峰值', float(abs(x).max()))
