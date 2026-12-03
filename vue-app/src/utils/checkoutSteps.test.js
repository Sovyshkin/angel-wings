import test from 'node:test'
import assert from 'node:assert/strict'
import {checkoutReadiness,canOpenCheckoutStep} from './checkoutSteps.js'

test('filled contacts and accepted terms cannot bypass missing delivery',()=>{
 const result=checkoutReadiness([true,false,true,true])
 assert.equal(result.progress,25)
 assert.equal(result.firstInvalid,2)
 assert.equal(canOpenCheckoutStep(4,4,result.completed),false)
 assert.equal(canOpenCheckoutStep(2,4,result.completed),true)
})
test('unconfirmed terms never report full readiness',()=>{
 assert.equal(checkoutReadiness([true,true,true,false]).progress,75)
 assert.equal(checkoutReadiness([true,true,true,true]).progress,100)
})
test('invalidating an earlier completed step revokes later navigation',()=>{
 const result=checkoutReadiness([false,true,true,true])
 assert.equal(result.progress,0)
 assert.equal(canOpenCheckoutStep(3,4,result.completed),false)
 assert.equal(canOpenCheckoutStep(1,4,result.completed),true)
})
test('valid future fields do not unlock an unvisited screen',()=>{
 assert.equal(canOpenCheckoutStep(4,2,[true,true,true,true]),false)
 assert.equal(canOpenCheckoutStep(2,2,[true,true,false,false]),true)
})
test('URL values cannot address nonexistent or fractional steps',()=>{
 for(const step of [0,-1,5,NaN,2.5])assert.equal(canOpenCheckoutStep(step,4,[true,true,true,true]),false)
})

test('late profile responses preserve edited fields, intentional blanks and comments',async()=>{
 const {prefillCheckoutContacts}=await import('./checkoutSteps.js')
 const result=prefillCheckoutContacts(
  {name:'Changed name',phone:'',email:'',comment:'Keep this comment'},
  {name:'Profile name',phone:'+79990000000',email:'profile@example.com'},
  new Set(['name','phone'])
 )
 assert.deepEqual(result,{name:'Changed name',phone:'',email:'profile@example.com',comment:'Keep this comment'})
})
