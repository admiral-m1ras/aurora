// Постобработка: bloom в половинном разрешении и вывод с тональной компрессией.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export function createPost(renderer, scene, camera) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.5, 0.8); // порог 0.8: светятся частицы, Солнце и сияние, а не освещённые модели
  const setSize = bloom.setSize.bind(bloom);
  let div = 2; // bloom в половинном разрешении, на слабом железе — в четверть
  bloom.setSize = (w, h) => setSize(Math.max(1, Math.round(w / div)), Math.max(1, Math.round(h / div)));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  return {
    composer, bloom,
    setSize(w, h) { composer.setSize(w, h); },
    /** Качество свечения: 0 — выкл, 1 — четверть разрешения, 2 — половина. */
    setBloomLevel(level) {
      bloom.enabled = level > 0;
      div = level >= 2 ? 2 : 4;
    },
    render() { composer.render(); },
  };
}
