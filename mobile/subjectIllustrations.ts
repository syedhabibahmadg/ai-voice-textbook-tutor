import type {Ink,Visual} from './illustrations';
const line=(pairs:number[][],color='#467fa3'):Ink=>({points:pairs.map(([x,y])=>({x,y})),color});
const poly=(pairs:number[][],fill='#d9eee6',color='#478b78'):Ink=>({...line([...pairs,pairs[0]],color),fill});
const oval=(x:number,y:number,rx:number,ry:number,fill='#d9eee6',color='#478b78'):Ink=>({...line(Array.from({length:49},(_,i)=>[x+rx*Math.cos(i*Math.PI/24),y+ry*Math.sin(i*Math.PI/24)]),color),fill});
const arrow=(x:number,y:number,dx:number,dy:number,color='#c57b42'):Ink[]=>{
 const length=Math.hypot(dx,dy),ux=dx/length,uy=dy/length;
 return [line([[x,y],[x+dx,y+dy]],color),line([[x+dx-ux*8-uy*5,y+dy-uy*8+ux*5],[x+dx,y+dy],[x+dx-ux*8+uy*5,y+dy-uy*8-ux*5]],color)];
};
// Schematic concept drawings. Numerical plots live in MathPlot and use computed values.
export function subjectIllustration(kind:Visual):Ink[]{
 switch(kind){
  case 'light_reaction':return [oval(17,17,11,11,'#f5d56c','#be9b40'),poly([[18,48],[82,48],[82,78],[18,78]],'#b9d49b','#6a985f'),line([[23,59],[77,59]],'#6a985f'),line([[23,69],[77,69]],'#6a985f'),...arrow(27,25,20,20),...arrow(83,62,13,0,'#5790b7')];
  case 'calvin_cycle':return [line([[26,26],[76,26],[84,55],[54,84],[19,59],[26,26]],'#659960'),...arrow(53,26,20,0,'#659960'),...arrow(79,60,-17,16,'#659960'),oval(26,26,9,9,'#c6dfac'),oval(80,47,9,9,'#c6dfac'),oval(49,78,9,9,'#c6dfac'),...arrow(48,4,0,13,'#5790b7')];
  case 'covalent_share':return [oval(34,50,27,29,'#d9ecf9','#6296ba'),oval(66,50,27,29,'#e6f1d8','#7f9b5d'),oval(48,45,3,3,'#6296ba'),oval(52,55,3,3,'#7f9b5d'),line([[24,88],[76,88]],'#be9b40')];
  case 'ionic_transfer':return [oval(25,55,22,26,'#d9ecf9','#6296ba'),oval(76,55,22,26,'#e6f1d8','#7f9b5d'),...arrow(30,16,43,0,'#c57b42'),oval(51,16,3,3,'#c57b42'),line([[18,54],[32,54]]),line([[25,47],[25,61]]),line([[69,54],[83,54]],'#7f9b5d')];
  case 'polar_bond':return [line([[25,57],[69,57]],'#6491b9'),oval(24,57,16,16,'#d9ecf9','#6296ba'),oval(72,57,24,24,'#e6f1d8','#7f9b5d'),...arrow(25,15,47,0,'#c57b42'),line([[25,10],[25,20]],'#c57b42'),oval(64,52,3,3,'#7f9b5d'),oval(68,62,3,3,'#7f9b5d')];
  case 'dna':{
   const curve=(phase:number)=>Array.from({length:61},(_,i)=>[50+27*Math.sin(i*Math.PI/20+phase),5+i*1.5]);
   return [line(curve(0),'#548cc5'),line(curve(Math.PI),'#c67f70'),...Array.from({length:11},(_,i)=>line([[50+27*Math.sin(i*Math.PI/3),5+i*9],[50-27*Math.sin(i*Math.PI/3),5+i*9]],i%2?'#87bca1':'#d9b45e'))];
  }
  case 'mitosis':return [oval(24,49,21,30),oval(76,49,21,30),oval(24,49,8,12,'#b9a8d8'),oval(76,49,8,12,'#b9a8d8'),...arrow(45,49,10,0)];
  case 'heart':return [poly([[50,25],[37,12],[21,17],[12,34],[18,55],[50,89],[82,55],[88,34],[79,17],[63,12]],'#efb2ae','#b96568'),line([[50,25],[50,74]],'#c37279'),line([[21,42],[38,42],[43,53],[57,34],[64,46],[80,46]],'#a54e5c')];
  case 'neuron':return [oval(36,49,15,16,'#e4c9f0','#946fae'),line([[50,49],[81,49],[94,33]],'#946fae'),line([[81,49],[94,49]],'#946fae'),line([[81,49],[94,65]],'#946fae'),...[[11,12],[6,49],[11,87],[36,9],[37,90]].map(([x,y])=>line([[36,49],[x,y]],'#946fae')),oval(36,49,5,5,'#aa84be')];
  case 'photosynthesis':return [oval(18,18,12,12,'#f5d56c','#be9b40'),poly([[32,77],[31,43],[52,26],[81,24],[77,56],[56,78]],'#a1d28a','#589660'),line([[29,86],[67,39]],'#589660'),...arrow(26,28,19,15),...arrow(84,66,-18,-10,'#548cc5')];
  case 'respiration':return [poly([[21,20],[78,20],[86,37],[79,70],[59,84],[28,80],[13,60],[12,37]],'#f1c7a5','#b7845c'),line([[25,35],[64,35],[39,46],[72,49],[35,61],[65,70]],'#bc8b65'),...arrow(77,83,18,0,'#caad44')];
  case 'molecule':return [line([[27,29],[55,55],[82,26]]),line([[55,55],[55,85]]),oval(27,29,13,13,'#b0d3f1'),oval(82,26,13,13,'#b0d3f1'),oval(55,55,16,16,'#efb2ae'),oval(55,85,10,10,'#c3e0b3')];
  case 'bond':return [oval(32,50,27,29,'#dcebf8','#6491b9'),oval(68,50,27,29,'#f7e6d5','#ba9470'),oval(46,46,3,3,'#6491b9'),oval(54,54,3,3,'#ba9470')];
  case 'reaction':return [oval(12,42,9,9,'#b0d3f1'),oval(33,42,9,9,'#efb2ae'),...arrow(46,42,18,0),line([[78,41],[91,48]]),oval(78,41,8,8,'#b0d3f1'),oval(91,48,8,8,'#efb2ae'),line([[15,77],[34,77]],'#99afbf'),line([[72,77],[94,77]],'#99afbf')];
  case 'beaker':return [poly([[24,10],[76,10],[76,89],[24,89]],'#e5f1f8','#6096b5'),poly([[26,55],[74,55],[74,87],[26,87]],'#a2d8cf'),line([[25,33],[39,33]]),line([[25,45],[35,45]]),oval(47,68,4,4,'#e9faf7'),oval(61,47,3,3,'#e9faf7')];
  case 'periodic':return Array.from({length:20},(_,i)=>{const x=4+(i%5)*19,y=12+Math.floor(i/5)*21;return poly([[x,y],[x+16,y],[x+16,y+17],[x,y+17]],['#b3d9c7','#e7d7a9','#bdd3ec'][i%3]);});
  case 'force':return [poly([[28,34],[66,34],[66,72],[28,72]],'#bdd3ec'),line([[8,74],[92,74]]),...arrow(67,52,29,0),...arrow(47,33,0,-29,'#568b72')];
  case 'motion':return [line([[6,77],[94,77]]),oval(61,69,7,7,'#7b93a8'),oval(82,69,7,7,'#7b93a8'),poly([[48,43],[79,43],[91,57],[91,64],[48,64]],'#9ad1c0'),line([[8,51],[37,51]]),line([[16,62],[38,62]]),...arrow(50,20,40,0)];
  case 'wave':return [line([[3,50],[97,50]],'#b6c8d5'),line(Array.from({length:81},(_,i)=>[5+i*1.125,50-27*Math.sin(i*Math.PI/20)]),'#5b8cbd'),line([[5,10],[5,90]],'#b6c8d5')];
  case 'lens':return [oval(50,50,10,42,'#cce8ef','#5d98b2'),line([[2,50],[98,50]],'#b6c8d5'),line([[3,24],[50,24],[88,50],[97,57]],'#d6a24d'),line([[3,76],[50,76],[88,50],[97,43]],'#d6a24d'),oval(88,50,2,2,'#d6a24d')];
  case 'magnet':return [poly([[18,15],[37,15],[37,65],[43,75],[57,75],[63,65],[63,15],[82,15],[82,69],[69,91],[31,91],[18,69]],'#b9cde5','#6387ac'),poly([[18,15],[37,15],[37,37],[18,37]],'#e6a7a0'),poly([[63,15],[82,15],[82,37],[63,37]],'#92bce2'),...arrow(38,16,24,0)];
  case 'energy':return [poly([[59,3],[22,56],[47,56],[38,96],[80,40],[56,40]],'#f3d67e','#c19c41')];
  case 'triangle':return [poly([[13,82],[13,14],[91,82]],'#d9e9f7','#6491b9'),line([[13,70],[25,70],[25,82]],'#6491b9')];
  case 'fraction':return [oval(50,50,40,40,'#eff4f9','#6491b9'),poly([[50,50],[90,50],[87,35],[78,22],[65,13],[50,10]],'#edc56f','#6491b9'),line([[10,50],[90,50]]),line([[50,10],[50,90]])];
  case 'numberline':return [...arrow(4,50,91,0,'#6491b9'),...[16,32,48,64,80].map(x=>line([[x,43],[x,57]])),oval(64,50,5,5,'#d7b054')];
  case 'sentence':return [poly([[7,17],[93,17],[93,85],[7,85]],'#f1f5fb','#8da8bd'),...[[14,30,35],[42,30,65],[72,30,86],[14,47,46],[54,47,86],[14,66,58]].map(([x,y,end],i)=>poly([[x,y],[end,y],[end,y+7],[x,y+7]],['#b6dccc','#e8d39b','#bfd2ed'][i%3]))];
  case 'story':return [poly([[8,83],[29,47],[50,18],[71,47],[92,83]],'#e5edf8','#7e9fbf'),...[[10,82],[50,18],[90,82]].map(([x,y])=>oval(x,y,6,6,'#d7b054')),line([[23,82],[76,82]],'#7e9fbf')];
  case 'comparison':return [poly([[7,13],[45,13],[45,88],[7,88]],'#d8ece3'),poly([[55,13],[93,13],[93,88],[55,88]],'#dce7f5','#6491b9'),...[[18,30,34],[18,49,34],[18,68,34],[66,30,82],[66,49,82],[66,68,82]].map(([x,y,end])=>line([[x,y],[end,y]],'#7195a8'))];
  default:return [];
 }
}
