// node lire.mjs chat.glb sortie.json : géométrie au repos, peau et articulations, dans le repère du chat
import { createRequire } from 'node:module'; import fs from 'node:fs';
const rq=createRequire(`${process.env.GT}/x.js`);
const { NodeIO }=rq('@gltf-transform/core'); const { ALL_EXTENSIONS }=rq('@gltf-transform/extensions'); const { dequantize }=rq('@gltf-transform/functions');
const { MeshoptDecoder,MeshoptEncoder }=rq('meshoptimizer'); await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
const doc=await io.read(process.argv[2]); 
const mul=(a,b)=>{const o=Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;};
const ap=(m,p)=>[0,1,2].map(r=>m[r]*p[0]+m[4+r]*p[1]+m[8+r]*p[2]+m[12+r]);
const out={meshes:[]};
for(const node of doc.getRoot().listNodes()){const mesh=node.getMesh();if(!mesh)continue;const skin=node.getSkin();
 const J=skin.listJoints();const ib=skin.getInverseBindMatrices();const el=[];const Ms=J.map((j,i)=>mul(j.getWorldMatrix(),ib.getElement(i,el).slice()));
 for(const p of mesh.listPrimitives()){const P=p.getAttribute('POSITION'),U=p.getAttribute('TEXCOORD_0'),I=p.getAttribute('JOINTS_0'),W=p.getAttribute('WEIGHTS_0');const n=P.getCount();const o={node:node.getName(),mat:p.getMaterial()?.getName(),pos:[],uv:[],ji:[],jw:[],index:Array.from(p.getIndices().getArray())};const t=[];
  for(let i=0;i<n;i++){o.pos.push(...ap(Ms[0],P.getElement(i,t)));o.uv.push(...U.getElement(i,t).slice(0,2));o.ji.push(...I.getElement(i,t).slice(0,4));o.jw.push(...W.getElement(i,t).slice(0,4));}
  out.meshes.push(o);}
 out.joints=J.map((j)=>({name:j.getName(),head:j.getWorldTranslation(),rot:j.getWorldRotation()}));
}
fs.writeFileSync(process.argv[3],JSON.stringify(out));
