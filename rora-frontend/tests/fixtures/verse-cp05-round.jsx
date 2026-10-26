// Isolated proof entry only; never imported by the product entry.
if (new URLSearchParams(location.search).get('family') === 'cp04') await import('./verse-cp04-family.jsx');
else await import('./verse-cp05-family.jsx');
