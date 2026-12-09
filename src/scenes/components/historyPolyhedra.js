/**
 * Distinct 3D scene polyhedra factory for HistoryScene (P10.7)
 */

import * as THREE from 'three';

export function createScenePolyhedron(sceneName) {
  switch (sceneName) {
    case 'Home':
      return new THREE.TetrahedronGeometry(0.32, 0);
    case 'About':
      return new THREE.SphereGeometry(0.28, 16, 14);
    case 'Contact':
      return new THREE.ConeGeometry(0.28, 0.36, 12);
    case 'Visitors':
      return new THREE.DodecahedronGeometry(0.28, 0);
    case 'Structures':
      return new THREE.DodecahedronGeometry(0.3, 0);
    case 'DataAIHub':
      return new THREE.OctahedronGeometry(0.3, 1);
    case 'DataAIGroup':
      return new THREE.IcosahedronGeometry(0.28, 0);
    case 'DataAITopic':
      return new THREE.TorusKnotGeometry(0.19, 0.055, 48, 8, 2, 3);
    case 'Games':
      return new THREE.IcosahedronGeometry(0.3, 0);
    case 'PuzzleHub':
      return new THREE.OctahedronGeometry(0.29, 0);
    case 'AchievementsHall':
      return new THREE.TorusKnotGeometry(0.2, 0.055, 48, 8, 3, 2);
    case 'Hypergraphs':
      return new THREE.SphereGeometry(0.28, 18, 18);
    case 'SoundProof':
      return new THREE.CylinderGeometry(0.22, 0.22, 0.42, 8);
    case 'HypergraphOps':
      return new THREE.OctahedronGeometry(0.3, 0);
    case 'Favorites':
      return new THREE.IcosahedronGeometry(0.3, 1);
    case 'RelationCube':
      return new THREE.BoxGeometry(0.4, 0.4, 0.4);
    case 'PropertyGallery':
      return new THREE.TorusGeometry(0.24, 0.08, 8, 16);
    case 'SiteAtlas':
      return new THREE.IcosahedronGeometry(0.29, 0);
    case 'Conjectures':
      return new THREE.OctahedronGeometry(0.28, 0);
    case 'VisualProofs':
      return new THREE.CylinderGeometry(0.18, 0.28, 0.4, 6);
    default:
      return new THREE.OctahedronGeometry(0.26, 0);
  }
}
