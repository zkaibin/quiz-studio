import * as T from './vendor/three/three.module.min.js';

const attacks = new Set(['jab','punch','cross','kick','frontkick','roundhouse','special','blast','dawn']);
function mood(clip, power) {
  if (clip==='hit' || clip==='hitreact') return 'hurt';
  if (clip==='victory') return 'joy';
  if (attacks.has(clip)) return 'shout';
  if (power || ['guard','block','run','fly','dash'].includes(clip)) return 'focus';
  return 'rest';
}

// Draw in the embedded portrait's pixel coordinates. Only the head gets a
// dynamic texture. The chest keeps the original atlas and its dye shader.
export function facialRig(root,id) {
  const head=root.getObjectByName('Head');
  const face=head?.children.find(m=>m.material?.map);
  if (!face || typeof document==='undefined') return;
  const original=face.material.map.image;
  const canvas=document.createElement('canvas');
  canvas.width=original.width;
  canvas.height=original.height;
  const ctx=canvas.getContext('2d');
  const map=new T.CanvasTexture(canvas);
  map.flipY=false;
  map.colorSpace=T.SRGBColorSpace;
  face.material=new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false});
  const lotus=id==='nezha';
  const ink=lotus?'#48180f':'#21151a';
  function path(d,fill,width=0) {
    const p=new Path2D(d);
    if (fill) { ctx.fillStyle=fill; ctx.fill(p); }
    if (width) { ctx.strokeStyle=ink; ctx.lineWidth=width; ctx.stroke(p); }
  }
  function draw(expression,blink) {
    const happy=expression==='joy', hurt=expression==='hurt';
    const closed=blink || hurt || happy;
    ctx.drawImage(original,0,0);
    ctx.save();
    ctx.lineJoin=ctx.lineCap='round';
    if (lotus) {
      ctx.translate(295,469);
      ctx.rotate(-.075);
      if (closed) {
        for (const side of [-1,1]) {
          ctx.save();
          ctx.scale(side,1);
          const skin=ctx.createLinearGradient(20,0,106,0);
          skin.addColorStop(0,'#a85e46');
          skin.addColorStop(.6,'#c58260');
          skin.addColorStop(1,side<0?'#eeb585':'#bf795d');
          path('M17 13 Q20 -9 38 -12 Q89 -33 112 -7 Q109 29 18 20Z',skin);
          path(happy?'M26 8 Q60 -20 104 -5':'M26 3 Q62 16 104 -7',null,5);
          ctx.restore();
        }
      }
      ctx.translate(2,53);
      if (expression!=='rest') {
        ctx.shadowColor='#b16748'; ctx.shadowBlur=6;
        path('M-43 -5 Q0 0 47 -9 L44 3 Q0 12 -43 6Z','#b86e50');
        ctx.shadowBlur=0;
      }
    } else {
      ctx.translate(228,162);
      ctx.rotate(-.08);
      if (closed || expression==='focus' || expression==='shout') {
        for (const side of [-1,1]) {
          ctx.save();
          ctx.scale(side,1);
          if (closed) {
            path('M17 13 Q17 -19 35 -38 Q70 -55 65 17Z','#ffd3b4');
            path(happy?'M21 5 Q42 -27 63 -6':'M21 1 L59 -12 M21 1 L59 9',null,4);
          } else {
            path('M14 -3 L65 -24 L58 -37 L33 -31Z','#ffd3b4');
            path('M14 -2 L63 -31 L67 -23 L19 1Z',ink);
          }
          ctx.restore();
        }
      }
      ctx.translate(3,56);
    }
    if (expression!=='rest') {
      if (!lotus) path('M-32 -12 Q0 -10 35 -21 L38 7 Q10 31 -30 17Z','#ffd3b4');
      ctx.scale(lotus?1.32:1,lotus?.89:1);
      if (expression==='focus') path('M-31 0 Q-4 -6 31 0',null,3);
      else if (hurt) {
        path('M-31 5 Q-4 -25 31 2 L25 10 Q0 1 -26 13Z','#fff3de',3);
        path('M-28 6 Q0 -6 27 4',null,1.5);
      } else {
        path(happy?'M-34 -7 Q0 1 34 -9 Q7 51 -34 -7Z':'M-30 2 Q-4 -40 30 -4 Q38 23 2 22 Q-26 23 -30 2Z','#641b26',3);
        path(happy?'M-31 -6 Q0 1 31 -7 L25 1 Q0 9 -25 1Z':'M-22 -5 Q-3 -26 27 -4 Q1 -8 -22 1Z','#fff4df');
        path('M-14 13 Q0 3 19 12 Q5 25 -14 13Z','#eb7773');
      }
    }
    ctx.restore();
    map.needsUpdate=true;
  }
  let last;
  return (clip,power,time)=>{
    const expression=mood(clip,power);
    const blink=expression==='rest' && time%3.7>3.56;
    const key=expression+blink;
    if (last===key) return;
    draw(expression,blink);
    last=key;
  };
}
