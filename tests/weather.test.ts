import * as THREE from 'three';
import {
  WeatherCycle, DAY_CYCLE_ORDER, createBlendedWeather, phaseForWeather, sampleContinuousWeather,
} from '../src/present/look/weather';
import { AmbientSunsetMotes } from '../src/present/vfx';

function sample(phase: number) {
  const w = createBlendedWeather();
  sampleContinuousWeather(w, phase);
  return w;
}

describe('Weather selection and continuous daylight', () => {
  it('re-entering a sunny level after launch never races through dusk, night and rain', () => {
    const cycle = new WeatherCycle();
    cycle.update(3);
    cycle.select('sunny');
    for (let i = 0; i < 180; i++) {
      cycle.update(1 / 30);
      expect(cycle.weather).toBe('sunny');
      expect(cycle.state.rainStrength + cycle.state.moonStrength).toBe(0);
      expect(cycle.state.petalStrength).toBeLessThan(.03);
    }
  });

  it('fades directly between each pair of presets, including the wrap to morning', () => {
    const cycle = new WeatherCycle();
    cycle.speed = 0;
    for (const from of DAY_CYCLE_ORDER) {
      for (const to of DAY_CYCLE_ORDER) {
        const a = sample(phaseForWeather(from)), b = sample(phaseForWeather(to));
        cycle.setPhaseInstant(phaseForWeather(from));
        cycle.select(to);
        expect(cycle.weather).toBe(to);
        expect(cycle.state).toEqual(a);
        for (let i = 0; i < 24; i++) cycle.update(.05);
        expect(cycle.state.skyTop.r).toBeCloseTo((a.skyTop.r + b.skyTop.r) / 2);
        expect(cycle.state.keyPos.x).toBeCloseTo((a.keyPos.x + b.keyPos.x) / 2);
        expect(cycle.state.sunStrength).toBeCloseTo((a.sunStrength + b.sunStrength) / 2);
        expect(cycle.state.rainStrength).toBeCloseTo((a.rainStrength + b.rainStrength) / 2);
        for (let i = 0; i < 30; i++) cycle.update(.05);
        expect(cycle.state).toEqual(b);
      }
    }
  });

  it('starts interrupted fades from the visible sky and ignores repeated selections', () => {
    const cycle = new WeatherCycle();
    cycle.speed = 0;
    cycle.select('rainy_mint');
    cycle.update(.85);
    const start = cycle.state.rainStrength;
    cycle.select('starry_breeze');
    expect(cycle.state.rainStrength).toBe(start);
    cycle.update(1 / 60);
    expect(cycle.state.rainStrength).toBeCloseTo(start, 3);
    for (let i = 0; i < 155; i++) {
      cycle.select('starry_breeze');
      cycle.update(1 / 60);
    }
    expect(cycle.state).toEqual(sample(phaseForWeather('starry_breeze')));
  });

  it('keeps the orbit continuous at 216 seconds and cancels transitions for explicit QA positioning', () => {
    const cycle = new WeatherCycle();
    cycle.setPhaseInstant(0);
    cycle.update(216);
    expect(cycle.state).toEqual(sample(0));
    cycle.select('rainy_mint');
    cycle.update(.3);
    cycle.speed = 0;
    cycle.setPhaseInstant(-.5);
    cycle.update(20);
    expect(cycle.state).toEqual(sample(5.5));
    cycle.speed = 1;
    cycle.update(18);
    expect(cycle.state).toEqual(sample(0));
  });

  it('does not teleport the full counter particle layer as rain gains strength', () => {
    const motes = new AmbientSunsetMotes(new THREE.Texture());
    const pos = motes.points.geometry.attributes.position;
    motes.setWeatherMix(.399, 0, 0);
    motes.update(60);
    const before = pos.array.slice();
    motes.setWeatherMix(.401, 0, 0);
    motes.update(0);
    const maxShift = Math.max(...before.map((v, i) => Math.abs(v - pos.array[i])));
    expect(maxShift).toBeLessThan(.01);
  });
});
