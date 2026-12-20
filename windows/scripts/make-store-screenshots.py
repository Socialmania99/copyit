"""Plain Store screenshots (policy: show the real app): 1920x1080, the real window with a Windows title bar, nothing cropped or zoomed, no marketing text."""
import os,sys,importlib.util
from PIL import Image,ImageDraw,ImageFilter
src=open('/home/claude/copyit-windows/scripts/make-presentation-v2.py',encoding='utf8').read().split("if __name__")[0]
ns={'__name__':'x'}; exec(src,ns)
chrome=ns['chrome']; S=ns['S']; B=ns['B']
OUT3='/home/claude/copyit-upload-pack/03-MICROSOFT-STORE/screenshots'
NAMES=[('01-dashboard-sensitive-blur','d1-dashboard','win','Copyit'),('02-privacy-screen','d3-privacy','win','Copyit'),('03-dashboard-dark','d7-dark','win','Copyit'),
 ('04-settings-desktop-privacy','d5-privacy-tools','win','Copyit'),('05-capture-tools','d6-tools','win','Copyit'),('06-side-panel','p-panel','tall',None),
 ('07-capture-studio','p-studio','tall','Copyit Capture Studio'),('08-floating-window','p-float','tall',None)]
_D=None
def desk():
    global _D
    if _D is None:
        import numpy as np
        W,H=1920,1080; x=np.linspace(0,1,W)[None,:]; y=np.linspace(0,1,H)[:,None]; t=x*.5+y*.5
        a=np.stack([214-40*t,224-34*t,244-30*t],-1).astype('uint8'); _D=Image.fromarray(a,'RGB').convert('RGBA')
    return _D.copy()
def shadow(c,w,x,y):
    sh=Image.new('RGBA',c.size,(0,0,0,0)); s=Image.new('RGBA',w.size,(0,0,0,110)); s.putalpha(w.getchannel('A').point(lambda v:v*110//255)); sh.paste(s,(x,y+16),s); c.alpha_composite(sh.filter(ImageFilter.GaussianBlur(26)))
def make(code,outdirs):
    for fn,key,kind,title in NAMES:
        p=f'{S}/{code}/{key}.png'
        if not os.path.exists(p): print('missing',p); continue
        s=Image.open(p).convert('RGB'); c=desk()
        if kind=='win': w=chrome(s,1760,title); 
        else:
            h=980 if title else 940; s=s.resize((int(s.width*(h-(40 if title else 0))/s.height),h-(40 if title else 0)),Image.LANCZOS)
            if title: w=chrome(s,s.width,title)
            else:
                w=Image.new('RGBA',s.size,(0,0,0,0)); m=Image.new('L',s.size,0); ImageDraw.Draw(m).rounded_rectangle((0,0,s.width-1,s.height-1),12,fill=255); w.paste(s,(0,0),m)
        x=(1920-w.width)//2; y=(1080-w.height)//2; shadow(c,w,x,y); c.alpha_composite(w,(x,y))
        for d in outdirs: os.makedirs(d,exist_ok=True); c.convert('RGB').save(f'{d}/{fn}.png',optimize=True)
if __name__=='__main__':
    for code in (sys.argv[1:] or ns['H']):
        make(code,[f'{B}/{code}/screenshots']+([OUT3] if code=='en-US' else []))
        print(code,'ok')
