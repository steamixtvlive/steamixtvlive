const {test,after}=require('node:test')
const assert=require('node:assert/strict')
const http=require('node:http')
const {once}=require('node:events')
let order, verified=false
const shop=http.createServer((req,res)=>{
  verified=req.headers.authorization==='Bearer mock-test'
  res.setHeader('content-type','application/json')
  if(order===401){res.writeHead(401).end('{}');return}
  res.end(JSON.stringify(order))
})
let server, base
test('verification requests use a simulated Shopier API',async()=>{
  shop.listen(0,'127.0.0.1')
  await once(shop,'listening')
  process.env.SHOPIER_API_BASE='http://127.0.0.1:'+shop.address().port
  process.env.SHOPIER_API_TOKEN='mock-test'
  process.env.SHOPIER_PRODUCT_IDS='51676164'
  process.env.MAINTENANCE='false'
  process.env.LUMINA_LICENSE_CODES=''
  server=require('./server').server
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  base='http://127.0.0.1:'+server.address().port
})
const call=async(code='12345678')=>fetch(base+'/pat.php',{method:'POST',body:JSON.stringify({code,product:'lumina-pro'})})
const paid={id:12345678,paymentStatus:'paid',lineItems:[{productId:51676164}]}
test('paid matching order with a # prefix',async()=>{
  order=paid
  assert.equal((await (await call('#12345678')).json()).valid,true)
  assert.equal(verified,true)
})
for (let [name,data] of Object.entries({unpaid:{paymentStatus:'pending'},refunded:{refunds:[{}]},returned:{returns:[{}]},canceled:{status:'cancelled'},mismatch:{id:99887766},other:{lineItems:[{productId:'123',title:'LUMINA'}]}})){
  test('reject '+name,async()=>{
    order={...paid,...data}
    assert.equal((await (await call()).json()).ok,false)
  })
}
test('authentication errors are not accepted',async()=>{
  order=401
  assert.equal((await call()).status,502)
  assert.equal((await call('!')).status,400)
})
test('latest installer and site assets',async()=>{
  const response=await fetch(base+'/indir/windows',{redirect:'manual'})
  assert.equal(response.status,302)
  assert.equal(response.headers.get('location'),'https://github.com/steamixtvlive/LUMINA/releases/latest/download/luminasetup.exe')
  assert.equal((await fetch(base+'/')).status,200)
  const part=await fetch(base+'/assets/guide/lumina.mp4',{headers:{Range:'bytes=4096-8191'}})
  assert.equal(part.status,206)
  assert.equal((await part.arrayBuffer()).byteLength,4096)
  assert.equal(part.headers.get('content-type'),'video/mp4')
  assert.equal((await fetch(base+'/assets/img/app/09-giris.jpg')).status,404)
  assert.equal((await fetch(base+'/assets/img/logo.png',{headers:{Range:'bytes=1-8'}})).status,206)
})
after(()=>{server?.close();shop.close()})
