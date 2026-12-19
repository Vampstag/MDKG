// Libraries every page uses, installed from npm and bundled by Vite (no CDN at runtime).
// The site scripts and the inline scripts in the pages were written against the old CDN
// builds, which defined these as globals, so they are put on window as well.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

Object.assign(window, { gsap, ScrollTrigger, Lenis });
