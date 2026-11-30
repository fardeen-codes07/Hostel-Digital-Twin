import { describe, expect, it } from 'vitest';
import { floors, getSpace, getSpacesForFloor, spaces } from './spaces';
import { findRoute } from './navigation';

describe('space configuration',()=>{
 it('contains the seven captured models and supported floors',()=>{expect(spaces).toHaveLength(7);expect(floors).toEqual([6,8,15]);});
 it('returns the selected floor spaces without non-captured rooms',()=>{expect(getSpacesForFloor(6).map(s=>s.id)).toEqual(['room-626','corridor-626']);expect(getSpacesForFloor(8)).toHaveLength(2);expect(getSpacesForFloor(15)).toHaveLength(2);});
 it('resolves a configured optimized model path',()=>{expect(getSpace('room-626').model).toBe('/models/meshopt/floor_6_room_626.glb');});
 it('fails clearly for unknown space IDs',()=>{expect(()=>getSpace('bad-id' as never)).toThrow('Unknown space');});
});
describe('A* route search',()=>{
 it('returns a path through configured weighted edges',()=>{const graph=[{from:'a',to:'b',cost:1,calibration:'calibrated' as const},{from:'b',to:'c',cost:2,calibration:'calibrated' as const}];expect(findRoute('a','c',graph)).toEqual(['a','b','c']);});
 it('chooses the lower-cost route',()=>{const graph=[{from:'a',to:'c',cost:9,calibration:'calibrated' as const},{from:'a',to:'b',cost:2,calibration:'calibrated' as const},{from:'b',to:'c',cost:2,calibration:'calibrated' as const}];expect(findRoute('a','c',graph)).toEqual(['a','b','c']);});
 it('returns no route when edges are absent',()=>{expect(findRoute('lift','room-822',[])).toBeNull();});
 it('does not traverse uncalibrated edges',()=>{expect(findRoute('lift','room-822',[{from:'lift',to:'room-822',cost:1,calibration:'estimated'}])).toBeNull();});
 it('returns the current node for a same-node route',()=>{expect(findRoute('room-626','room-626',[])).toEqual(['room-626']);});
});
