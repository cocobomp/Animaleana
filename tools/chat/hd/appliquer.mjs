// node appliquer.mjs entree.glb ajuste.json sortie.glb [normales.webp occlusion.webp]
import { createRequire } from 'node:module'; import fs from 'node:fs';
const rq=createRequire(`${process.env.GT}/x.js`);
const { NodeIO }=rq('@gltf-transform/core'); const { ALL_EXTENSIONS }=rq('@gltf-transform/extensions');
const { MeshoptDecoder,MeshoptEncoder }=rq('meshoptimizer'); await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
const [,,inp,fitF,out,nrmF,aoF]=process.argv; const doc=await io.read(inp); const fit=JSON.parse(fs.readFileSync(fitF));
const node=doc.getRoot().listNodes().find(n=>n.getMesh()&&n.getName()!=='cat_lod'); const skin=node.getSkin();
const J=skin.listJoints()[0],ib=skin.getInverseBindMatrices().getElement(0,[]),W=J.getWorldMatrix();
const M=Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)M[c*4+r]+=W[k*4+r]*ib[c*4+k];
const s=M[0],o=[M[12],M[13],M[14]]; if(Math.abs(M[1])+Math.abs(M[2])+Math.abs(M[4])>1e-6) throw new Error('repos tourné');
const write=(acc,src,shift)=>{let far=0;const n=acc.getCount();if(n*3!==src.length)throw new Error('sommets');for(let i=0;i<n;i++){const v=[0,1,2].map(k=>(src[i*3+k]-o[k])/s);far=Math.max(far,...v.map(Math.abs));acc.setElement(i,v.map(x=>Math.max(-1,Math.min(1,x))));}console.log('étendue',far.toFixed(4));if(far>1.0005)throw new Error('hors quantification');};
const P=node.getMesh().listPrimitives(); let e=0;
for(const p of P){ if(p.getMaterial().getName()==='cat_coat'){write(p.getAttribute('POSITION'),fit.pos);
  const N=p.getAttribute('NORMAL'),b=[];for(let i=0;i<N.getCount();i++){if(fit.free[i]<=0)continue;const n=fit.nor.slice(i*3,i*3+3);const l=Math.hypot(...n)||1;N.setElement(i,n.map(x=>x/l));}
  const m=p.getMaterial(); if(nrmF) m.getNormalTexture().setImage(new Uint8Array(fs.readFileSync(nrmF))).setMimeType('image/webp'); if(aoF) m.getOcclusionTexture().setImage(new Uint8Array(fs.readFileSync(aoF))).setMimeType('image/webp');
 } else write(p.getAttribute('POSITION'),fit.eyes[e++]); }
// articulations déplacées (oreilles, yeux) : position dans le parent et matrice de pose inverse
const names=skin.listJoints().map(j=>j.getName()),IB=skin.getInverseBindMatrices();
const qinv=(q)=>[-q[0],-q[1],-q[2],q[3]];const qrot=(q,v)=>{const [x,y,z,w]=q,t=[2*(y*v[2]-z*v[1]),2*(z*v[0]-x*v[2]),2*(x*v[1]-y*v[0])];return [v[0]+w*t[0]+y*t[2]-z*t[1],v[1]+w*t[1]+z*t[0]-x*t[2],v[2]+w*t[2]+x*t[1]-y*t[0]];};
for(const a of doc.getRoot().listAnimations())for(const c of a.listChannels())if(fit.bones[c.getTargetNode().getName()]&&c.getTargetPath()==='translation')throw new Error('translation animée '+c.getTargetNode().getName());
for(const [nm,to] of Object.entries(fit.bones).sort()){const i=names.indexOf(nm),j=skin.listJoints()[i],pa=j.getParentNode(),kids=j.listChildren().map(c=>[c,c.getWorldTranslation()]);
 const place=(n,w)=>{const P=n.getParentNode(),pt=P.getWorldTranslation(),ps=P.getWorldScale();if(Math.abs(ps[0]-1)>1e-3)throw new Error('échelle '+ps);n.setTranslation(qrot(qinv(P.getWorldRotation()),[0,1,2].map(k=>w[k]-pt[k])));};
 const old=j.getWorldTranslation();place(j,to);for(const [c,w] of kids)place(c,w);
 const m=IB.getElement(i,[]),d=[0,1,2].map(k=>old[k]-to[k]);const q=qrot(qinv(j.getWorldRotation()),d);for(let k=0;k<3;k++)m[12+k]+=q[k];IB.setElement(i,m);}
{const el=[];skin.listJoints().forEach((j,i)=>{const w=j.getWorldMatrix(),b=IB.getElement(i,el);for(let r=0;r<3;r++){let t=w[12+r]*b[15];for(let k=0;k<3;k++)t+=w[k*4+r]*b[12+k];if(Math.abs(t-o[r])>1e-4)throw new Error('pose '+names[i]+' '+t+' '+o[r]);}});}
await io.write(out,doc); console.log(fs.statSync(inp).size,'->',fs.statSync(out).size);
