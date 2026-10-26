// Isolated proof entry only; never imported by the product entry.
import '../../src/mobile/mobileExperience.css';
if (new URLSearchParams(location.search).get('family') === 'cp04') void import('./verse-cp04-family.jsx');
else void import('./verse-cp05-family.jsx');
