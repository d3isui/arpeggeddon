import sys, glob
from PIL import Image
files=sys.argv[2:]; cols=int(sys.argv[1]); w,h=320,240
rows=(len(files)+cols-1)//cols; sheet=Image.new('RGB',(cols*w,rows*h),'black')
for i,f in enumerate(files): sheet.paste(Image.open(f).resize((w,h),Image.LANCZOS),((i%cols)*w,(i//cols)*h))
sheet.save('test/sheet.png')
