"""Local-only inventory. Never writes secret values or contacts."""
import re, json, subprocess, pathlib, os, stat
R=pathlib.Path(__file__).resolve().parents[1]; O=R/'security-audit'
def git(*a): return subprocess.check_output(['git',*a],cwd=R,text=True)
tracked=git('ls-files').splitlines()
sources=[p for p in tracked if not any(x in p.split('/') for x in ['node_modules','dist','.git']) and pathlib.Path(p).suffix in ['.js','.mjs','.cjs','.vue','.prisma','.sql','.json','.html']]
mounts={}
index=(R/'server/src/index.js').read_text()
imports=dict(re.findall(r"import (\w+) from './routes/([^']+)'",index))
imports.update(recoveryRouter='recovery.js',adminRecoveryRouter='recovery.js')
for prefix,name in re.findall(r"app.use\('([^']+)', (\w+)\)",index):
    if name in imports: mounts.setdefault(imports[name],[]).append((prefix,name if name in ['recoveryRouter','adminRecoveryRouter'] else 'router'))
routes=[]
for filename,prefixes in mounts.items():
    text=(R/'server/src/routes'/filename).read_text()
    matches=list(re.finditer(r"\b(router|recoveryRouter|adminRecoveryRouter)\.(get|post|put|patch|delete|head|options)\(\s*('([^']*)'|\[[^\]]+\])",text))
    for i,m in enumerate(matches):
        end=matches[i+1].start() if i+1<len(matches) else len(text)
        body=text[m.end():end]; signature=body.split('=>')[0]
        # Blog has a scoped middleware mount; annotate this explicitly.
        paths=[m.group(4)] if m.group(4) is not None else re.findall(r"'([^']+)'",m.group(3))
        for prefix,variable in prefixes:
            if variable!=m.group(1): continue
            for path in paths:
                full=prefix+('' if path=='/' else path)
                auth='authenticate' in signature or (filename=='blog.js' and path.startswith('/admin'))
                gate=next((x for x in ['requireSuperAdmin','requireBlogEditor','requireAdmin','requirePartner'] if x in signature),'')
                if filename=='blog.js' and path.startswith('/admin'): gate='requireBlogEditor'
                routes.append(dict(method=m.group(2).upper(),url=full,file='server/src/routes/'+filename,line=text.count('\n',0,m.start())+1,auth=auth,gate=gate,ownership_candidates=bool(re.search(r'req.user.id|req.user\?\.id',body)),validation_candidates=bool(re.search(r'res.status\(400\)|Number.is|\.test\(',body)),rate_limit_candidates=bool(re.search(r'429|recentCode|recent|cooldown',body)),sensitive_candidates=bool(re.search(r'customer|phone|email|address|details|password',body,re.I)),mutation=m.group(2) not in ['get','head','options']))
relay=(R/'telegram-relay/src/index.js').read_text()
for m in re.finditer(r"app\.(get|post)\('([^']+)'([^\n]*)",relay):
    routes.append(dict(method=m.group(1).upper(),url='relay:'+m.group(2),file='telegram-relay/src/index.js',line=relay.count('\n',0,m.start())+1,auth='requireRelayAuth' in m.group(3),gate='HMAC' if 'requireRelayAuth' in m.group(3) else '',mutation=m.group(1)=='post'))
(O/'api-inventory.json').write_text(json.dumps(routes,ensure_ascii=False,indent=2))
# Only names/locations/metadata; no .env content escapes this process.
envs=[]
for p in R.rglob('.env*'):
    if any(x in p.parts for x in ['node_modules','.git','security-audit']):continue
    keys=[]
    for i,line in enumerate(p.read_text(errors='replace').splitlines(),1):
        m=re.match(r'(?:export\s+)?([A-Za-z_][\w]*)\s*=\s*(.*)',line)
        if m: keys.append(dict(key=m[1],line=i,nonempty=bool(m[2].strip().strip('"\''))))
    envs.append(dict(file=str(p.relative_to(R)),tracked=str(p.relative_to(R)) in tracked,mode=oct(stat.S_IMODE(p.stat().st_mode)),keys=keys))
locks=[]
for app in ['server','vue-app','admin','forum-app','telegram-mini-app','telegram-relay']:
    p=R/app/'package-lock.json'; pkg=json.loads((R/app/'package.json').read_text())
    packages=json.loads(p.read_text()).get('packages',{}) if p.exists() else {}
    locks.append(dict(app=app,lock=p.exists(),dependencies=pkg.get('dependencies',{}),versions={k.removeprefix('node_modules/'):v.get('version') for k,v in packages.items() if k},install_scripts=[k for k,v in packages.items() if v.get('hasInstallScript')],non_registry=[k for k,v in packages.items() if v.get('resolved') and not v['resolved'].startswith('https://registry.npmjs.org/')]))
history_env=git('log','--all','--format=%h','--','server/.env','telegram-relay/.env','.env').splitlines()
secret_patterns={'private_key':r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----','telegram_token':r'\b\d{7,12}:[A-Za-z0-9_-]{30,}\b','jwt_literal':r'\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+'}
secret_hits=[]
for file in sources:
    p=R/file
    if p.stat().st_size>3_000_000: continue
    for n,line in enumerate(p.read_text(errors='replace').splitlines(),1):
        for kind,pattern in secret_patterns.items():
            if re.search(pattern,line):secret_hits.append(dict(file=file,line=n,type=kind,test='test' in file))
summary=dict(commit=git('rev-parse','HEAD').strip(),source_files=sources,tracked_files=len(tracked),tracked_node_modules=sum('/node_modules/' in p for p in tracked),routes=len(routes),env_files=envs,history_env_commits=history_env,secrets=secret_hits,dependencies=locks,node=subprocess.check_output(['node','--version'],text=True).strip())
(O/'inventory.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
print(json.dumps({k:summary[k] for k in ['commit','tracked_files','tracked_node_modules','routes','node']},ensure_ascii=False))
print('sources',len(sources),'secret-shaped hits',len(secret_hits),'env-history commits',len(history_env))
