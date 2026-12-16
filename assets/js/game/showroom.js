// A separate camera layer shares the selected car with the road scene.
// The lighting and platform stay fixed even when the player parks beside a wall.
import * as THREE from 'three';
import { canvasTex } from './toon.js';

export const SHOWROOM = 1;

export function makeShowroom() {
  const room = new THREE.Group();
  const key = new THREE.DirectionalLight(0xfff5ee, 2.4);
  key.position.set(3, 5, 5);
  const target = new THREE.Object3D();
  key.target = target;
  room.add(key, target, new THREE.HemisphereLight(0xffffff, 0xc2c5ef, 1.8));

  const wall = canvasTex(2048, 512, (c, w, h) => {
    c.fillStyle = '#111116'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#26262c';
    for (let y = 0; y < h; y += 8) {
      for (let x = 0; x < w; x += 8) c.fillRect(x, y, 3, 3);
    }
    c.fillStyle = '#ffec17'; c.fillRect(0, 303, w, 14);
    c.fillStyle = '#37373f';
    c.font = 'italic 1000 160px Arial, sans-serif';
    for (let x = 0; x < w; x += 512) {
      c.fillText('FINES', x + 12, 280, 480);
      for (let j = 0; j < 6; j++) {
        const a = x + 20 + j * 24;
        c.beginPath(); c.moveTo(a, 333); c.lineTo(a + 10, 333);
        c.lineTo(a + 2, 351); c.lineTo(a - 8, 351); c.fill();
      }
    }
  });
  wall.wrapS = THREE.RepeatWrapping;
  wall.repeat.x = -2; // The texture faces inward.
  const backdrop = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 12, 80, 1, true),
    new THREE.MeshBasicMaterial({ map: wall, side: THREE.BackSide }));
  backdrop.position.y = 2.5;
  room.add(backdrop);

  const surface = canvasTex(1024, 1024, (c, w, h) => {
    c.translate(w / 2, h / 2);
    c.fillStyle = '#505059'; c.fillRect(-512, -512, w, h);
    for (const [r, color, width] of [[488, '#101014', 40], [465, '#ffec17', 6], [428, '#888894', 2]]) {
      c.strokeStyle = color; c.lineWidth = width;
      c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
    }
    c.fillStyle = '#ffec17';
    for (let i = 0; i < 60; i++) {
      c.rotate(Math.PI / 30);
      if (i % 15 < 7) c.fillRect(-9, 476, 18, 25);
    }
    c.scale(.55, 1);
    const shadow = c.createRadialGradient(0, 0, 170, 0, 0, 393);
    shadow.addColorStop(0, '#050507e0'); shadow.addColorStop(1, '#05050700');
    c.fillStyle = shadow; c.fillRect(-400, -400, 800, 800);
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(28, 80), new THREE.MeshBasicMaterial({ color: 0x212127 }));
  const stand = new THREE.Mesh(new THREE.CircleGeometry(3.85, 80), new THREE.MeshBasicMaterial({ map: surface }));
  floor.rotation.x = stand.rotation.x = -Math.PI / 2;
  floor.position.y = -.12;
  room.add(floor, stand);
  room.traverse(obj => obj.layers.set(SHOWROOM));
  return room;
}
