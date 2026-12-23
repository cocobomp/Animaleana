// node cartes.mjs entree.glb relief.f32 : cartes de normales (1024) et d'occlusion (512) de l'adulte, relief de la tête ajouté
import { createRequire } from 'node:module'; import fs from 'node:fs';
const rq=createRequire(`${process.env.GT}/x.js`);
const { NodeIO }=rq('@gltf-transform/core'); const { ALL_EXTENSIONS }=rq('@gltf-transform/extensions'); const { MeshoptDecoder }=rq('meshoptimizer'); const sharp=rq('sharp'); await MeshoptDecoder.ready;
const doc=await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder}).read(process.argv[2]);
const m=doc.getRoot().listMaterials().find(x=>x.getName()==='cat_coat'); const N=1024,SCALE=.8,RELIEF=+(process.env.RELIEF??.72),AO=.75;
const b=fs.readFileSync(process.argv[3]); const R=new Float32Array(b.buffer,b.byteOffset,N*N*4);
const raw=async(t,s)=>(await sharp(Buffer.from(t.getImage())).resize(s,s).removeAlpha().raw().toBuffer());
const nm=await raw(m.getNormalTexture(),N), ao=await raw(m.getOcclusionTexture(),512); const mask=new Uint8Array(N*N);
for(let i=0;i<N*N;i++){const k=R[i*4+2];if(!(k>0))continue;mask[i]=1;
 const old=[0,1].map(c=>nm[i*3+c]/127.5-1); const x=old[0]*(1-k)+R[i*4]*k*RELIEF/SCALE,y=old[1]*(1-k)+R[i*4+1]*k*RELIEF/SCALE,l=Math.hypot(x,y,1);
 nm[i*3]=Math.round((x/l+1)*127.5);nm[i*3+1]=Math.round((y/l+1)*127.5);nm[i*3+2]=Math.round((1/l+1)*127.5);}
for(let p=0;p<6;p++){const add=[];for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){const i=y*N+x;if(mask[i])continue;for(const j of [i-1,i+1,i-N,i+N])if(mask[j]){add.push([i,j]);break;}}for(const [i,j] of add){nm.copy(nm,i*3,j*3,j*3+3);mask[i]=1;}}
for(let y=0;y<512;y++)for(let x=0;x<512;x++){let s=0,c=0;for(const [a,d] of [[0,0],[1,0],[0,1],[1,1]]){const i=((y*2+d)*N+x*2+a)*4;if(R[i+2]>0){s+=1-(1-Math.min(1,R[i+3]))*AO*R[i+2];c++;}}if(c)for(let k=0;k<3;k++)ao[(y*512+x)*3+k]=Math.round(ao[(y*512+x)*3+k]*s/c);}
await sharp(nm,{raw:{width:N,height:N,channels:3}}).webp({quality:88,effort:6}).toFile('normales.webp'); await sharp(ao,{raw:{width:512,height:512,channels:3}}).webp({quality:86,effort:6}).toFile('occlusion.webp');
console.log(fs.statSync('normales.webp').size,fs.statSync('occlusion.webp').size);
