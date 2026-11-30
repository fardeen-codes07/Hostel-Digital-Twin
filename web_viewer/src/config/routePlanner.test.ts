import { describe, expect, it } from 'vitest';
import { planLocalRoute, type SpaceRouteOverrides } from './routePlanner';
import type { PointOfInterest } from './poi';

const poi=(id:string,position:[number,number,number],calibration:'estimated'|'calibrated'='calibrated'):PointOfInterest=>({id,spaceId:'room-626',name:id,description:'',category:'landmark',position,visibility:true,calibration});
const empty:SpaceRouteOverrides={waypoints:[],blockedZones:[]};

describe('automatic local route fallback and overrides',()=>{
  it('reports coordinate distances and an honest direct fallback when no obstacle data is configured',()=>{
    const result=planLocalRoute(poi('bed',[0,1,0]),poi('table',[3,1,4]),empty);
    expect(result.status).toBe('direct');expect(result.straightDistance).toBe(5);expect(result.walkingDistance).toBe(5);expect(result.reason).toContain('obstacles not verified');
  });
  it('routes around a manually calibrated blocked zone and labels the result approximate',()=>{
    const overrides:SpaceRouteOverrides={waypoints:[],blockedZones:[{id:'wall',x:2,z:0,radius:.65,label:'Wall'}]};
    const result=planLocalRoute(poi('bed',[0,1,0]),poi('table',[4,1,0]),overrides);
    expect(result.status).toBe('approximate');expect(result.walkingDistance).toBeGreaterThan(result.straightDistance);expect(result.path.length).toBeGreaterThan(2);
    expect(result.path.slice(1,-1).some(point=>Math.hypot(point[0]-2,point[2])>.8)).toBe(true);
  });
  it('rejects endpoints within blocked zones and requires calibrated POI coordinates',()=>{
    const zone:SpaceRouteOverrides={waypoints:[],blockedZones:[{id:'bed',x:0,z:0,radius:.8,label:'Bed zone'}]};
    expect(planLocalRoute(poi('bed',[0,1,0]),poi('table',[3,1,0]),zone).status).toBe('unavailable');
    expect(planLocalRoute(poi('bed',[0,1,0],'estimated'),poi('table',[3,1,0]),empty).reason).toContain('Calibrate');
  });
});
