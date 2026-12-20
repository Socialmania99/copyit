import re,os,sys
from PIL import Image,ImageDraw,ImageFont,ImageFilter
B='/home/claude/copyit-upload-pack/06-STORE-LANGUAGES'
INT='/usr/share/fonts/opentype/inter/Inter-Bold.otf'; INR='/usr/share/fonts/opentype/inter/Inter-Regular.otf'
CJK='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'; CJKR='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
FONTS={'ar-SA':('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf','/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',0),
'hi-IN':('/usr/share/fonts/truetype/freefont/FreeSansBold.ttf','/usr/share/fonts/truetype/freefont/FreeSans.ttf',0),
'ja-JP':(CJK,CJKR,0),'ko-KR':(CJK,CJKR,1),'zh-CN':(CJK,CJKR,2),'zh-TW':(CJK,CJKR,3)}
H={
'en-US':["Sensitive clips, blurred automatically","Privacy screen for screen sharing","Search, tag and organise everything","You control every privacy switch","Copy text from anywhere on screen","Side panel, always at hand","Capture Studio: shoot, record, stream","Floating Copyit, always on top"],
'ar-SA':["المحتوى الحساس يُحجب تلقائيًا","شاشة الخصوصية لمشاركة الشاشة","ابحث ووسِّم ونظّم كل شيء","أنت تتحكم في كل خيار للخصوصية","انسخ النص من أي مكان على الشاشة","اللوحة الجانبية دائمًا في متناولك","استوديو الالتقاط: صوّر وسجّل وبُثّ","Copyit العائم فوق كل النوافذ"],
'zh-CN':["敏感内容自动模糊","共享屏幕时的隐私屏幕","搜索、标记、整理一切","每项隐私功能由你掌控","屏幕上任何文字都能复制","侧边栏，随手可用","Capture Studio：截图、录屏、直播","始终置顶的悬浮 Copyit"],
'zh-TW':["敏感內容自動模糊","分享螢幕時的隱私螢幕","搜尋、標籤、整理一切","每項隱私功能由你掌控","螢幕上任何文字都能複製","側邊面板，隨手可用","Capture Studio：截圖、錄影、直播","永遠置頂的浮動 Copyit"],
'fr-FR':["Contenu sensible flouté automatiquement","Écran de confidentialité pour le partage d’écran","Recherchez, étiquetez, organisez tout","Chaque réglage de confidentialité est à vous","Copiez le texte de n’importe où à l’écran","Panneau latéral toujours à portée de main","Capture Studio : capturez, enregistrez, diffusez","Copyit flottant, toujours au premier plan"],
'de-DE':["Sensible Inhalte automatisch unscharf","Datenschutzbildschirm fürs Teilen","Alles suchen, taggen, ordnen","Jede Datenschutz-Option liegt bei Ihnen","Text von überall auf dem Bildschirm kopieren","Seitenleiste immer griffbereit","Capture Studio: aufnehmen, filmen, streamen","Schwebendes Copyit, immer im Vordergrund"],
'hi-IN':["संवेदनशील क्लिप अपने-आप धुंधली","स्क्रीन शेयरिंग के लिए प्राइवेसी स्क्रीन","सब कुछ खोजें, टैग करें, सजाएँ","हर प्राइवेसी स्विच आपके हाथ में","स्क्रीन से कहीं से भी टेक्स्ट कॉपी करें","साइड पैनल, हमेशा हाथ के पास","कैप्चर स्टूडियो: खींचें, रिकॉर्ड करें, स्ट्रीम करें","फ़्लोटिंग Copyit, हमेशा ऊपर"],
'it-IT':["Contenuti sensibili sfocati in automatico","Schermo privacy per la condivisione","Cerca, etichetta e organizza tutto","Ogni impostazione privacy è tua","Copia il testo da qualsiasi punto dello schermo","Pannello laterale sempre a portata di mano","Capture Studio: cattura, registra, trasmetti","Copyit flottante, sempre in primo piano"],
'ja-JP':["機密クリップを自動でぼかす","画面共有向けプライバシー画面","検索・タグ付け・整理が自由自在","プライバシー設定はすべて自分で選べる","画面上のどこからでも文字をコピー","サイドパネルでいつでもすぐ手元に","Capture Studio：撮影・録画・配信","常に最前面のフローティング Copyit"],
'ko-KR':["민감한 클립을 자동으로 흐리게","화면 공유를 위한 개인정보 보호 화면","검색, 태그, 정리를 한 번에","모든 개인정보 보호 설정은 내 손에","화면 어디서든 텍스트 복사","사이드 패널을 언제나 가까이","캡처 스튜디오: 촬영, 녹화, 스트리밍","항상 위에 떠 있는 플로팅 Copyit"],
'pt-BR':["Conteúdo sensível desfocado automaticamente","Tela de privacidade para compartilhar a tela","Pesquise, marque e organize tudo","Você controla cada opção de privacidade","Copie texto de qualquer lugar da tela","Painel lateral sempre à mão","Capture Studio: capture, grave, transmita","Copyit flutuante, sempre por cima"],
'ru-RU':["Конфиденциальные клипы размываются сами","Экран приватности для показа экрана","Поиск, теги и порядок во всём","Каждым параметром приватности управляете вы","Копируйте текст с любого места экрана","Боковая панель всегда под рукой","Capture Studio: снимайте, записывайте, транслируйте","Плавающий Copyit поверх всех окон"],
'es-ES':["Contenido sensible difuminado automáticamente","Pantalla de privacidad para compartir pantalla","Busca, etiqueta y organiza todo","Tú controlas cada opción de privacidad","Copia texto desde cualquier parte de la pantalla","Panel lateral siempre a mano","Capture Studio: captura, graba, retransmite","Copyit flotante, siempre encima"]}
CJKL={'ja-JP','zh-CN','zh-TW'}
def font(code,bold,size):
    if code in FONTS:
        b,r,i=FONTS[code]; return ImageFont.truetype(b if bold else r,size,index=i)
    return ImageFont.truetype(INT if bold else INR,size)
