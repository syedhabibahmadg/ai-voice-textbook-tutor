import {subjectIllustration} from './subjectIllustrations';
import type {Point} from './drawing';
export type Visual='none'|'computer'|'apple'|'atom'|'cell'|'plant'|'circuit'|'book'|'bulb'|'requirements'|'analysis'|'blueprint'|'code'|'testing'|'deployment'|'maintenance'|'database'|'network'|'leaf'|'seed'|'dna'|'mitosis'|'heart'|'neuron'|'photosynthesis'|'respiration'|'molecule'|'bond'|'reaction'|'beaker'|'periodic'|'force'|'motion'|'wave'|'lens'|'magnet'|'energy'|'triangle'|'fraction'|'numberline'|'sentence'|'story'|'comparison'|'light_reaction'|'calvin_cycle'|'covalent_share'|'ionic_transfer'|'polar_bond';
export type Ink={points:Point[];fill?:string;color?:string};
const p=(x:number,y:number)=>({x,y});
const polygon=(points:number[][],fill?:string,color?:string):Ink=>({points:[...points,points[0]].map(([x,y])=>p(x,y)),fill,color});
const line=(points:number[][],color?:string):Ink=>({points:points.map(([x,y])=>p(x,y)),color});
const oval=(cx:number,cy:number,rx:number,ry:number,fill?:string,color?:string,rotation=0):Ink=>{
 const points=Array.from({length:49},(_,i)=>{const a=i*Math.PI/24,x=Math.cos(a)*rx,y=Math.sin(a)*ry;return p(cx+x*Math.cos(rotation)-y*Math.sin(rotation),cy+x*Math.sin(rotation)+y*Math.cos(rotation));});points[48]=points[0];return {points,fill,color};
};
function curve(a:Point,b:Point,c:Point,d:Point):Point[]{return Array.from({length:25},(_,i)=>{const t=i/24,u=1-t;return p(u*u*u*a.x+3*u*u*t*b.x+3*u*t*t*c.x+t*t*t*d.x,u*u*u*a.y+3*u*u*t*b.y+3*u*t*t*c.y+t*t*t*d.y);});}
export function illustration(kind:Visual):Ink[]{
 switch(kind){
  case 'requirements':return [polygon([[20,17],[80,17],[80,94],[20,94]],'#fff6d7','#ae8e43'),polygon([[35,9],[65,9],[65,25],[35,25]],'#83c9b2','#428c79'),line([[29,40],[33,45],[40,36]],'#418975'),line([[48,40],[70,40]],'#738ca3'),line([[29,59],[33,64],[40,55]],'#418975'),line([[48,59],[70,59]],'#738ca3'),line([[29,78],[33,83],[40,74]],'#418975'),line([[48,78],[70,78]],'#738ca3')];
  case 'analysis':return [line([[12,13],[12,88],[92,88]],'#526a82'),polygon([[23,62],[37,62],[37,87],[23,87]],'#85cbb7'),polygon([[46,44],[60,44],[60,87],[46,87]],'#87afd9'),polygon([[69,23],[83,23],[83,87],[69,87]],'#edc46e'),line([[22,45],[48,27],[76,11]],'#bd7758'),line([[65,10],[77,10],[77,22]],'#bd7758')];
  case 'blueprint':return [polygon([[7,15],[93,15],[93,89],[7,89]],'#e3effa','#5483ad'),polygon([[17,27],[41,27],[41,45],[17,45]],'#93cfbd'),polygon([[56,27],[82,27],[82,45],[56,45]],'#b6c6eb'),polygon([[35,64],[65,64],[65,80],[35,80]],'#f0d68f'),line([[41,36],[56,36]],'#5483ad'),line([[28,45],[28,56],[50,56],[50,64]],'#5483ad'),line([[70,45],[70,56],[50,56]],'#5483ad')];
  case 'code':return [polygon([[7,14],[93,14],[93,88],[7,88]],'#173e60'),polygon([[8,15],[92,15],[92,30],[8,30]],'#426784'),oval(16,22,3,3,'#ef9788'),oval(27,22,3,3,'#edcc7f'),oval(38,22,3,3,'#8cd4ae'),line([[34,44],[21,56],[34,68]],'#a4e4ce'),line([[67,44],[80,56],[67,68]],'#a4e4ce'),line([[57,40],[44,73]],'#f6d88f'),line([[24,79],[70,79]],'#7097b5')];
  case 'testing':return [polygon([[11,9],[61,9],[72,21],[72,86],[11,86]],'#e8f2fc','#7495b5'),line([[21,27],[48,27]],'#7495b5'),line([[21,39],[49,39]],'#7495b5'),oval(58,60,23,23,'#e0f5e8','#4c9b7c'),line([[74,78],[92,96]],'#476b85'),line([[45,60],[54,69],[73,49]],'#398c66')];
  case 'deployment':return [oval(32,32,18,17,'#c8e5f7','#6094b7'),oval(51,22,21,20,'#c8e5f7','#6094b7'),oval(72,33,18,16,'#c8e5f7','#6094b7'),polygon([[22,31],[81,31],[81,49],[22,49]],'#c8e5f7','#6094b7'),line([[51,76],[51,38]],'#2b9d82'),line([[40,49],[51,38],[62,49]],'#2b9d82'),polygon([[25,81],[77,81],[77,97],[25,97]],'#234c6c'),line([[35,89],[67,89]],'#9cdcc8')];
  case 'maintenance':{
   const gear=Array.from({length:48},(_,i)=>{const a=i*Math.PI/24,r=i%4<2?34:26;return [50+Math.cos(a)*r,49+Math.sin(a)*r];});
   return [polygon(gear,'#c6d7e8','#557c9d'),oval(50,49,13,13,'#fffefa','#557c9d'),polygon([[67,64],[74,57],[94,78],[96,89],[86,91]],'#e5b778','#ab7a45'),line([[19,86],[33,72]],'#4b9c82')];
  }
  case 'database':return [polygon([[17,23],[83,23],[83,81],[17,81]],'#c8e9dd','#5b9d87'),oval(50,23,33,13,'#e4f7ef','#5b9d87'),line([[17,48],[25,55],[50,60],[75,55],[83,48]],'#5b9d87'),line([[17,77],[25,85],[50,90],[75,85],[83,77]],'#5b9d87')];
  case 'network':return [line([[50,20],[50,49],[18,49],[18,72]],'#628dad'),line([[50,49],[82,49],[82,72]],'#628dad'),polygon([[34,6],[66,6],[66,29],[34,29]],'#a9d9ca','#4c927d'),polygon([[3,73],[34,73],[34,96],[3,96]],'#c3d9ef','#628dad'),polygon([[66,73],[97,73],[97,96],[66,96]],'#c3d9ef','#628dad')];
  case 'leaf':return [{points:[...curve(p(17,82),p(5,29),p(40,5),p(89,9)),...curve(p(89,9),p(88,64),p(56,92),p(17,82))],fill:'#9bd17f',color:'#4d965e'},line([[10,94],[76,24]],'#4d965e'),line([[35,67],[29,39]],'#69ac6e'),line([[46,55],[73,57]],'#69ac6e')];
  case 'seed':return [oval(50,62,25,30,'#dfb984','#a77d50',.3),line([[42,84],[46,49],[56,28]],'#5d9c62'),oval(39,29,17,8,'#a2d083','#5d9c62',.5),oval(69,18,17,8,'#a2d083','#5d9c62',-.5)];
  case 'computer':return [polygon([[8,10],[92,10],[92,66],[8,66]],'#183e61'),polygon([[15,17],[85,17],[85,56],[15,56]],'#94e0ce'),line([[25,30],[40,30],[34,40],[46,40]],'#173a54'),line([[54,30],[74,30]],'#fffefa'),line([[54,41],[68,41]],'#fffefa'),line([[50,66],[50,80],[31,80],[69,80]],'#183e61'),polygon([[18,87],[82,87],[94,98],[6,98]],'#b9c9df')];
  case 'apple':{
   const points=[...curve(p(50,28),p(20,10),p(5,38),p(18,68)),...curve(p(18,68),p(25,92),p(38,96),p(50,87)),...curve(p(50,87),p(66,101),p(77,87),p(85,66)),...curve(p(85,66),p(99,34),p(79,10),p(50,28))];
   return [{points,fill:'#ef756c',color:'#ae3b3c'},line([[50,28],[50,12]],'#80513b'),{points:[...curve(p(51,20),p(52,5),p(64,4),p(74,6)),...curve(p(74,6),p(69,17),p(59,23),p(51,20))],fill:'#64b97a',color:'#367e51'},line([[30,43],[26,54]],'#ffe8db')];
  }
  case 'atom':return [oval(50,50,42,16,undefined,'#5386be'),oval(50,50,42,16,undefined,'#5386be',Math.PI/3),oval(50,50,42,16,undefined,'#5386be',-Math.PI/3),oval(50,50,10,10,'#f28c77','#be5c52'),oval(91,50,4,4,'#4fae9a'),oval(29,15,4,4,'#4fae9a')];
  case 'cell':return [oval(50,50,43,33,'#e1f3c5','#5d9555'),oval(50,50,38,28,undefined,'#98be73'),oval(31,41,4,3,'#b5cf81'),oval(65,59,5,3,'#b5cf81'),oval(58,32,3,3,'#b5cf81'),oval(40,67,3,3,'#b5cf81')];
  case 'plant':return [polygon([[30,70],[70,70],[63,97],[37,97]],'#e8ac7d','#b17b55'),line([[50,72],[50,25]],'#4f9259'),oval(34,39,19,9,'#74bf7a','#4f9259',.5),oval(67,27,19,9,'#74bf7a','#4f9259',-.5),oval(66,54,16,8,'#9bcf83','#4f9259',-.4)];
  case 'circuit':return [line([[10,50],[10,15],[90,15],[90,85],[10,85],[10,60]],'#447daa'),line([[3,50],[17,50]],'#d29b3c'),line([[6,60],[14,60]],'#d29b3c'),line([[36,15],[40,7],[45,23],[50,7],[55,23],[60,7],[65,15]],'#c67d35'),oval(90,50,11,11,'#f4dc8c','#d29b3c')];
  case 'book':return [polygon([[8,20],[42,16],[50,24],[50,86],[42,78],[8,84]],'#eef4ff','#5386be'),polygon([[50,24],[58,16],[92,20],[92,84],[58,78],[50,86]],'#d9f1e8','#4f9c86'),line([[18,34],[39,31]],'#5386be'),line([[18,46],[39,43]],'#5386be'),line([[61,31],[82,34]],'#4f9c86'),line([[61,43],[82,46]],'#4f9c86')];
  case 'bulb':return [oval(50,37,28,29,'#ffe49b','#c89d3d'),line([[31,59],[38,77],[62,77],[69,59]],'#c89d3d'),line([[38,85],[62,85]],'#4e6475'),line([[42,93],[58,93]],'#4e6475'),line([[50,2],[50,0]],'#dcaf50'),line([[10,20],[3,15]],'#dcaf50'),line([[90,20],[97,15]],'#dcaf50')];
  default:return subjectIllustration(kind);
 }
}
