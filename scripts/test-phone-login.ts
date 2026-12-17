// Local integration test. Only the OAuth provider is stubbed. Use a disposable
// PostgreSQL edity_qa_p2_<digits> DB with the Edity schema on 127.0.0.1:54330.
// Set BETTER_AUTH_URL=http://localhost:3000, a local BETTER_AUTH_SECRET,
// GOOGLE_CLIENT_ID=test-client.apps.googleusercontent.com and a dummy GOOGLE_CLIENT_SECRET.
// Run with tsx scripts/test-phone-login.ts. Does not contact a real identity provider.
import {randomBytes, createHash} from "node:crypto";
import assert from "node:assert/strict";
import {getAuth} from "../src/lib/auth";
import {phoneLogin,phoneCallback} from "../src/lib/phone-login";
async function test(){
 const u=new URL(process.env.DATABASE_URL!);
 assert(u.hostname==="127.0.0.1" && u.port==="54330" && /^\/edity_qa_p2_\d+$/.test(u.pathname));
 assert.equal(process.env.GOOGLE_CLIENT_ID,"test-client.apps.googleusercontent.com");
 assert.equal(process.env.BETTER_AUTH_URL,"http://localhost:3000");
 const auth=getAuth(), ctx = await auth.$context
 const provider=ctx.socialProviders.find(x=>x.id==='google')!
 const random=()=>randomBytes(32).toString("base64url")
 const email="mobile"+random().slice(0,12).toLowerCase()+"@edity.test"
 const id=random()
 Object.assign(provider,{
    validateAuthorizationCode: async()=>({accessToken:random(),refreshToken:random(),scopes:['openid','email']}),
    getUserInfo: async()=>({user:{id,name:'QA Local',email,emailVerified:true},data:{sub:id,email,email_verified:true}})
 })
 const origin=new URL(ctx.baseURL).origin
 async function go(cancel=false) {
   const state=random(), verifier=random(), challenge=createHash("sha256").update(verifier).digest("base64url")
   const init=await phoneLogin(new Request(origin+"/api/auth/phone/google?state="+state+"&challenge="+challenge))
   assert.equal(init?.status,302)
   const to=new URL(init!.headers.get("location")!)
   const oauth=to.searchParams.get('state')!
   const cookie=init!.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')
   const req=new Request(origin+"/api/auth/callback/google?state="+encodeURIComponent(oauth)+(cancel?"&error=access_denied":"&code=qa-local"),{headers:{cookie}})
   const result=await auth.handler(req)
   const back=await phoneCallback(req,result)
   const link=new URL(back.headers.get("location")!,'https://local.invalid')
   console.log("callback",result.status,link.protocol,link.hostname,link.pathname.split('/').slice(0,2).join('/'),!!link.searchParams.get('code'),!!link.searchParams.get('cancel'))
   assert(link.protocol==='edity:' && link.searchParams.get("state")===state)
   if(cancel) {assert.equal(link.searchParams.get("cancel"),'1');return}
   const take=()=>phoneLogin(new Request(origin+"/api/auth/phone/exchange",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({verifier,code:link.searchParams.get('code')})}))
   const wrong = await phoneLogin(new Request(origin+"/api/auth/phone/exchange",{method:"POST",
     headers:{"content-type":"application/json"},body:JSON.stringify({verifier:random(),code:link.searchParams.get('code')})}))
   assert.equal(wrong?.status,401)
   const responses=await Promise.all([take(),take()])
   assert.deepEqual(responses.map(r=>r?.status).sort(),[200,401])
   const res=responses.find(r=>r?.status===200)
   const headers=new Headers({authorization:"Bearer "+res!.headers.get("set-auth-token")})
   const account=await auth.api.getSession({headers})
   assert(account?.user.email===email)
   assert.equal((await take())?.status,401)
   await auth.api.signOut({headers})
   return account.user.id
 }
 await go(true)
 const a=await go(), b=await go()
 assert.ok(a && a===b)
 console.log("PASS local Better Auth full Google callback with fake provider, cancellation, two sign-ins same identity, exchange single use, revocation")
}
test().then(()=>process.exit(0)).catch(e=>{console.error("Local OAuth integration check failed", e.name, e.code);process.exit(1)})
