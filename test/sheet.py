import sys
from PIL import Image
names=sys.argv[2:]; tiles=[Image.open(f'test/{n}.png').crop((628,32,1272,712)) for n in names]
cols=2 if len(tiles)<=4 else 3; rows=(len(tiles)+cols-1)//cols; s=float(sys.argv[1]); w=int(644*s); h=int(680*s)
sheet=Image.new('RGB',(cols*w,rows*h))
for i,t in enumerate(tiles): sheet.paste(t.resize((w,h),Image.NEAREST if s>=1 else Image.LANCZOS),((i%cols)*w,(i//cols)*h))
sheet.save('test/sheet.png')
