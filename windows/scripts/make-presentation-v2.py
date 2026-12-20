import re,os,sys,importlib.util
from PIL import Image,ImageDraw,ImageFont,ImageFilter
spec=importlib.util.spec_from_file_location('v1','/home/claude/copyit-windows/scripts/make-presentation-shots.py')
src=open('/home/claude/copyit-windows/scripts/make-presentation-shots.py').read().split("files=['01-dashboard")[0]
ns={}; exec(src,ns)
H=ns['H']; font=ns['font']; wrap=ns['wrap']; bg=ns['bg']; icon=ns['icon']; B=ns['B']; CJKL=ns['CJKL']
S='/home/claude/copyit-windows/store-screenshots-v2'
# new appearance slide: headline, subtitle
APP={'en-US':("Light, dark and ten theme colours","Choose light, dark or automatic, then pick one of ten theme colours for buttons and highlights."),
'ar-SA':("فاتح وداكن وعشرة ألوان للمظهر","اختر الوضع الفاتح أو الداكن أو التلقائي، ثم اختر أحد عشرة ألوان للمظهر للأزرار والعناصر المميّزة."),
'zh-CN':("浅色、深色与十种主题色","可选浅色、深色或自动，再从十种主题色中选一种用于按钮和高亮。"),
'zh-TW':("淺色、深色與十種主題色","可選淺色、深色或自動，再從十種主題色中選一種用於按鈕和強調。"),
'fr-FR':("Clair, sombre et dix couleurs de thème","Choisissez clair, sombre ou automatique, puis l'une des dix couleurs de thème pour les boutons et les accents."),
'de-DE':("Hell, dunkel und zehn Designfarben","Wählen Sie hell, dunkel oder automatisch und danach eine von zehn Designfarben für Schaltflächen und Akzente."),
'hi-IN':("हल्का, गहरा और दस थीम रंग","हल्का, गहरा या ऑटो चुनें, फिर बटन और हाइलाइट के लिए दस थीम रंगों में से एक चुनें।"),
'it-IT':("Chiaro, scuro e dieci colori del tema","Scegli chiaro, scuro o automatico, poi uno dei dieci colori del tema per pulsanti ed evidenziazioni."),
'ja-JP':("ライト・ダーク・10色のテーマカラー","ライト、ダーク、自動から選び、ボタンやハイライトに使う10色のテーマカラーから1つ選べます。"),
'ko-KR':("라이트, 다크, 10가지 테마 색상","라이트, 다크, 자동 중에서 고르고 버튼과 강조에 쓸 10가지 테마 색상 중 하나를 선택하세요."),
'pt-BR':("Claro, escuro e dez cores de tema","Escolha claro, escuro ou automático e depois uma das dez cores de tema para botões e destaques."),
'ru-RU':("Светлая, тёмная и десять цветов темы","Выберите светлую, тёмную или автоматическую тему, затем один из десяти цветов темы для кнопок и акцентов."),
'es-ES':("Claro, oscuro y diez colores de tema","Elige claro, oscuro o automático y después uno de diez colores de tema para botones y resaltados.")}
CAPIDX={'dashboard':0,'closeup':1,'privacy':2,'appearance':3,'tools':4,'panel':5,'studio':6,'float':7,'ocr':8}
ORDER=[('01-dashboard','dashboard'),('02-sensitive-blur','closeup'),('03-privacy-screen','privacy'),('04-colours-themes','appearance'),('05-privacy-tools','tools'),('06-quick-panel-side-panel','panel'),('07-capture-studio','studio'),('08-floating-window','float'),('09-screen-text-tools','ocr')]
HIDX={'dashboard':2,'closeup':0,'privacy':1,'tools':3,'ocr':4,'panel':5,'studio':6,'float':7}
def rr(im,r):
    m=Image.new('L',im.size,0); ImageDraw.Draw(m).rounded_rectangle((0,0,im.width-1,im.height-1),r,fill=255)
    o=Image.new('RGBA',im.size,(0,0,0,0)); o.paste(im.convert('RGB'),(0,0),m); return o
