import {Builder,LocalSigner,Reader} from '@contentauth/c2pa-node'
import {execFileSync} from 'node:child_process'
import {writeFileSync,mkdirSync} from 'node:fs'
import sharp from 'sharp'
const ssl=(args,input)=>execFileSync('C:/Program Files/Git/usr/bin/openssl.exe',args,{input})

const pem=ssl(['req','-new','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:P-256','-nodes','-keyout','-','-days','3650','-subj','/CN=Hushfile Test/O=Fixture','-addext','basicConstraints=critical,CA:FALSE','-addext','keyUsage=critical,digitalSignature','-addext','extendedKeyUsage=emailProtection']).toString(); const key=Buffer.from(pem.slice(0,pem.indexOf('-----BEGIN CERTIFICATE'))),cert=Buffer.from(pem.slice(pem.indexOf('-----BEGIN CERTIFICATE')))
const signer=LocalSigner.newSigner(cert,key,'es256')
mkdirSync('fixtures',{recursive:true})
import {PDFDocument} from 'pdf-lib'
import {Document,Packer,Paragraph} from 'docx'
const d=await PDFDocument.create()
d.addPage().drawText("Visible Hushfile test")
d.setAuthor("PrivateWriter")
for(const [format,mimeType,buffer] of [
['docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document',await Packer.toBuffer(new Document({creator:"PrivateWriter",sections:[{children:[new Paragraph('Visible Hushfile test')]}]}))],
['pdf','application/pdf',Buffer.from(await d.save({useObjectStreams:false}))]]){
try{
const b=await Builder.newAsync()
b.addAction(JSON.stringify({action:'c2pa.created',digitalSourceType:'http://cv.iptc.org/newscodes/digitalsourcetype/digitalCreation'}))
const dest={buffer:null}
b.sign(signer,{buffer,mimeType},dest)
writeFileSync('fixtures/signed.'+format,dest.buffer)
const reader=await Reader.fromAsset({buffer:dest.buffer,mimeType})
console.log(format,dest.buffer.length,reader?.json()?.validation_status)
}catch(e){console.log(format,e.message)}}
