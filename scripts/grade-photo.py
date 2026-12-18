# Colour grade for the owner's dish photos.
# Usage: python3 scripts/grade-photo.py <original.jpg> <out.jpg>
# Needs Pillow and numpy (pip install pillow numpy).
import sys, numpy as np
from PIL import Image, ImageFilter
def srgb2lin(c): return np.where(c<=0.04045,c/12.92,((c+0.055)/1.055)**2.4)
def lin2srgb(c): return np.where(c<=0.0031308,c*12.92,1.055*np.clip(c,0,None)**(1/2.4)-0.055)
def rgb2hsv(a):
    r,g,b=a[...,0],a[...,1],a[...,2]; mx=a.max(-1); mn=a.min(-1); d=mx-mn+1e-8
    h=np.where(mx==r,((g-b)/d)%6,np.where(mx==g,(b-r)/d+2,(r-g)/d+4))/6
    s=np.where(mx>0,(mx-mn)/(mx+1e-8),0); return h,s,mx
def hsv2rgb(h,s,v):
    i=np.floor(h*6)%6; f=h*6-np.floor(h*6); p=v*(1-s); q=v*(1-f*s); t=v*(1-(1-f)*s)
    out=np.zeros(h.shape+(3,))
    for k,(R,G,B) in enumerate([(v,t,p),(q,v,p),(p,v,t),(p,q,v),(t,p,v),(v,p,q)]):
        m=i==k; out[...,0][m]=R[m]; out[...,1][m]=G[m]; out[...,2][m]=B[m]
    return out
def grade(src,dst,width=2000):
    im=Image.open(src).convert('RGB')
    a=np.asarray(im).astype(np.float64)/255
    # 1. gentle white balance toward neutral (wood dominates, so only 25%)
    mean=a.reshape(-1,3).mean(0); gray=mean.mean(); a=a*(1+0.25*(gray/mean-1))
    a=np.clip(a,0,1)
    # 2. clarity: local contrast on luminance
    L=(0.2126*a[...,0]+0.7152*a[...,1]+0.0722*a[...,2])
    Li=Image.fromarray((L*255).astype('uint8'))
    blur=np.asarray(Li.filter(ImageFilter.GaussianBlur(40))).astype(float)/255
    detail=L-blur
    gain=1+0.2*detail/(L+1e-3)
    a=a*np.clip(gain,0.6,1.6)[...,None]
    a=np.clip(a,0,1)
    # 3. tone curve: soft S, slightly deeper shadows
    x=a; a=x+0.12*(x-0.5)*(1-np.abs(2*x-1))  # contrast around mid
    a=np.clip(a,0,1)**1.04
    # 4. vibrance: boost low saturation, calm the orange wood a little
    h,s,v=rgb2hsv(a)
    wood=np.exp(-((h-0.075)/0.035)**2)*(v<0.75)  # orange-brown hues
    s2=s+0.22*s*(1-s)            # vibrance
    s2=s2*(1-0.12*wood)          # less orange wood
    a=hsv2rgb(h%1,np.clip(s2,0,1),v)
    # 5. vignette (evening feel), food is mostly central
    Hh,Ww=a.shape[:2]; yy,xx=np.mgrid[0:Hh,0:Ww]
    r=np.sqrt(((xx-Ww/2)/(Ww/2))**2+((yy-Hh*0.52)/(Hh/2))**2)
    vig=1-0.26*np.clip((r-0.55)/0.9,0,1)**1.6
    a=a*vig[...,None]
    out=Image.fromarray((np.clip(a,0,1)*255+0.5).astype('uint8'))
    # 6. fine sharpen
    out=out.filter(ImageFilter.UnsharpMask(radius=1.4,percent=40,threshold=2))
    if out.width>width: out=out.resize((width,round(out.height*width/out.width)),Image.LANCZOS)
    out.save(dst,quality=86,optimize=True,progressive=True)
if __name__=='__main__': grade(sys.argv[1],sys.argv[2])
