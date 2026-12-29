/* Both title selectors unfold from their large and pinned chevrons. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {chromium} = require('playwright');
const {PNG} = require('pngjs');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'training-dropdown-'));
  const server = spawn('python3', ['-B', 'server.py', '--port', '18982', '--db', path.join(dir, 'qa.db')], {cwd:path.resolve(__dirname,'..')});
  let browser;
  try {
    await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Fixture server exited'); })]);
    browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const context = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:3});
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      if (!localStorage.getItem('workout.settings')) localStorage.setItem('workout.settings',JSON.stringify({
        navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,templates:true,coreAnalytics:true,
        anatomy:true,anatomyBackgroundLoad:false,theme:'graphite',scheme:'dark',motion:'system'
      }));
    });
    await page.goto('http://127.0.0.1:18982');
    await page.waitForFunction(() => WorkoutStore.getState().initialized && navigator.serviceWorker.controller);
    // Observe normal taps across paints, including hit testing through the moving clip.
    await page.evaluate(() => {
      document.addEventListener('click',event=>{
        if(!event.target.closest('[data-training-trigger],[data-exercises-trigger]'))return;
        window.titleMenuPaints=new Promise(resolve=>{
          const frames=[],deadline=performance.now()+1100;
          function sample(){
            const card=document.querySelector('.title-view-menu');
            if(card){
              const box=card.getBoundingClientRect(),rows=Array.from(card.querySelectorAll('.training-view-option'));
              const visible=rows.map(row=>{
                const r=row.getBoundingClientRect();
                return card.contains(document.elementFromPoint(box.x+box.width/2,r.y+r.height/2));
              });
              frames.push({box:box.toJSON(),visible,clipped:getComputedStyle(card).clipPath!=='none',labelHeight:rows[0].querySelector('span').getBoundingClientRect().height});
              if(!frames.at(-1).clipped&&frames.length>1)return resolve(frames);
            }
            if(performance.now()>deadline)return resolve(frames);
            requestAnimationFrame(sample);
          }
          requestAnimationFrame(sample);
        });
      },true);
    });
    async function open(family, reduced=false) {
      const title = page.locator(`[data-${family}-trigger][tabindex="0"]`);
      const menu = page.locator('.title-view-menu');
      const capture = async () => PNG.sync.read(await title.screenshot({timeout:5000}));
      const parts = await title.evaluate(el=>Array.from(el.children,child=>{
        const r=child.getBoundingClientRect(),a=el.getBoundingClientRect();
        return {x:r.x-a.x,y:r.y-a.y,w:r.width,h:r.height,color:getComputedStyle(child).color.match(/[0-9.]+/g).slice(0,3).map(Number)};
      }));
      const before=await capture();
      await title.tap();
      await menu.waitFor();
      const frames=await page.evaluate(()=>window.titleMenuPaints);
      assert.equal(await title.getAttribute('aria-expanded'),'true');
      const anchor=await title.boundingBox(),box=await menu.boundingBox(),{width,height}=page.viewportSize();
      assert(Math.abs(box.y-(anchor.y+anchor.height+4))<=1);
      assert(Math.abs(box.x-Math.max(12,Math.min(anchor.x,width-12-box.width)))<=1);
      assert(box.width<=268 && box.y+box.height<=height-11);
      assert(frames.length>=2);
      for(const f of frames){
        assert(Math.abs(f.box.y-box.y)<1 && Math.abs(f.box.width-box.width)<1);
        assert(Math.abs(f.labelHeight-frames.at(-1).labelHeight)<1);
        assert(!f.visible.join(',').includes('false,true'),JSON.stringify(f));
      }
      if(reduced)assert(frames.every(f=>!f.clipped));
      else assert(frames.some(f=>f.clipped&&f.visible[0]&&!f.visible[1]),'First row should appear before the second');
      assert.equal(frames.at(-1).clipped,false);
      const after=await capture(),scale=before.width/anchor.width;
      // Compare the actual title and chevron ink, including the pinned header.
      for(const part of parts){
        let ink=0,matched=0;
        for(let y=Math.max(0,Math.ceil(part.y*scale));y<Math.min(before.height,(part.y+part.h)*scale);y++){
          for(let x=Math.max(0,Math.ceil(part.x*scale));x<Math.min(before.width,(part.x+part.w)*scale);x++){
            const i=(y*before.width+x)*4;
            if(part.color.every((v,k)=>Math.abs(before.data[i+k]-v)<5)){
              ink++;if(part.color.every((v,k)=>Math.abs(after.data[i+k]-v)<8))matched++;
            }
          }
        }
        assert(ink>3 && matched/ink>.93,JSON.stringify({family,part,ink,matched}));
      }
      assert.equal(await menu.locator('[data-sheet-drag-region],[data-reorder-handle],[data-reorder-list]').count(),0);
      assert.equal(await menu.evaluate(el => {
        const sample = document.createElement('div');
        sample.style.backgroundColor = 'var(--modal-scrim)';
        el.parentElement.append(sample);
        const expected = getComputedStyle(sample).backgroundColor;
        sample.remove();
        return getComputedStyle(el.parentElement).backgroundColor===expected && expected!=='rgba(0, 0, 0, 0)';
      }),true);
      assert.equal(await menu.locator('[aria-current=page]').count(),1);
      return {title,menu};
    }
    for (const family of ['training','exercises']) {
      if (family==='exercises') await page.locator('.bottom-nav [data-tab=exercises]').tap();
      await page.setViewportSize({width:390,height:844});
      await page.evaluate(()=>scrollTo(0,0));
      await page.waitForFunction(f=>document.querySelector(`[data-${f}-trigger=large]`)?.tabIndex===0,family);
      const {title,menu} = await open(family);
      const [initial,other] = family==='training' ? ['dashboard','templates'] : ['library','collections'];
      assert.equal(await menu.locator('[aria-current=page]').getAttribute('data-view'),initial);
      await page.touchscreen.tap(3,3);
      await menu.waitFor({state:'detached'});
      assert.equal(await title.getAttribute('aria-expanded'),'false');
      assert(await title.evaluate(el=>el===document.activeElement));
      await open(family);
      await menu.locator(`[data-view="${other}"]`).tap();
      await menu.waitFor({state:'detached'});
      await context.setOffline(true);
      await page.emulateMedia({reducedMotion:'reduce'});
      await open(family,true);
      assert.equal(await menu.locator('[aria-current=page]').getAttribute('data-view'),other);
      await menu.locator(`[data-view="${initial}"]`).tap();
      await menu.waitFor({state:'detached'});
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.setViewportSize({width:320,height:360});
      await page.evaluate(()=>{ WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:'light',textSize:135}); scrollTo(0,300); });
      await page.waitForFunction(f=>document.querySelector(`[data-${f}-trigger=compact]`)?.tabIndex===0,family);
      await open(family);
      await page.keyboard.press('Escape');
      await menu.waitFor({state:'detached'});
      assert(await title.evaluate(el=>el===document.activeElement));
    }
    assert.deepEqual(errors,[]);
    console.log('Both title menus passed real-time row reveal, title and arrow pixel checks, shared scrim, pinned headers, offline switching, dismissal, focus and reduced motion.');
  } finally {
    await browser?.close();
    server.kill();
    fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(error=>{ console.error(error); process.exitCode=1; });
