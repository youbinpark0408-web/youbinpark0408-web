import { useEffect, useMemo } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { createFacadeMaterial, createShapeGeometry, isAngular, type Shape } from './facade';
import type { Piece } from './layout';

const SHAPES: Shape[] = ['box', 'cyl', 'taper', 'hex', 'twist', 'crown'];
const geometryCache = new Map<Shape, THREE.BufferGeometry>();
const materialCache = new Map<boolean, THREE.MeshStandardMaterial>();
const geo = (s: Shape) => geometryCache.get(s) ?? geometryCache.set(s, createShapeGeometry(s)).get(s)!;
const mat = (a: boolean) => materialCache.get(a) ?? materialCache.set(a, createFacadeMaterial(a)).get(a)!;

function Layer({ shape, items, onPick }: { shape: Shape; items: Piece[]; onPick?: (p: Piece) => void }) {
  const mesh = useMemo(() => {
    const g = geo(shape).clone();
    const info = new Float32Array(items.length * 4);
    items.forEach((p, i) => info.set([p.seed, p.lit, p.style, p.accent], i * 4));
    g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4));
    const m = new THREE.InstancedMesh(g, mat(isAngular(shape)), items.length);
    const o = new THREE.Object3D();
    items.forEach((p, i) => {
      o.position.set(p.x, p.y, p.z);
      o.rotation.set(0, p.rot, 0);
      o.scale.set(p.w, p.h, p.d);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.castShadow = false;
    m.receiveShadow = false;
    return m;
  }, [shape, items]);

  useEffect(() => () => mesh.geometry.dispose(), [mesh]);

  const pickable = onPick && items.some((p) => p.ref);
  return (
    <primitive
      object={mesh}
      onClick={
        pickable
          ? (e: ThreeEvent<MouseEvent>) => {
              const p = e.instanceId != null ? items[e.instanceId] : undefined;
              if (p?.ref) {
                e.stopPropagation();
                onPick!(p);
              }
            }
          : undefined
      }
      onPointerMove={
        pickable
          ? (e: ThreeEvent<PointerEvent>) => {
              const p = e.instanceId != null ? items[e.instanceId] : undefined;
              document.body.style.cursor = p?.ref ? 'pointer' : '';
            }
          : undefined
      }
      onPointerOut={pickable ? () => (document.body.style.cursor = '') : undefined}
    />
  );
}

/** Renders a list of pieces as one InstancedMesh per shape (4 draw calls total). */
export function Buildings({ pieces, onPick }: { pieces: Piece[]; onPick?: (p: Piece) => void }) {
  const groups = useMemo(() => SHAPES.map((s) => [s, pieces.filter((p) => p.shape === s)] as const).filter(([, l]) => l.length), [pieces]);
  return (
    <group>
      {groups.map(([s, items]) => (
        <Layer key={s} shape={s} items={items} onPick={onPick} />
      ))}
    </group>
  );
}
