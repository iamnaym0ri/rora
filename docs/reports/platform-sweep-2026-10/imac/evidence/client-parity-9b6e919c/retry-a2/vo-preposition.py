from phone import *
tap("[...document.querySelectorAll('p')].find(e=>e.textContent.includes('Verse one-to-one direct messages'))",False)
shot('voiceover-positioned');print(read("const p=[...document.querySelectorAll('p')].find(e=>e.textContent.includes('Verse one-to-one direct messages'));return p.getBoundingClientRect().toJSON();"))
