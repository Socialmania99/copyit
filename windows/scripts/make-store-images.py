from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os
OUT=os.environ.get('OUT','.')
icon=Image.open('/home/claude/copyit-windows/build/icon.png').convert('RGBA')
bb=icon.getbbox(); icon=icon.crop(bb)
F='/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf'
FR='/usr/share/fonts/truetype/google-fonts/Poppins-Regular.ttf'
if not os.path.exists(FR): FR=F
def bg(w,h):
    im=Image.new('RGB',(w,h))
    px=Image.linear_gradient('L').resize((w,h)).rotate(0)
    a=Image.new('RGB',(w,h),(14,26,54)); b=Image.new('RGB',(w,h),(30,74,150))
    im=Image.composite(b,a,px)
    d=Image.new('RGBA',(w,h),(0,0,0,0)); dd=ImageDraw.Draw(d)
    r=int(max(w,h)*0.45); dd.ellipse((w-r,-r//2,w+r//2,r),fill=(255,150,40,35))
    d=d.filter(ImageFilter.GaussianBlur(max(w,h)//12))
    return Image.alpha_composite(im.convert('RGBA'),d)
def paste_icon(im,size,cx,cy):
    ic=icon.resize((size,int(size*icon.height/icon.width)),Image.LANCZOS)
    sh=Image.new('RGBA',im.size,(0,0,0,0))
    s=Image.new('RGBA',ic.size,(0,0,0,110)); s.putalpha(ic.getchannel('A').point(lambda v:v*110//255))
    sh.paste(s,(cx-ic.width//2,cy-ic.height//2+size//25),s)
    sh=sh.filter(ImageFilter.GaussianBlur(size//30))
    im.alpha_composite(sh); im.alpha_composite(ic,(cx-ic.width//2,cy-ic.height//2))
def text(im,t,cx,cy,font,size,fill=(255,255,255)):
    d=ImageDraw.Draw(im); f=ImageFont.truetype(font,size)
    w=d.textlength(t,font=f); d.text((cx-w/2,cy),t,font=f,fill=fill)
def poster(w,h):
    im=bg(w,h); k=w/720
    paste_icon(im,int(430*k),w//2,int(400*k))
    text(im,'Copyit',w//2,int(700*k),F,int(110*k))
    text(im,'Clipboard history for Windows',w//2,int(850*k),FR,int(34*k),(200,220,255))
    text(im,'Private  ·  Free  ·  No account',w//2,int(910*k),FR,int(30*k),(255,190,110))
    return im
def box(w,h):
    im=bg(w,h); k=w/1080
    paste_icon(im,int(520*k),w//2,int(400*k))
    text(im,'Copyit',w//2,int(700*k),F,int(140*k))
    text(im,'Clipboard history for Windows',w//2,int(930*k),FR,int(44*k),(200,220,255))
    return im
def hero(w,h,title=False):
    im=bg(w,h); k=w/1920
    # decorative blurred clip cards, no text
    lay=Image.new('RGBA',im.size,(0,0,0,0)); d=ImageDraw.Draw(lay)
    import random; random.seed(4)
    for i in range(7):
        x=int((900+i*140)*k); y=int((120+(i%3)*300)*k); cw=int(520*k); ch=int(150*k)
        d.rounded_rectangle((x,y,x+cw,y+ch),int(24*k),fill=(255,255,255,22),outline=(255,255,255,40),width=max(1,int(2*k)))
        for j in range(3):
            d.rounded_rectangle((x+int(30*k),y+int((30+j*38)*k),x+int((30+random.randint(200,440))*k),y+int((52+j*38)*k)),int(8*k),fill=(255,255,255,45))
    im=Image.alpha_composite(im,lay)
    paste_icon(im,int(520*k),int(520*k),h//2)
    if title: text(im,'Copyit',int(1180*k),int(440*k),F,int(130*k))
    return im
def tile(s):
    im=Image.new('RGBA',(s,s),(0,0,0,0)); bgc=bg(s,s)
    m=Image.new('L',(s,s),0); ImageDraw.Draw(m).rounded_rectangle((0,0,s-1,s-1),s//5,fill=255)
    im.paste(bgc,(0,0),m); ic=icon.resize((int(s*.74),int(s*.74*icon.height/icon.width)),Image.LANCZOS)
    im.alpha_composite(ic,((s-ic.width)//2,(s-ic.height)//2)); return im
def sv(im,n): im.convert('RGBA').save(os.path.join(OUT,n),optimize=True)
os.makedirs(OUT,exist_ok=True)
for w,h in((720,1080),(1440,2160)): sv(poster(w,h),f'poster-9x16-{w}x{h}.png')
for s in(1080,2160): sv(box(s,s),f'boxart-1x1-{s}x{s}.png')
for s in(300,150,71): sv(tile(s),f'app-tile-{s}x{s}.png')
for w,h in((1920,1080),(3840,2160)): sv(hero(w,h),f'super-hero-16x9-{w}x{h}-NO-TITLE.png')
def key():
    im=bg(584,800); paste_icon(im,360,292,290); text(im,'Copyit',292,520,F,96)
    text(im,'Clipboard history for Windows',292,650,FR,28,(200,220,255)); text(im,'Private  ·  Free  ·  No account',292,700,FR,25,(255,190,110)); return im
sv(key(),'xbox-branded-key-art-584x800.png')
sv(hero(1920,1080,True),'xbox-titled-hero-1920x1080.png')
sv(box(1080,1080),'xbox-featured-promo-square-1080x1080.png')
