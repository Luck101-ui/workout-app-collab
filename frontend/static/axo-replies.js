/* Reveal only the new reply. The conversation model always owns complete text. */
(() => {
  'use strict';
  const playing=new WeakMap();
  const finish=surface=>playing.get(surface)?.();

  function write(surface,blocks,after=[],choices=[]){
    finish(surface);
    if(!blocks.length)return;
    const dialog=surface.closest('dialog');
    const scroll=dialog
      ? (dialog.classList.contains('axo-dialogue')?dialog.querySelector('.element-help-copy'):dialog)
      : document.scrollingElement;
    const footer=surface.closest('.ask-screen')?.querySelector('.ask-footer');
    let follow=true,lastTop=scroll.scrollTop;
    function reveal(block){
      const top=scroll.scrollTop;
      if(top<lastTop-3)follow=false;
      lastTop=top;
      if(!follow)return;
      const limit=dialog?scroll.getBoundingClientRect().bottom:
        Math.min(footer?.getBoundingClientRect().top??innerHeight,
          window.visualViewport?visualViewport.offsetTop+visualViewport.height:innerHeight);
      const offset=block.getBoundingClientRect().bottom-limit+12;
      if(offset>0)scroll.scrollTop+=Math.ceil(offset);
      lastTop=scroll.scrollTop;
    }
    if(window.WorkoutMotion.reduced()){
      reveal(blocks.at(-1));
      return;
    }
    const segments=[];
    for(const block of blocks){
      const walker=document.createTreeWalker(block,NodeFilter.SHOW_TEXT);
      while(walker.nextNode()){
        const node=walker.currentNode;
        if(node.length)segments.push({node,text:node.data,block});
      }
    }
    if(!segments.length)return;
    const controls=after.filter(el=>el&&!el.hidden);
    // Busy groups announce a completed reply instead of every partial word.
    surface.setAttribute('aria-busy','true');
    controls.forEach(el=>el.hidden=true);
    segments.forEach(s=>s.node.data='');
    blocks.forEach(el=>el.hidden=true);
    // Collapsing the previous choices and the full reply can clamp scrollTop.
    // Measure that layout before detecting a reader scrolling back.
    lastTop=scroll.scrollTop;
    let index=0,offset=0,frame=0,total=0;
    const started=performance.now();
    const length=segments.reduce((n,s)=>n+s.text.length,0);
    // Short messages read naturally; long explanations finish within six seconds.
    const rate=Math.max(0.084,length/6000);
    function end(){
      cancelAnimationFrame(frame);
      segments.forEach(s=>{if(s.node.data!==s.text)s.node.data=s.text;});
      blocks.forEach(el=>el.hidden=false);
      controls.forEach(el=>el.hidden=false);
      surface.removeAttribute('aria-busy');
      playing.delete(surface);
    }
    function tick(now){
      if(!surface.isConnected||dialog&&!dialog.open||document.hidden||window.WorkoutMotion.reduced()){end();return;}
      let budget=Math.min(length,1+Math.floor((now-started)*rate))-total;
      let last;
      while(budget>0 && index<segments.length){
        const part=segments[index];
        let count=Math.min(budget,part.text.length-offset);
        // Keep paired UTF-16 code units in the same painted frame.
        if(/[\uD800-\uDBFF]/.test(part.text[offset+count-1]) && offset+count<part.text.length)count++;
        part.block.hidden=false;
        part.node.appendData(part.text.slice(offset,offset+count));
        offset+=count;budget-=count;total+=count;last=part.block;
        if(offset===part.text.length){index++;offset=0;}
      }
      if(last)reveal(last);
      if(index===segments.length){
        end();
        if(choices.length){
          window.WorkoutMotion.revealChoices(choices);
          reveal(choices[0]);
        }
        return;
      }
      frame=requestAnimationFrame(tick);
    }
    playing.set(surface,end);
    tick(started);
  }
  window.WorkoutAxoReplies={write,finish};
})();