def wrap(d,t,f,maxw,code):
    toks=list(t) if code in CJKL else t.split(' ')
    sep='' if code in CJKL else ' '; lines=[];cur=''
    for w in toks:
        c=(cur+sep+w) if cur else w
        if d.textlength(c,font=f)<=maxw: cur=c
        else:
            if cur: lines.append(cur)
            cur=w
    if cur: lines.append(cur)
    return lines
def bg(w,h):
    a=Image.new('RGB',(w,h),(13,24,52)); b=Image.new('RGB',(w,h),(31,78,158))
    import numpy as np
    yy,xx=np.mgrid[0:h,0:w]; t=((xx/w)*0.45+(yy/h)*0.55); m=Image.fromarray((np.clip(t,0,1)*255).astype('uint8'))
    im=Image.composite(b,a,m).convert('RGBA')
    g=Image.new('RGBA',(w,h),(0,0,0,0)); d=ImageDraw.Draw(g)
    d.ellipse((w-600,-300,w+300,500),fill=(255,150,40,55)); d.ellipse((-300,h-350,500,h+300),fill=(70,140,255,60))
    return Image.alpha_composite(im,g.filter(ImageFilter.GaussianBlur(120)))
icon=Image.open('/home/claude/copyit-windows/build/icon.png').convert('RGBA'); icon=icon.crop(icon.getbbox())
def frame(src,tw):
    th=int(tw*9/16); s=src.convert('RGB').resize((tw,th),Image.LANCZOS)
    bar=int(tw*0.034); W,Hh=tw,th+bar
    win=Image.new('RGBA',(W,Hh),(245,247,252,255)); d=ImageDraw.Draw(win)
    r=bar//5
    for i,c in enumerate([(255,95,87),(254,188,46),(40,200,64)]): d.ellipse((bar//2+i*r*3,bar//2-r,bar//2+i*r*3+2*r,bar//2+r),fill=c)
    win.paste(s,(0,bar))
    m=Image.new('L',(W,Hh),0); ImageDraw.Draw(m).rounded_rectangle((0,0,W-1,Hh-1),22,fill=255)
    out=Image.new('RGBA',(W,Hh),(0,0,0,0)); out.paste(win,(0,0),m); return out
def make(code,i,src,sub):
    W,Hh=1920,1080; im=bg(W,Hh); rtl=code=='ar-SA'
    fr=frame(src,1100); sh=Image.new('RGBA',(W,Hh),(0,0,0,0))
    px=W-fr.width-50 if not rtl else 50; py=(Hh-fr.height)//2+30
    s=Image.new('RGBA',fr.size,(0,0,0,150)); s.putalpha(fr.getchannel('A').point(lambda v:v*150//255))
    sh.paste(s,(px,py+30),s); sh=sh.filter(ImageFilter.GaussianBlur(35)); im.alpha_composite(sh); im.alpha_composite(fr,(px,py))
    d=ImageDraw.Draw(im); tx0=90 if not rtl else W-90; tmax=600
    ic=icon.resize((70,int(70*icon.height/icon.width)),Image.LANCZOS)
    iy=110
    if rtl: im.alpha_composite(ic,(tx0-70,iy)); d.text((tx0-70-14,iy+12),"Copyit",font=font('en-US',True,38),fill='white',anchor='ra')
    else: im.alpha_composite(ic,(tx0,iy)); d.text((tx0+84,iy+12),"Copyit",font=font('en-US',True,38),fill='white')
    hf=font(code,True,62 if code not in CJKL else 60); y=300
    kw=dict(direction='rtl',language='ar') if rtl else {}
    for ln in wrap(d,H[code][i],hf,tmax,code):
        if rtl: d.text((tx0,y),ln,font=hf,fill='white',anchor='ra',**kw)
        else: d.text((tx0,y),ln,font=hf,fill='white')
        y+=int(hf.size*1.28)
    d.rounded_rectangle((tx0 if not rtl else tx0-90,y+14,(tx0+90) if not rtl else tx0,y+20),3,fill=(255,170,70)); y+=60
    sf=font(code,False,28)
    for ln in wrap(d,sub,sf,tmax,code)[:5]:
        if rtl: d.text((tx0,y),ln,font=sf,fill=(205,222,255),anchor='ra',**kw)
        else: d.text((tx0,y),ln,font=sf,fill=(205,222,255))
        y+=int(sf.size*1.55)
    return im.convert('RGB')
def caps(code):
    t=open(f'{B}/{code}/listing.md',encoding='utf8').read()
    blk=re.search(r'## Screenshot captions\n```\n(.*?)\n```',t,re.S).group(1).split('\n')
    out=[]
    for l in blk:
        c=l.split('|',1)[-1].strip(); m=re.match(r'(.+?[.。।!！])(\s|$)',c); out.append((m.group(1) if m else c))
    return out
files=['01-dashboard-sensitive-blur','02-privacy-screen','03-dashboard-dark','04-settings-desktop-privacy','05-capture-tools','06-side-panel','07-capture-studio','08-floating-window']
for code in (sys.argv[1:] or H):
    od=f'{B}/{code}/presentation-images'; os.makedirs(od,exist_ok=True); cs=caps(code)
    for i,f in enumerate(files):
        make(code,i,(lambda im:im.crop((400,0,1500,619)) if i<3 else im)(Image.open(f'{B}/{code}/screenshots/{f}.png')),cs[i]).save(f'{od}/{f}.png',optimize=True)
    print(code,'ok')
