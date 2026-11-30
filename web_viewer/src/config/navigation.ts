import type { SpaceId } from './spaces.ts';
export type NavNode={id:string;space:SpaceId;label:string;position:[number,number,number];calibration:'estimated'|'calibrated'};
export type NavEdge={from:string;to:string;cost:number;calibration:'estimated'|'calibrated'};
// Ordered space relationships from the build brief only. Endpoints remain uncalibrated.
export const nodes:NavNode[]=[
 {id:'lift',space:'lift',label:'Lift',position:[0,0,0],calibration:'estimated'},
 {id:'corridor-822',space:'corridor-822',label:'Corridor 822',position:[0,0,0],calibration:'estimated'},
 {id:'room-822',space:'room-822',label:'Room 822',position:[0,0,0],calibration:'estimated'},
 {id:'corridor-626',space:'corridor-626',label:'Corridor 626',position:[0,0,0],calibration:'estimated'},
 {id:'room-626',space:'room-626',label:'Room 626',position:[0,0,0],calibration:'estimated'},
 {id:'yoga-corridor',space:'yoga-corridor',label:'Yoga Hall Corridor',position:[0,0,0],calibration:'estimated'},
 {id:'yoga-hall',space:'yoga-hall',label:'Yoga Hall',position:[0,0,0],calibration:'estimated'}
];
export const edges:NavEdge[]=[];
export function findRoute(start:string,end:string,graph:NavEdge[]=edges):string[]|null{
 if(start===end)return[start]; const available=graph.filter(edge=>edge.calibration==='calibrated'&&Number.isFinite(edge.cost)&&edge.cost>0);const open=new Set([start]);const came=new Map<string,string>();const score=new Map([[start,0]]);const estimate=(id:string)=>{const here=nodes.find(n=>n.id===id);const goal=nodes.find(n=>n.id===end);return here&&goal?Math.hypot(here.position[0]-goal.position[0],here.position[1]-goal.position[1],here.position[2]-goal.position[2]):0;};const total=new Map([[start,estimate(start)]]);
 while(open.size){let current='';let best=Infinity;for(const n of open){const s=total.get(n)??Infinity;if(s<best){current=n;best=s;}}
  if(current===end){const route=[current];while(came.has(current)){current=came.get(current)!;route.unshift(current);}return route;}
  const currentCost=score.get(current)??Infinity;open.delete(current);for(const edge of available){const next=edge.from===current?edge.to:edge.to===current?edge.from:null;if(!next)continue;const alt=currentCost+edge.cost;if(alt<(score.get(next)??Infinity)){came.set(next,current);score.set(next,alt);total.set(next,alt+estimate(next));open.add(next);}}
 }
 return null;
}
