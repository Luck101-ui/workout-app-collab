/* Both title selectors unfold from their large and pinned chevrons. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {chromium} = require('playwright');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'training-dropdown-'));
  const server = spawn('python3', ['-B', 'server.py', '--port', '18982', '--db', path.join(dir, 'qa.db')], {cwd:path.resolve(__dirname,'..')});
  let browser;
  try {
    await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Fixture server exited'); })]);
    browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const context = await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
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
    // Pause the real entrance so a fast browser cannot skip the first frame.
    await page.evaluate(() => {
      const animate = Element.prototype.animate;
      Element.prototype.animate = function(...args) {
        const animation = animate.apply(this,args);
        if (this.matches('.title-view-menu')) animation.pause();
        return animation;
      };
    });
    async function open(family, reduced=false) {
      const title = page.locator(`[data-${family}-trigger][tabindex="0"]`);
      const menu = page.locator('.title-view-menu');
      await title.tap();
      await menu.waitFor();
      assert.equal(await title.getAttribute('aria-expanded'),'true');
      const anchor = await title.boundingBox(), arrow = await title.locator('.icon').boundingBox();
      const frames = await menu.evaluate((el,reduced) => {
        const [animation] = el.getAnimations();
        if (reduced) {
          if (animation) throw Error('Unexpected animation with Reduce Motion');
          return [];
        }
        if (!animation) throw Error('Missing dropdown entrance');
        const length = animation.effect.getTiming().duration;
        const frames = [0,length/2,length].map(time => {
          animation.currentTime = time;
          return el.getBoundingClientRect().toJSON();
        });
        animation.finish();
        return frames;
      },reduced);
      const box = await menu.boundingBox(), {width,height} = page.viewportSize();
      assert(Math.abs(box.y-(anchor.y+anchor.height+4))<=1);
      assert(Math.abs(box.x-Math.max(12,Math.min(anchor.x,width-12-box.width)))<=1);
      assert(box.width<=268 && box.y+box.height<=height-11);
      if (frames.length) {
        const [start,middle,end] = frames, pivot = arrow.x+arrow.width/2;
        assert(start.height < end.height*.1 && start.height < middle.height && middle.height < end.height);
        assert(frames.every(r=>Math.abs(r.y-box.y)<=1));
        assert(Math.abs(start.x-(pivot+(end.x-pivot)*start.width/end.width))<=1);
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
    console.log('Both menus passed chevron origin, downward expansion, backdrop, pinned title, view selection, dismissal, focus, reduced motion and offline checks.');
  } finally {
    await browser?.close();
    server.kill();
    fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(error=>{ console.error(error); process.exitCode=1; });
