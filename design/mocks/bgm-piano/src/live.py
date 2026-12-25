import socket,json
class Live:
    def __init__(s): s.k=socket.create_connection(('127.0.0.1',9877),5); s.k.settimeout(45)
    def __call__(s,t,**p):
        s.k.sendall(json.dumps({'type':t,'params':p}).encode()); b=b''
        while 1:
            d=s.k.recv(65536)
            if not d: raise RuntimeError('closed')
            b+=d
            try: r=json.loads(b.decode()); break
            except ValueError: pass
        if r.get('status')!='success': raise RuntimeError(t+': '+str(r))
        return r['result']
