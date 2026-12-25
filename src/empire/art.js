// Small original SVGs for the tycoon UI.
import { ITEM_SVG } from '../ui/icons.js';
import { PRODUCTS, CREW } from './data.js';

const hex = n => `#${n.toString(16).padStart(6, '0')}`;
export const productIcon = id => ITEM_SVG[PRODUCTS[id].form](hex(PRODUCTS[id].color), hex(PRODUCTS[id].dark));

const svg = inner => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
export const SPOON = svg('<ellipse cx="8" cy="8" rx="3.6" ry="4.6" transform="rotate(-45 8 8)" fill="#f0c04a" stroke="#8d6414"/><path d="M10.8 10.8L20 20" stroke="#8d6414" stroke-width="2.6"/>');
export const STAR = svg('<path d="M12 3.4l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="#f0c04a" stroke="#8d6414"/>');
export const TABS = {
  lines: svg('<path d="M4 7h5v10H4zM15 7h5v10h-5zM9 12h6"/><path d="M12.6 9.8L15 12l-2.4 2.2"/>'),
  boosts: svg('<path d="M12 19V5M6 11l6-6 6 6"/><path d="M7 20h10"/>'),
  crew: svg('<path d="M7.5 12.5h9V19h-9z"/><path d="M8 12.5A3.6 3.6 0 018 5.6a4.4 4.4 0 018 0 3.6 3.6 0 010 6.9"/><path d="M7.5 16h9"/>'),
  deals: svg('<path d="M6 3.8h12v16.4H6z"/><path d="M9 8h6M9 11.6h6"/><path d="M9 15.6l1.6 1.6 3.4-3.4"/>'),
  empire: svg('<path d="M4 20V10l5-3v13M9 20V5l7 3v12M16 20v-8l4 2v6M3 20h18"/>'),
};
export const PLUS = svg('<path d="M12 5v14M5 12h14"/>');
export const SUPPORT_ICON = {
  greenhouse: svg('<path d="M4 20V10l8-5 8 5v10zM4 12h16M12 5v15"/>'),
  toolshed: svg('<circle cx="12" cy="12" r="3.4"/><path d="M12 4v3M12 17v3M4 12h3M17 12h3M6.4 6.4l2 2M15.6 15.6l2 2M17.6 6.4l-2 2M8.4 15.6l-2 2"/>'),
  plaza: svg('<path d="M4 18c2.6 2 13.4 2 16 0M7 16V9M17 16V9M12 16V6"/><path d="M9 6.4C9.6 4.6 14.4 4.6 15 6.4"/>'),
  billboard: svg('<rect x="4" y="5" width="16" height="9" rx="1.6"/><path d="M8 14v6M16 14v6M8 9.6h8"/>'),
};

const COAT = { mole: ['#6c5a63', '#a08d96'], rabbit: ['#f1e5d8', '#f0b3a5'], bear: ['#9a6b45', '#d0a57c'], fox: ['#e08643', '#fbe5cf'], cat: ['#9aa3ad', '#dde2e7'], dog: ['#cfa36c', '#f0dcbd'], bird: ['#6fa8d6', '#f2a33a'], frog: ['#7fb554', '#c4e3a0'], mouse: ['#b9aeb4', '#ecdfe3'] };
export function face(id) {
  const a = CREW[id].animal;
  const [coat, light] = COAT[a];
  const line = 'stroke="#33282a" stroke-width="1.2"';
  const ears = {
    rabbit: `<path d="M13 15c-3-9-1-13 1-13s4 5 3 12M27 15c3-9 1-13-1-13s-4 5-3 12" fill="${coat}" ${line}/>`,
    fox: `<path d="M9 18L9 6l9 7M31 18L31 6l-9 7" fill="${coat}" ${line}/>`, cat: `<path d="M9 18L10 7l8 6M31 18L30 7l-8 6" fill="${coat}" ${line}/>`,
    dog: `<path d="M10 14c-6 0-6 12-2 13M30 14c6 0 6 12 2 13" fill="${coat}" ${line}/>`, frog: `<circle cx="13" cy="11" r="5" fill="${coat}" ${line}/><circle cx="27" cy="11" r="5" fill="${coat}" ${line}/>`,
    bird: `<path d="M20 11c-2-4-1-7 1-8 0 3 2 4 1 8" fill="${coat}" ${line}/>`, mouse: `<circle cx="10" cy="12" r="6" fill="${coat}" ${line}/><circle cx="30" cy="12" r="6" fill="${coat}" ${line}/>`,
    bear: `<circle cx="11" cy="12" r="4" fill="${coat}" ${line}/><circle cx="29" cy="12" r="4" fill="${coat}" ${line}/>`, mole: '',
  }[a];
  const nose = a === 'bird' ? `<path d="M16 25h8l-4 6z" fill="${light}" ${line}/>` : `<ellipse cx="20" cy="28" rx="6.4" ry="4.8" fill="${light}"/><ellipse cx="20" cy="25.6" rx="2.2" ry="1.6" fill="#33282a"/><path d="M20 27v2M17.6 30.4c1.4.9 3.4.9 4.8 0" ${line} fill="none"/>`;
  return `<svg viewBox="0 0 40 40" aria-hidden="true">${ears}<circle cx="20" cy="23" r="12.4" fill="${coat}" ${line}/>${nose}<circle cx="14.6" cy="21" r="1.7" fill="#33282a"/><circle cx="25.4" cy="21" r="1.7" fill="#33282a"/></svg>`;
}
