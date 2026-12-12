// Run: node security-audit/security-tests.mjs. Uses installed server dependencies only.
import { createRequire } from 'node:module'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
const root=resolve(import.meta.dirname,'..'), req=createRequire(join(root,'server/package.json'))
const dir=mkdtempSync(join(tmpdir(),'aw-security-'))
for (const k of Object.keys(process.env)) if (/TOCHKA|CDEK|SMTP|TELEGRAM|EMAIL_RELAY|YANDEX|DATABASE_URL|JWT_SECRET/.test(k)) delete process.env[k]
process.env.DATABASE_URL=`file:${dir}/audit.db`
process.env.JWT_SECRET='synthetic-audit-secret-never-used-outside-tests'
process.env.NODE_ENV='test';process.env.UPLOAD_DIR=join(dir,'uploads')
// Enforce fail-closed outbound guard before importing project modules.
const allowed=h=>['127.0.0.1','localhost','::1'].includes(String(h).replace(/^\[|\]$/g,''))
for(const mod of [http,https]) for(const key of ['request','get']){
 const orig=mod[key];mod[key]=function(arg,...args){const host=typeof arg==='string'||arg instanceof URL?new URL(arg).hostname:(arg.hostname||arg.host||'localhost');if(!allowed(host))throw Error('AUDIT_BLOCKED_EXTERNAL');return orig.call(this,arg,...args)}
}
const connect=net.Socket.prototype.connect
net.Socket.prototype.connect=function(...args){let opts=Array.isArray(args[0])?args[0][0]:args[0];if(typeof opts==='object'&&opts&&!opts.path&&!allowed(opts.host||'localhost'))throw Error('AUDIT_BLOCKED_EXTERNAL');return connect.apply(this,args)}
const realFetch=globalThis.fetch
globalThis.fetch=(url,...args)=>{if(!allowed(new URL(url).hostname))throw Error('AUDIT_BLOCKED_EXTERNAL');return realFetch(url,...args)}
const express=req('express'),jwt=req('jsonwebtoken'),bcrypt=req('bcryptjs'),{PrismaClient}=req('@prisma/client')
const sql=execFileSync(process.execPath,[join(root,'server/node_modules/prisma/build/index.js'),'migrate','diff','--from-empty','--to-schema-datamodel',join(root,'server/prisma/schema.prisma'),'--script'],{env:process.env,encoding:'utf8'})
const made=spawnSync('sqlite3',[join(dir,'audit.db')],{input:sql,encoding:'utf8'});assert.equal(made.status,0,made.stderr)
const load=path=>import(new URL('../server/src/'+path,import.meta.url))
const db=new PrismaClient()
const {default:bank}=await load('services/tochka.js');let bankCalls=0
bank.getPaymentStatus=async()=>{bankCalls++;return {success:true,status:'PAID',amount:0.01,paymentType:'card'}}
bank.createPayment=async()=>{bankCalls++;return {success:true,paymentUrl:'https://bank.invalid/payment',paymentId:'synthetic-payment'}}
const {default:mail,hashEmailCode}=await load('services/email.js');let mails=0
for(const k of Object.getOwnPropertyNames(Object.getPrototypeOf(mail)))if(k.startsWith('send'))mail[k]=async()=>{mails++;return {success:true}}
const app=express();app.use(express.json({limit:'10mb'}))
for(const [prefix,file] of [['orders','orders'],['payment','payment'],['auth','auth'],['admin','admin'],['admin/partners','partner'],['partner','partnerCabinet'],['blog','blog'],['products','products']])app.use('/api/'+prefix,(await load('routes/'+file+'.js')).default)
const {uploadDir,upload}=await load('utils/fileUpload.js')
const {authenticate,requireAdmin}=await load('middleware/auth.js')
app.post('/audit/upload',authenticate,requireAdmin,upload.single('image'),(q,s)=>s.json({file:q.file.filename}))
app.use((e,q,s,n)=>{if(!s.headersSent)s.status(e.status||500).json({error:e.message})})
const server=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s))});const base=`http://127.0.0.1:${server.address().port}`
const token=(u,extra={})=>jwt.sign({userId:u.id,purpose:'session',...extra},process.env.JWT_SECRET,{expiresIn:'30d'})
const send=async(path,u,body,method=body?'POST':'GET',headers={})=>{const s=await fetch(base+path,{method,headers:{...(u?{Authorization:'Bearer '+(typeof u==='string'?u:token(u))}:{}),...(body?{'Content-Type':'application/json'}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})});return {status:s.status,body:await s.json().catch(()=>null)}}
const results=[]
async function check(id,description,fn){try{const evidence=await fn();results.push({id,description,result:'OBSERVED',...evidence})}catch(e){results.push({id,description,result:'ERROR',error:e.message})}}
const user=(name,role='USER')=>db.user.create({data:{email:name+'@audit.invalid',password:'unused',name,role}})
const a=await user('a'),b=await user('b'),admin=await user('admin','ADMIN'),observer=await user('observer','OBSERVER'),copy=await user('copy','COPYWRITER')
await db.adminRole.create({data:{code:'COPYWRITER',name:'Copy',permissions:'["BLOG"]'}})
const p=await db.product.create({data:{title:'Synthetic',slug:'synthetic',description:'',price:1000,stock:100}})
const order=(uid,more={})=>db.order.create({data:{userId:uid,total:1000,customerName:'Synthetic',customerEmail:'order@audit.invalid',customerPhone:'+79990000000',items:{create:{productId:p.id,quantity:1,price:1000,stockDeductedQuantity:0}},...more}})
const owned=await order(a.id),guest=await order(null)
await check('T01','Anonymous and customer cannot read admin users',async()=>{assert.equal((await send('/api/admin/users')).status,401);assert.equal((await send('/api/admin/users',a)).status,403);return {security:'PASS'}})
await check('T02','Customer B cannot read customer A order',async()=>{assert.equal((await send('/api/orders/'+owned.id,b)).status,403);return {security:'PASS'}})
await check('T03','Unowned order confidentiality',async()=>{const r=await send('/api/orders/'+guest.id,b);assert.equal(r.status,200);assert.equal(r.body.order.customerEmail,'order@audit.invalid');return {security:'FAIL',finding:'AW-SEC-002',actual:'Customer B reads null-userId order contacts'}})
await check('T04','Unowned order payment synchronization isolation',async()=>{const r=await send('/api/payment/sync-order/'+guest.id,b,{});assert.equal(r.status,200);return {security:'FAIL',finding:'AW-SEC-002'}})
await check('T05','Unsigned webhook can mark unpaid order paid without bank',async()=>{bankCalls=0;const r=await fetch(base+'/api/payment/webhook',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({paymentLinkId:'order-'+owned.id,status:'PAID',paymentType:'card'})});assert.equal(r.status,200);for(let n=0;n<40;n++){if((await db.order.findUnique({where:{id:owned.id}})).paymentStatus==='PAID')break;await new Promise(r=>setTimeout(r,25))}assert.equal((await db.order.findUnique({where:{id:owned.id}})).paymentStatus,'PAID');assert.equal(bankCalls,0);return {security:'FAIL',finding:'AW-SEC-001',actual:'Unsigned request -> PAID; zero bank calls'}})
await check('T06','Duplicate paid events do not deduct stock twice',async()=>{await new Promise(r=>setTimeout(r,100));const before=(await db.product.findUnique({where:{id:p.id}})).stock;for(let i=0;i<2;i++){await fetch(base+'/api/payment/webhook',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({paymentLinkId:'order-'+owned.id,status:'PAID',paymentType:'card'})});await new Promise(r=>setTimeout(r,100))}assert.equal((await db.product.findUnique({where:{id:p.id}})).stock,before);return {security:'PASS'}})
await check('T07','Wrong bank amount is accepted as PAID on sync',async()=>{const o=await order(a.id,{paymentId:'synthetic-wrong-amount',paymentAmount:1000});const r=await send('/api/payment/sync-order/'+o.id,a,{});assert.equal(r.status,200);assert.equal(r.body.paymentStatus,'PAID');return {security:'FAIL',finding:'AW-SEC-003',actual:'Stub bank amount 0.01, order amount 1000 -> PAID'}})
await check('T08','Frontend-supplied payment amount cannot lower bill',async()=>{const o=await order(a.id);const r=await send('/api/payment/create',a,{orderId:o.id,amount:1});assert.notEqual(r.status,200);return {security:'PASS'}})
const checkout={items:[{productId:p.id,quantity:1,price:1}],customerName:'Synthetic',customerEmail:'buyer@audit.invalid',customerPhone:'+79990000000',delivery:{type:'pickup',price:0}}
await check('T09','Checkout price is loaded from DB',async()=>{const r=await send('/api/orders',a,checkout);assert.equal(r.status,201);assert.equal(r.body.order.total,1000);return {security:'PASS'}})
await check('T10','Inactive product cannot be ordered',async()=>{await db.product.update({where:{id:p.id},data:{active:false}});const r=await send('/api/orders',a,checkout);await db.product.update({where:{id:p.id},data:{active:true}});assert.equal(r.status,201);return {security:'FAIL',finding:'AW-SEC-006',actual:'active=false -> order accepted'}})
await check('T11','Invalid quantities are rejected',async()=>{for(const quantity of [-1,0,0.5,'1',2147483648]){const r=await send('/api/orders',a,{...checkout,items:[{productId:p.id,quantity}]});assert.ok(r.status>=400)}return {security:'PASS'}})
await check('T12','Duplicate item lines bypass aggregate availability',async()=>{const r=await send('/api/orders',a,{...checkout,items:[{productId:p.id,quantity:60},{productId:p.id,quantity:60}]});assert.equal(r.status,201);return {security:'FAIL',finding:'AW-SEC-006',actual:'Two lines of 60 accepted against stock below 100'}})
await check('T13','Password change revokes old JWT',async()=>{const old=token(admin,{adminPanel:true});await db.user.update({where:{id:admin.id},data:{password:await bcrypt.hash('synthetic-new-password',10)}});assert.equal((await send('/api/admin/users',old)).status,200);return {security:'FAIL',finding:'AW-SEC-004'}})
await check('T14','Role demotion takes effect on existing token',async()=>{const old=token(copy,{adminPanel:true});await db.user.update({where:{id:copy.id},data:{role:'USER'}});assert.equal((await send('/api/blog/admin/posts',old)).status,403);return {security:'PASS'}})
await check('T15','Observer cannot change state',async()=>{const r=await send('/api/admin/users/'+a.id,token(observer,{adminPanel:true}),{role:'ADMIN'},'PUT');assert.equal(r.status,403);return {security:'PASS'}})
await check('T16','Header and extension spoofing upload',async()=>{const data=new FormData();data.append('image',new Blob(['<html>not an image</html>'],{type:'image/png'}),'spoof.png');const r=await fetch(base+'/audit/upload',{method:'POST',headers:{Authorization:'Bearer '+token(admin,{adminPanel:true})},body:data});assert.equal(r.status,200);return {security:'FAIL',finding:'AW-SEC-012',actual:'Non-image bytes accepted as PNG; harness uses exact project multer'}})
await check('T17','HTML upload extension is blocked',async()=>{const data=new FormData();data.append('image',new Blob(['x'],{type:'image/png'}),'spoof.html');const r=await fetch(base+'/audit/upload',{method:'POST',headers:{Authorization:'Bearer '+token(admin,{adminPanel:true})},body:data});assert.notEqual(r.status,200);return {security:'PASS'}})
await check('T18','Telegram HMAC, duplicate fields and expiry',async()=>{const {verifyTelegramInitData}=await load('routes/auth.js');const bot='synthetic-bot-token';const params=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id:12345,first_name:'Synthetic'})});const sign=ps=>{const str=[...ps.entries()].sort(([a],[b])=>a<b?-1:1).map(([k,v])=>k+'='+v).join('\n');const secret=crypto.createHmac('sha256','WebAppData').update(bot).digest();ps.set('hash',crypto.createHmac('sha256',secret).update(str).digest('hex'));return ps.toString()};const valid=sign(params);assert.ok(verifyTelegramInitData(valid,bot));assert.equal(verifyTelegramInitData(valid+'x',bot),null);assert.equal(verifyTelegramInitData(valid+'&user={}',bot),null);assert.equal(verifyTelegramInitData(valid,bot,Date.now()+86401000),null);return {security:'PASS'}})
await check('T19','Ledger permits negative payout creation by PAYOUTS staff',async()=>{const role='STAFF_'+'A'.repeat(32);await db.adminRole.create({data:{code:role,name:'Payouts',permissions:'["PAYOUTS"]'}});const staff=await user('payoutstaff',role);const partnerUser=await user('partner','PARTNER');const partner=await db.partner.create({data:{userId:partnerUser.id,referralCode:'AUDIT'}});const r=await send('/api/admin/partners/payments',token(staff,{adminPanel:true}),{partnerId:partner.id,amount:-1000,type:'PAYOUT',status:'PAID'});assert.equal(r.status,201);const {calculatePartnerBalance}=await load('utils/partnerBalance.js');assert.equal((await calculatePartnerBalance(db,partner.id)).availableBalance,1000);return {security:'FAIL',finding:'AW-SEC-007',actual:'Negative PAID payout generates positive available balance'}})
await check('T20','Concurrent payout requests reserve balance atomically',async()=>{const u=await user('racepartner','PARTNER');const partner=await db.partner.create({data:{userId:u.id,referralCode:'RACE'}});await db.partnerPayment.create({data:{partnerId:partner.id,amount:1000,type:'ADMIN_CREDIT',status:'PAID'}});const responses=await Promise.all(Array.from({length:8},()=>send('/api/partner/cabinet/payout-requests',u,{amount:1000,details:{recipientName:'Synthetic',cardNumber:'0000000000000000'}})));const accepted=responses.filter(r=>r.status===201).length;const sum=await db.partnerPayment.aggregate({where:{partnerId:partner.id,type:'PAYOUT'},_sum:{amount:true}});return {security:accepted>1?'FAIL':'INCONCLUSIVE',finding:'AW-SEC-005',actual:{accepted,reserved:sum._sum.amount,earned:1000}}})
await check('T21','Public status route has no auth and invokes bank',async()=>{bankCalls=0;assert.equal((await send('/api/payment/status/nonexistent-synthetic')).status,200);assert.equal(bankCalls,1);return {security:'FAIL',finding:'AW-SEC-008'}})
await check('T22','Logout/revoke route exists',async()=>{assert.equal((await send('/api/auth/logout',a,{})).status,404);return {security:'FAIL',finding:'AW-SEC-004'}})
await check('T23','Staff with BLOG cannot view admin users',async()=>{await db.user.update({where:{id:copy.id},data:{role:'COPYWRITER'}});const t=token(copy,{adminPanel:true});assert.equal((await send('/api/admin/users',t)).status,403);assert.equal((await send('/api/blog/admin/posts',t)).status,200);return {security:'PASS'}})
await check('T24','Delivery fee submitted by client changes site-paid total',async()=>{const r=await send('/api/orders',a,{...checkout,delivery:{type:'pickup',price:1}});assert.equal(r.status,201);assert.equal(r.body.order.total,1001);return {security:'FAIL',finding:'AW-SEC-009',actual:'Arbitrary delivery price 1 accepted into site-paid total'}})
await check('T25','Refund bank event removes PAID state',async()=>{const r=await fetch(base+'/api/payment/webhook',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({paymentLinkId:'order-'+owned.id,status:'REFUNDED',paymentType:'card'})});assert.equal(r.status,200);await new Promise(r=>setTimeout(r,150));assert.equal((await db.order.findUnique({where:{id:owned.id}})).paymentStatus,'PAID');return {security:'FAIL',finding:'AW-SEC-010',actual:'REFUNDED event leaves PAID'}})
await check('T26','APPLICATIONS staff cannot demote ADMIN through approval',async()=>{const role='STAFF_'+'B'.repeat(32);await db.adminRole.create({data:{code:role,name:'Applications',permissions:'["APPLICATIONS"]'}});const staff=await user('applicationstaff',role);const victim=await user('victimadmin','ADMIN');const application=await db.partnerApplication.create({data:{email:victim.email,name:'Synthetic',phone:'+79990000000'}});const r=await send('/api/admin/partner-applications/'+application.id+'/approve',token(staff,{adminPanel:true}),{});assert.equal(r.status,200);assert.equal((await db.user.findUnique({where:{id:victim.id}})).role,'PARTNER');assert.equal(r.body.user.password,'unused');return {security:'FAIL',finding:'AW-SEC-011',actual:'APPLICATIONS-only staff demotes ADMIN; response includes user.password'}})
await check('T27','Token purpose prevents challenge token API access',async()=>{assert.equal((await send('/api/orders/'+owned.id,token(a,{purpose:'login_verification'}))).status,401);return {security:'PASS'}})
await check('T28','Deleted account loses existing JWT access',async()=>{const u=await user('deleted');const t=token(u);await db.user.update({where:{id:u.id},data:{role:'DELETED'}});assert.equal((await send('/api/auth/me',t)).status,401);return {security:'PASS'}})
await db.$disconnect();server.closeAllConnections();await new Promise(r=>server.close(r))
writeFileSync(join(root,'security-audit/test-results.json'),JSON.stringify({database:'ephemeral synthetic SQLite; real database never opened',external_calls:'blocked; bank/email replaced with stubs',results},null,2))
console.log(JSON.stringify(results,null,2));process.exit(results.some(r=>r.result==='ERROR')?1:0)
