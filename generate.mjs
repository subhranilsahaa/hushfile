import {Builder,LocalSigner,Reader} from '@contentauth/c2pa-node'
import {execFileSync} from 'node:child_process'
import {writeFileSync,mkdirSync} from 'node:fs'
import sharp from 'sharp'
const ssl=(args,input)=>execFileSync('C:/Program Files/Git/usr/bin/openssl.exe',args,{input})

const pem=ssl(['req','-new','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:P-256','-nodes','-keyout','-','-days','3650','-subj','/CN=Hushfile Test/O=Fixture','-addext','basicConstraints=critical,CA:FALSE','-addext','keyUsage=critical,digitalSignature','-addext','extendedKeyUsage=emailProtection']).toString(); const key=Buffer.from(pem.slice(0,pem.indexOf('-----BEGIN CERTIFICATE'))),cert=Buffer.from(pem.slice(pem.indexOf('-----BEGIN CERTIFICATE')))
const signer=LocalSigner.newSigner(cert,key,'es256')
mkdirSync('fixtures',{recursive:true})
for(const format of ['png','jpeg','webp']){
const buffer=await sharp({create:{width:60,height:40,channels:3,background:'#147659'}})[format]().toBuffer()
const mimeType='image/'+format
const b=await Builder.newAsync()
b.addAction(JSON.stringify({action:'c2pa.created',digitalSourceType:'http://cv.iptc.org/newscodes/digitalsourcetype/digitalCreation'}))
const dest={buffer:null}
b.sign(signer,{buffer,mimeType},dest)
writeFileSync('fixtures/signed.'+format,dest.buffer)
const reader=await Reader.fromAsset({buffer:dest.buffer,mimeType})
console.log(format,dest.buffer.length, dest.buffer.subarray(0,65).toString('hex'), reader?.json()?.validation_status)
}


