import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MainContext } from '/src/main/MainContext.jsx';
import MainCommentsSheet from '/src/main/feed/MainCommentsSheet.jsx';
import ShareSheetModal from '/src/main/components/ShareSheetModal.jsx';
let root,host;
export function cleanup(){root?.unmount();root=null;host?.remove();host=null;}
function start(){cleanup();host=document.createElement('div');document.querySelector('.main-shell-root').append(host);root=createRoot(host);}
export function comments(recipe){
 start();
 const packet={packetId:'isolated-fb3',content:{contentId:'fixture-work',verseType:recipe},verse:{verseId:20,recipeKey:recipe,verseName:'Isolated Verse',verseKey:recipe},payload:{extra:{feedPresentation:{recipeKey:recipe}}}};
 function Fixture(){const [open,setOpen]=useState(true);return <MainContext.Provider value={{user:{id:1001}}}><MainCommentsSheet packet={packet} open={open} onClose={()=>setOpen(false)}/></MainContext.Provider>;}
 root.render(<Fixture/>);
}
export function share(){
 start();
 const target={type:'verse-post',id:'fixture-work',title:'Isolated work',internalOnly:true,internalShare:{contentId:'fixture-work',contentType:'verse_post'}};
 function Fixture(){const [open,setOpen]=useState(true);return <ShareSheetModal open={open} target={target} onClose={()=>setOpen(false)}/>;}
 root.render(<Fixture/>);
}
