import * as THREE from 'three';
import { canvasTex } from './toon.js';

// A single reusable marker, with the same silhouette as 小橘's hair clip.
export function makeStarMarker() {
  const group = new THREE.Group();
  const map = canvasTex(128, 128, c => {
    c.lineJoin = 'round';
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 34 : 55;
      c.lineTo(64 + r * Math.cos(a), 66 + r * Math.sin(a));
    }
    c.closePath();
    c.lineWidth = 14; c.strokeStyle = '#4b261d'; c.stroke();
    c.lineWidth = 6; c.strokeStyle = '#ff992b'; c.stroke();
    c.fillStyle = '#ffdf37'; c.fill();
    for (const s of [-1, 1]) {
      c.fillStyle = '#4b261d'; c.beginPath(); c.ellipse(64 + s * 13, 61, 4, 7, 0, 0, 7); c.fill();
      c.fillStyle = '#ff916b'; c.beginPath(); c.ellipse(64 + s * 20, 73, 6, 3, 0, 0, 7); c.fill();
    }
    c.lineWidth = 3; c.strokeStyle = '#4b261d'; c.beginPath(); c.arc(64, 69, 5, .1, Math.PI - .1); c.stroke();
  });
  const star = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.55, 2.9, 48), new THREE.MeshBasicMaterial({ color: 0xffdc36 }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = .12;
  const arrow = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, map: canvasTex(256, 256, c => {
      c.lineJoin = c.lineCap = 'round';
      c.beginPath(); c.moveTo(16, 190); c.lineTo(100, 190);
      c.quadraticCurveTo(185, 190, 185, 106); c.lineTo(185, 38);
      c.moveTo(142, 83); c.lineTo(185, 38); c.lineTo(228, 83);
      c.strokeStyle = '#482317'; c.lineWidth = 40; c.stroke();
      c.strokeStyle = '#ffdc37'; c.lineWidth = 26; c.stroke();
    }),
  }));
  arrow.rotation.x = -Math.PI / 2;
  group.add(star, ring, arrow);
  group.visible = false;
  group.update = (tour, time) => {
    group.visible = !!tour.target;
    if (!group.visible) return;
    group.position.set(tour.target.x, 0, tour.target.z);
    arrow.visible = !!tour.corner;
    if (tour.corner) arrow.position.set(tour.corner.x - 2.7 - tour.target.x, .13, tour.corner.z - 3 - tour.target.z);
    const size = Math.min(4, 1.65 + tour.distance * .032);
    star.scale.setScalar(size);
    star.position.y = 1.6 + size * .5 + .18 * Math.sin(time * 3.5);
  };
  return group;
}
