import re,itertools

def rgba(s):
 s=s.strip()
 if s=='transparent':return [0,0,0,0]
 vals=[float(x) for x in re.findall(r'[-+]?(?:\d*\.)?\d+',s[s.index('(')+1:])]
 if s.startswith('color(srgb'):return [v*255 for v in vals[:3]]+[vals[3] if len(vals)>3 else 1]
 if s.startswith('rgb'):return vals[:3]+[vals[3] if len(vals)>3 else 1]
 raise ValueError(s)
def over(a,b):
 alpha=a[3]+b[3]*(1-a[3]);return [(a[i]*a[3]+b[i]*b[3]*(1-a[3]))/alpha for i in range(3)]+[alpha] if alpha else [0,0,0,0]
def lum(c):
 f=lambda v:v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
 return sum(f(v/255)*w for v,w in zip(c,[.2126,.7152,.0722]))
def measure(d):
 rows=[];unsupported=[]
 for r in d['rows']:
  ink=rgba(r['foreground']);ink[3]*=float(r['inkOpacity']);candidates=[(ink,[0,0,0,0])]
  for i in r['chain']:
   n=d['nodes'][i];base=rgba(n['background']);layers=[base]
   if n['image']!='none':
    stops=re.findall(r'rgba?\([^)]*\)|color\(srgb[^)]*\)',n['image'])
    if not stops or 'url(' in n['image']:unsupported.append({'text':r['text'],'image':n['image']})
    else:layers+=[over(rgba(x),base) for x in stops]
   combos=[]
   for fg,bg in candidates:
    for layer in layers:
     a,b=over(fg,layer),over(bg,layer);a[3]*=float(n['opacity']);b[3]*=float(n['opacity']);combos.append((a,b))
   candidates=list({str(c):c for c in combos}.values())
  ratios=[]
  for a,b in candidates:
   fg,bg=over(a,[255,255,255,1]),over(b,[255,255,255,1]);la,lb=lum(fg),lum(bg);ratios.append(((max(la,lb)+.05)/(min(la,lb)+.05),fg,bg))
  ratio,fg,bg=min(ratios,key=lambda c:c[0]);rows.append({**r,'ratio':ratio,'compositedForeground':fg,'compositedBackground':bg})
 return {'rows':rows,'unsupported':unsupported,'failures':[r for r in rows if r['ratio']<4.5]}
