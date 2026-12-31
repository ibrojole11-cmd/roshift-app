# Builds the compact API index from Roblox's official docs (creator-docs). python3 api.py <creator-docs folder> <out.json> [globalTypes.None.d.luau]
# The docs leave some real things out. The last file, made by luau-lsp from Roblox's own API dump, gives the names of those, so nothing real is called made up.
import sys,os,re,json,yaml,subprocess
root,out=sys.argv[1:3]; types=sys.argv[3] if len(sys.argv)>3 else None; base=os.path.join(root,'content/en-us/reference/engine')
L=getattr(yaml,'CSafeLoader',yaml.SafeLoader); load=lambda p:yaml.load(open(p,encoding='utf8'),L)
def words(t,n=150):
    t=re.sub(r'`(?:Class|Datatype|Enum|Library|Global)\.([^`|]+)(?:\|([^`]+))?`',lambda m:m.group(2) or m.group(1),t or ''); t=re.sub(r'\[([^\]]+)\]\([^)]*\)',r'\1',t).replace('`','').replace('**',''); t=re.sub(r'\s+',' ',t).strip()
    m=re.match(r'(.+?[.!])(?:\s|$)',t); t=m.group(1) if m else t; return t[:n-1]+'…' if len(t)>n else t
short=lambda n:re.split(r'[.:]',n,1)[-1]
flag=lambda x:''.join(c for c,ok in (('d',bool((x.get('deprecation_message') or '').strip()) or 'Deprecated' in (x.get('tags') or [])),('r','ReadOnly' in (x.get('tags') or [])),('y','Yields' in (x.get('tags') or []) or 'CanYield' in (x.get('tags') or [])),('s',str(x.get('security') if not isinstance(x.get('security'),dict) else max(x['security'].values(),key=lambda v:v!='None')) not in('None','')),('n','NotScriptable' in (x.get('tags') or []))) if ok)
def params(x): return ', '.join(f"{p['name']}: {p.get('type') or 'any'}"+('?' if p.get('default') not in (None,'') else '') for p in x.get('parameters') or [])
def rets(x): r=', '.join(str(p.get('type') or '') for p in x.get('returns') or []); return '' if r in('()','') else r
def thing(d,isclass):
    o={}
    if d.get('inherits'): o['up']=d['inherits'][0]
    o['s']=words(d.get('summary'),200); tags=d.get('tags') or []
    if (d.get('deprecation_message') or '').strip() or 'Deprecated' in tags: o['d']=words(d.get('deprecation_message')) or 'Deprecated.'
    if 'Service' in tags: o['service']=1
    if 'NotCreatable' in tags or 'Service' in tags: o['nonew']=1
    m={}
    for kind,key in(('p','properties'),('m','methods'),('m','functions'),('e','events'),('c','callbacks'),('k','constants'),('n','constructors'),('o','math_operations')):
        for x in d.get(key) or []:
            if kind=='o': continue
            n=short(x['name']); f=flag(x); sig=(str(x.get('type') or '') if kind in'pk' else '('+params(x)+')'+(': '+rets(x) if rets(x) else ''))
            row=[kind,f,sig,words(x.get('summary'),110)]
            if 'd' in f and (x.get('deprecation_message') or '').strip(): row.append(words(x['deprecation_message'],140))
            m[n]=row
    o['m']=m; return o
api={'classes':{},'types':{},'enums':{},'libraries':{},'globals':{}}
for folder,key in(('classes','classes'),('datatypes','types'),('libraries','libraries'),('globals','globals')):
    for f in sorted(os.listdir(f'{base}/{folder}')):
        if f.endswith('.yaml'): d=load(f'{base}/{folder}/{f}'); api[key][d['name']]=thing(d,folder=='classes')
for f in sorted(os.listdir(f'{base}/enums')):
    if f.endswith('.yaml'): d=load(f'{base}/enums/{f}'); api['enums'][d['name']]=[i['name']+('!' if (i.get('deprecation_message') or '').strip() else '') for i in d.get('items') or []]
c=subprocess.run(['git','-C',root,'log','-1','--format=%H %cs'],capture_output=True,text=True).stdout.split()
api['about']={'source':'https://github.com/Roblox/creator-docs','license':'CC BY 4.0, © Roblox Corporation. Shortened by Roshift.','commit':c[0],'updated':c[1],'studio':open(base+'/STUDIO_VERSION').read().split()[0]}
if types:
    text=re.sub(r'^declare extern type .* with end\n','',open(types,encoding='utf8').read(),flags=re.M); also={'classes':[],'members':{}}
    def has(c,n):
        while c in api['classes']:
            if n in api['classes'][c]['m']: return True
            c=api['classes'][c].get('up')
        return False
    for name,body in re.findall(r'^declare extern type (\w+)[^\n]*\n(.*?)^end',text,re.M|re.S):
        e=re.match(r'Enum(\w+)_INTERNAL$',name)
        if e:
            have=api['enums'].setdefault(e[1],[]); have+=[i for i in re.findall(r'^\s*(\w+): Enum',body,re.M) if i not in have and i+'!' not in have]
        elif name in api['classes']:
            m=sorted({x for x in re.findall(r'^\s*(?:function )?(\w+)\s*[:(]',body,re.M) if not has(name,x)})
            if m: also['members'][name]=m
        elif name not in api['types'] and not name.startswith('Enum'): also['classes'].append(name)
    api['also']=also; api['about']['also']='Names the docs leave out: https://github.com/JohnnyMorganz/luau-lsp (MIT)'
json.dump(api,open(out,'w'),ensure_ascii=False,separators=(',',':'))
print({k:len(v) for k,v in api.items()}, os.path.getsize(out)//1024,'KB')
