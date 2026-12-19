// Three.js for the homepage's WebGL pieces (3D hero title, sparkles, about/footer accents).
// Only pages that pass `three` to BaseLayout load this chunk.
//
// script.js was written against three r128. Three changed two defaults since then that
// alter how the same scene looks, so this file restores the r128 behaviour in one place
// instead of retuning every light and material in script.js:
//   - r152 turned on color management and sRGB output. Off again here, with linear
//     output, so hex colors and canvas textures render as they did.
//   - r155 switched to physically based light units. Ambient and directional light
//     intensities need multiplying by PI to give the same brightness as before.
// r133 also moved FontLoader and TextGeometry out of the core build into addons.
import * as THREE_CORE from 'three';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';

THREE_CORE.ColorManagement.enabled = false;

class WebGLRenderer extends THREE_CORE.WebGLRenderer {
    constructor(parameters) {
        super(parameters);
        this.outputColorSpace = THREE_CORE.LinearSRGBColorSpace;
    }
}

class AmbientLight extends THREE_CORE.AmbientLight {
    constructor(color, intensity = 1) {
        super(color, intensity * Math.PI);
    }
}

class DirectionalLight extends THREE_CORE.DirectionalLight {
    constructor(color, intensity = 1) {
        super(color, intensity * Math.PI);
    }
}

window.THREE = {
    ...THREE_CORE,
    WebGLRenderer,
    AmbientLight,
    DirectionalLight,
    FontLoader,
    TextGeometry,
};
