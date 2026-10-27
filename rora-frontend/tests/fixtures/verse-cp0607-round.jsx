// Isolated proof entry; never imported by the product entry.
import '../../src/mobile/mobileExperience.css';
if (new URLSearchParams(location.search).get('family') === 'cp05') void import('./verse-cp05-family.jsx');
else void import('./verse-cp0607-family.jsx');
