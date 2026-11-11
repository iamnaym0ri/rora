import { MAIN_TABLET_MEDIA_QUERY } from '../main/utils/tabletMedia.js';
import './desktop.css';

const phone = window.matchMedia('(max-width: 599.98px)');
const tablet = window.matchMedia(MAIN_TABLET_MEDIA_QUERY);
const sync = () => document.documentElement.toggleAttribute('data-rora-desktop', !phone.matches && !tablet.matches);
sync();
phone.addEventListener('change', sync);
tablet.addEventListener('change', sync);
if (import.meta.hot) import.meta.hot.dispose(() => {
  phone.removeEventListener('change', sync);
  tablet.removeEventListener('change', sync);
  document.documentElement.removeAttribute('data-rora-desktop');
});