def chrome(src,tw,title='Copyit'):
    """a real Windows 11 style title bar: app icon + title on the left, minimise / maximise / close on the right"""
    th=int(tw*src.height/src.width); s=src.convert('RGB').resize((tw,th),Image.LANCZOS); bar=40
    win=Image.new('RGBA',(tw,th+bar),(243,243,243,255)); d=ImageDraw.Draw(win)
    ic=icon.resize((20,int(20*icon.height/icon.width)),Image.LANCZOS); win.alpha_composite(ic,(14,(bar-ic.height)//2))
    d.text((44,bar//2),title,font=font('en-US',False,17),fill=(32,32,32),anchor='lm')
    cy=bar//2; k=tw-46*3
    d.line((k+17,cy,k+29,cy),fill=(40,40,40),width=2)
    d.rectangle((k+46+17,cy-6,k+46+29,cy+6),outline=(40,40,40),width=2)
    x0=k+92+17; d.line((x0,cy-6,x0+12,cy+6),fill=(40,40,40),width=2); d.line((x0,cy+6,x0+12,cy-6),fill=(40,40,40),width=2)
    win.paste(s,(0,bar)); d.line((0,bar-1,tw,bar-1),fill=(225,225,225),width=1)
    m=Image.new('L',win.size,0); ImageDraw.Draw(m).rounded_rectangle((0,0,win.width-1,win.height-1),10,fill=255)
    o=Image.new('RGBA',win.size,(0,0,0,0)); o.paste(win,(0,0),m); return o
def shadow(canvas,w,x,y,blur=38,a=150):
    sh=Image.new('RGBA',canvas.size,(0,0,0,0)); s=Image.new('RGBA',w.size,(0,0,0,a)); s.putalpha(w.getchannel('A').point(lambda v:v*a//255))
    sh.paste(s,(x,y+28),s); canvas.alpha_composite(sh.filter(ImageFilter.GaussianBlur(blur)))
def caps(code):
    t=open(f'{B}/{code}/listing.md',encoding='utf8').read()
    blk=re.search(r'## Screenshot captions\n```\n(.*?)\n```',t,re.S).group(1).split('\n'); out=[]
    for l in blk:
        c=l.split('|',1)[-1].strip(); m=re.match(r'(.+?[.。।!！])(\s|$)',c); out.append(m.group(1) if m else c)
    return out
def compose(code,key,fn,cs):
    W,Hh=1920,1080; im=bg(W,Hh); rtl=code=='ar-SA'; left_text=(int(fn[:2])%2==1)
    if rtl: left_text=not left_text
    d0=f'{S}/{code}'; L=lambda n:Image.open(f'{d0}/{n}.png').convert('RGB')
    area=(780,1080)  # media area width
    wins=[]
    if key in('dashboard','privacy'): w=chrome(L('d1-dashboard' if key=='dashboard' else 'd3-privacy'),1100); wins=[(w,0,0)]
    elif key=='closeup': w=chrome(L('d2-closeup'),1100); wins=[(w,0,0)]
    elif key=='appearance': w=chrome(L('d4-appearance'),1100); wins=[(w,0,0)]
    elif key=='tools': w=chrome(L('d5-privacy-tools'),1100); wins=[(w,0,0)]
    elif key=='ocr': w=chrome(L('d6-tools'),1100); wins=[(w,0,0)]
    elif key=='studio': s=L('p-studio'); s=s.resize((int(s.width*860/s.height),860)); wins=[(chrome(s,s.width,'Copyit Capture Studio'),0,0)]
    elif key=='float': s=L('p-float'); s=s.resize((int(s.width*820/s.height),820)); wins=[(rr(s,20),0,0)]
    elif key=='panel':
        a=L('p-popup'); a=a.resize((int(a.width*760/a.height),760)); b=L('p-panel'); b=b.resize((int(b.width*860/b.height),860))
        wins=[(rr(a,20),0,0),(rr(b,20),a.width+60,0)]
    # media box
    mw=max(x+w.width for w,x,_ in wins); mh=max(y+w.height for w,_,y in wins)
    cx0=(W-1100-50) if not left_text is False else 50
    if left_text: cx=W-50-mw if mw>=1100 else W-70-((1100-mw)//2)-mw
    else: cx=50+((1100-mw)//2) if mw<1100 else 50
    cy=(Hh-mh)//2+18
    for w,x,y in wins: shadow(im,w,cx+x,cy+y); im.alpha_composite(w,(cx+x,cy+y))
    d=ImageDraw.Draw(im); tmax=600; tx0=90 if left_text else W-90; right=not left_text
    if rtl and left_text: tx0=90+tmax
    rtlt=rtl
    ic=icon.resize((70,int(70*icon.height/icon.width)),Image.LANCZOS)
    if rtlt or (right and False): pass
    lf=font('en-US',True,38)
    if rtlt: im.alpha_composite(ic,(tx0-70,110)); d.text((tx0-84,122),'Copyit',font=lf,fill='white',anchor='ra')
    elif left_text: im.alpha_composite(ic,(tx0,110)); d.text((tx0+84,122),'Copyit',font=lf,fill='white')
    else: im.alpha_composite(ic,(W-90-70,110)); d.text((W-90-84,122),'Copyit',font=lf,fill='white',anchor='ra')
    ralign=rtlt or (not left_text)
    hf=font(code,True,62 if code not in CJKL else 60); y=300
    kw=dict(direction='rtl',language='ar') if rtlt else {}
    head,sub=(APP[code] if key=='appearance' else (H[code][HIDX[key]],cs[CAPIDX[key]]))
    for ln in wrap(d,head,hf,tmax,code):
        if ralign: d.text((tx0,y),ln,font=hf,fill='white',anchor='ra',**kw)
        else: d.text((tx0,y),ln,font=hf,fill='white')
        y+=int(hf.size*1.28)
    d.rounded_rectangle(((tx0-90) if ralign else tx0,y+14,tx0 if ralign else tx0+90,y+20),3,fill=(255,170,70)); y+=60
    sf=font(code,False,28)
    for ln in wrap(d,sub,sf,tmax,code)[:5]:
        if ralign: d.text((tx0,y),ln,font=sf,fill=(205,222,255),anchor='ra',**kw)
        else: d.text((tx0,y),ln,font=sf,fill=(205,222,255))
        y+=int(sf.size*1.55)
    return im.convert('RGB'),head,sub
if __name__=='__main__':
    for code in (sys.argv[1:] or H):
        od=f'{B}/{code}/presentation-images'; os.makedirs(od,exist_ok=True)
        for f in os.listdir(od): os.remove(f'{od}/{f}')
        cs=caps(code) if not os.path.exists(f'{B}/{code}/.caps9') else None
        cs=caps(code)
        for fn,key in ORDER:
            im,h,s=compose(code,key,fn,cs); im.save(f'{od}/{fn}.png',optimize=True)
        print(code,'ok')
