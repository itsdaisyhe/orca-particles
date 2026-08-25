import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const canvas=document.querySelector('#orca');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.setClearColor(0xffffff,1);

const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(34,innerWidth/innerHeight,.1,100);
camera.position.set(0,1.2,8.5);
const controls=new OrbitControls(camera,canvas);
controls.enableDamping=true;controls.dampingFactor=.065;controls.enablePan=false;
controls.minDistance=4;controls.maxDistance=14;controls.target.set(0,0,0);

const whale=new THREE.Group();scene.add(whale);
let cloud=null,targets=null,current=null,assembled=0;

function materialColor(mesh,index){
  const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  const mat=materials[Math.min(index,materials.length-1)]||materials[0];
  if(mat?.color)return mat.color.clone();
  return new THREE.Color(0x050505);
}

function groupForTriangle(geometry,tri){
  const start=tri*3;
  for(const group of geometry.groups)if(start>=group.start&&start<group.start+group.count)return group.materialIndex||0;
  return 0;
}

function collectTriangles(root){
  const triangles=[];let totalArea=0;
  root.updateMatrixWorld(true);
  root.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.geometry?.attributes?.position)return;
    const g=mesh.geometry,pos=g.attributes.position,index=g.index;
    const count=index?index.count/3:pos.count/3;
    const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
    for(let t=0;t<count;t++){
      const ia=index?index.getX(t*3):t*3,ib=index?index.getX(t*3+1):t*3+1,ic=index?index.getX(t*3+2):t*3+2;
      a.fromBufferAttribute(pos,ia).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(pos,ib).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(pos,ic).applyMatrix4(mesh.matrixWorld);
      const area=new THREE.Triangle(a,b,c).getArea();if(area<1e-9)continue;
      totalArea+=area;triangles.push({a:a.clone(),b:b.clone(),c:c.clone(),area,totalArea,color:materialColor(mesh,groupForTriangle(g,t))});
    }
  });
  return{triangles,totalArea};
}

function pickTriangle(data,value){
  let lo=0,hi=data.triangles.length-1;
  while(lo<hi){const mid=(lo+hi)>>1;if(data.triangles[mid].totalArea<value)lo=mid+1;else hi=mid}
  return data.triangles[lo];
}

function buildParticles(model){
  const data=collectTriangles(model),count=innerWidth<700?18000:36000;
  if(!data.triangles.length)throw new Error('FBX 中没有可采样网格');
  targets=new Float32Array(count*3);current=new Float32Array(count*3);const colors=new Float32Array(count*3);let lightCount=0;
  const box=new THREE.Box3().setFromObject(model),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()),normalize=4.8/Math.max(size.x,size.y,size.z);
  for(let i=0;i<count;i++){
    const tri=pickTriangle(data,Math.random()*data.totalArea),u=Math.random(),v=Math.random(),su=Math.sqrt(u),w0=1-su,w1=su*(1-v),w2=su*v;
    const x=(tri.a.x*w0+tri.b.x*w1+tri.c.x*w2-center.x)*normalize;
    const y=(tri.a.y*w0+tri.b.y*w1+tri.c.y*w2-center.y)*normalize;
    const z=(tri.a.z*w0+tri.b.z*w1+tri.c.z*w2-center.z)*normalize;
    targets[i*3]=x;targets[i*3+1]=y;targets[i*3+2]=z;
    const r=3+Math.random()*4,theta=Math.random()*Math.PI*2,phi=Math.acos(2*Math.random()-1);
    current[i*3]=Math.sin(phi)*Math.cos(theta)*r;current[i*3+1]=Math.cos(phi)*r;current[i*3+2]=Math.sin(phi)*Math.sin(theta)*r;
    const light=tri.color.r+tri.color.g+tri.color.b>1.35?1:0;lightCount+=light;
    colors[i*3]=light;colors[i*3+1]=light;colors[i*3+2]=light;
  }
  // Textured FBX materials commonly report a white base color. On a white
  // background that would make the entire point cloud invisible.
  if(lightCount/count>.9)colors.fill(0);
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(current,3));geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  const material=new THREE.PointsMaterial({size:innerWidth<700 ? .025 : .018,vertexColors:true,sizeAttenuation:true,transparent:false});
  cloud=new THREE.Points(geometry,material);whale.add(cloud);
  // FBX axes vary; choose the longest axis horizontally.
  if(size.y>size.x&&size.y>size.z)cloud.rotation.z=-Math.PI/2;
  else if(size.z>size.x)cloud.rotation.y=Math.PI/2;
  cloud.rotation.y+=Math.PI;
}

new FBXLoader().load('assets/killer_whale.fbx',model=>{
  buildParticles(model);
},undefined,error=>{
  console.error('无法加载虎鲸 FBX。请通过本地服务器打开 index.html。',error);
});

function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight,false)}
addEventListener('resize',resize);resize();

function animate(ms){requestAnimationFrame(animate);controls.update();if(cloud){assembled=Math.min(1,assembled+.012);const pos=cloud.geometry.attributes.position.array,ease=.035+assembled*.055;for(let i=0;i<pos.length;i++)pos[i]+=(targets[i]-pos[i])*ease;cloud.geometry.attributes.position.needsUpdate=true;const t=ms*.001;whale.position.y=Math.sin(t*.85)*.09;whale.rotation.z=Math.sin(t*.85)*.025}renderer.render(scene,camera)}
requestAnimationFrame(animate);
