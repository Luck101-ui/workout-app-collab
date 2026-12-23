import { Resvg } from '@resvg/resvg-js';
import { readFile,writeFile } from 'node:fs/promises';
// Rasterise the repository's existing vector mark for Apple's asset sizes.
const icon=await readFile('static/icon.svg','utf8');
const render=(svg,width)=>new Resvg(svg,{fitTo:{mode:'width',value:width},background:'#222e30'}).render().asPng();
await writeFile('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png',render(icon,1024));
const paths=icon.slice(icon.indexOf('>')+1,icon.lastIndexOf('</svg>'));
const splash=`<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732"><rect width="2732" height="2732" fill="#202020"/><svg x="1174" y="1174" width="384" height="384" viewBox="0 0 512 512">${paths}</svg></svg>`;
for(const name of ['splash-2732x2732.png','splash-2732x2732-1.png','splash-2732x2732-2.png'])await writeFile('ios/App/App/Assets.xcassets/Splash.imageset/'+name,render(splash,2732));
