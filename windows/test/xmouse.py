import sys,time
from Xlib import X, display
from Xlib.ext import xtest
d=display.Display()
def move(x,y): xtest.fake_input(d,X.MotionNotify,x=int(x),y=int(y)); d.sync()
a=sys.argv[1:]
if a[0]=='drag':
    x0,y0,x1,y1=map(int,a[1:5]); move(x0,y0); time.sleep(.2)
    xtest.fake_input(d,X.ButtonPress,1); d.sync(); time.sleep(.3)
    for i in range(1,11): move(x0+(x1-x0)*i/10,y0+(y1-y0)*i/10); time.sleep(.06)
    time.sleep(.3); xtest.fake_input(d,X.ButtonRelease,1); d.sync()
