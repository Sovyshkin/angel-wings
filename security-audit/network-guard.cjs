// Child-process preload for existing tests: strip ambient credentials; block network.
for (const k of Object.keys(process.env)) if (/TOCHKA|CDEK|SMTP|TELEGRAM|EMAIL_RELAY|YANDEX|DATABASE_URL|JWT_SECRET/.test(k)) delete process.env[k]
process.env.DATABASE_URL='file:/nonexistent/aw-audit-never-production.db'
const allowed=h=>['127.0.0.1','localhost','::1'].includes(String(h).replace(/^\[|\]$/g,''))
for(const name of ['node:http','node:https']) {const m=require(name);for(const key of ['request','get']){const orig=m[key];m[key]=function(arg,...args){const host=typeof arg==='string'||arg instanceof URL?new URL(arg).hostname:(arg.hostname||arg.host||'localhost');if(!allowed(host))throw Error('AUDIT_BLOCKED_EXTERNAL');return orig.call(this,arg,...args)}}}
const fetch=globalThis.fetch;globalThis.fetch=(url,...args)=>{if(!allowed(new URL(url).hostname))throw Error('AUDIT_BLOCKED_EXTERNAL');return fetch(url,...args)}
const socket=require('node:net').Socket.prototype,connect=socket.connect
socket.connect=function(...args){const opts=Array.isArray(args[0])?args[0][0]:args[0];if(typeof opts==='object'&&opts&&!opts.path&&!allowed(opts.host||'localhost'))throw Error('AUDIT_BLOCKED_EXTERNAL');return connect.apply(this,args)}
const fs=require('node:fs'),read=fs.readFileSync
fs.readFileSync=function(file,...args){if(String(file).endsWith('/server/.env'))throw Error('AUDIT_BLOCKED_REAL_ENV');return read.call(this,file,...args)}
