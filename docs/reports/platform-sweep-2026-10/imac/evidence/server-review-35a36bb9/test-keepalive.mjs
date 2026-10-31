import { after } from "node:test";
const keep=setInterval(()=>{},1000);
after(()=>clearInterval(keep));
