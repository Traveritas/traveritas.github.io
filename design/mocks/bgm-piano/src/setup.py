from live import Live
L=Live()
P='query:Sounds#Piano%20&%20Keys:FileId_';D='query:Sounds#Pad:FileId_';F='query:AudioFx#'
T=[('醒 · 钢琴',P+'4835',['EQ%20Eight','Hybrid%20Reverb','Utility']),
('醒 · 底',D+'6075',['EQ%20Eight','Hybrid%20Reverb','Utility']),
('梦 · 琴',P+'7135',['EQ%20Eight','Echo','Hybrid%20Reverb','Utility']),
('梦 · 雾',D+'6672',['EQ%20Eight','Hybrid%20Reverb','Utility']),
('梦 · 远钟',P+'7027',['EQ%20Eight','Echo','Hybrid%20Reverb','Utility'])]
assert L('get_session_info')['track_count']==4
L('set_tempo',tempo=72.0)
for n,u,fx in T:
    r=L('create_midi_track',index=-1);i=r['index'];L('set_track_name',track_index=i,name=n)
    for x in [u]+[F+f for f in fx]:
        try:L('load_browser_item',track_index=i,item_uri=x)
        except Exception as e:print('ERR',n,x,e)
    t=L('get_track_info',track_index=i);print(i,n,[d['name'] for d in t['devices']])
for d in range(5):
    r=L('get_device_parameters',track_index=6,device_index=d)['device']
    print('\n##',r['name'],[(p.get('index'),p['name'],round(p['value'],3),p['min'],p['max']) for p in r['parameters'] if not (r['name'].startswith('EQ') and p['name'][0] in '345678')])
