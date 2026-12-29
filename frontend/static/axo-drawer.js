/* A modal drawer keeps the tab bar and the underlying thread inert. */
(() => {
  'use strict';
  let drawer;
  const motion=()=>!window.WorkoutMotion.reduced();
  function open({getThreads,current,title,control,icon,esc,select,save,remove}) {
    if(drawer || window.WorkoutMotion.tabBusy())return;
    const labels=window.WorkoutManual.navigation.labels;
    const text=key=>esc(labels[key]);
    const panel=drawer=document.createElement('dialog');
    panel.className='ask-drawer';
    panel.setAttribute('aria-label',labels.conversations);
    const iconControl=(kind,symbol,label)=>control(kind,icon(symbol),'','icon',`aria-label="${label}"`);
    const selected=new Set();
    let selecting=false;
    panel.innerHTML=`<header>${iconControl('back','back','Back to Axo')}${control('finish-selection','Cancel')}
      <h2 tabindex="-1" autofocus aria-live="polite">${text('conversations')}</h2>
      ${iconControl('new','newMessage',text('new-chat'))}${control('delete-selected',text('delete-chats'),'','danger')}</header>
      <label>${icon('search')}<input type="search" placeholder="${text('search-chat')}" aria-label="${text('search-chat')}"></label>
      <div class="ask-list"></div>`;
    const input=panel.querySelector('input'), list=panel.querySelector('.ask-list');
    const heading=panel.querySelector('header h2');
    const deleteButton=panel.querySelector('[data-kind=delete-selected]');
    function draw(){
      panel.toggleAttribute('data-selecting',selecting);
      for(const button of panel.querySelectorAll('header [data-action=ask-axo]')){
        const normal=['back','new'].includes(button.dataset.kind);
        button.hidden=normal===selecting;
      }
      heading.textContent=selecting?`${selected.size} selected`:labels.conversations;
      deleteButton.disabled=!selected.size;
      const q=input.value.trim().toLowerCase();
      const filtered=getThreads().filter(t=>!q||[title(t),t.prompt,t.draft,...(t.past||[]).map(p=>p.question),...(t.guideLog||[]).map(p=>p.prompt)]
        .some(s=>s?.toLowerCase().includes(q)));
      const group=(label,rows)=>rows.length?`<h3>${label}</h3>`+rows.map(t=>{
        const name=esc(title(t));
        const buttons=selecting
          ? control('toggle',`<span aria-hidden="true">${selected.has(t.id)?icon('check'):''}</span>${name}`,
              t.id,'text',`aria-pressed="${selected.has(t.id)}"`)
          : control('open',name,t.id,'text',t===current?'aria-current="true"':'')+
            control('manage',icon('more'),t.id,'icon',`aria-label="Options for ${name}"`);
        return `<div class="ask-line">${buttons}</div>`;
      }).join(''):'';
      list.innerHTML=group('Pinned',filtered.filter(t=>t.pinned))+group(text('conversations'),filtered.filter(t=>!t.pinned))||
        `<p class="muted">${q?'No matching conversations':'No conversations yet'}</p>`;
    }
    function toggle(id){
      selecting=true;
      if(selected.has(id))selected.delete(id);
      else selected.add(id);
      draw();
      list.querySelector(`[data-value="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
    }
    function finishSelection(){
      selecting=false;
      selected.clear();
      draw();
      heading.focus({preventScroll:true});
    }
    function slide(out){
      if(!motion())return;
      const animation=panel.animate([{transform:'translateX(-100%)'},{transform:'translateX(0)'}],
        {duration:out?195:270,direction:out?'reverse':'normal',easing:out?'ease-in':'cubic-bezier(.2,.8,.2,1)'});
      return animation.finished.catch(()=>{});
    }
    let closing=false,hold,start,held=false;
    async function close(id){
      if(closing)return;
      closing=true;
      clearTimeout(hold);
      await slide(true);
      panel.close();
      panel.remove();
      drawer=null;
      if(id!==undefined)select(id);
    }
    function manage(t,mode='options'){
      if(closing || panel.querySelector('dialog'))return;
      const ids=mode==='delete-selected'?[...selected]:[t.id];
      const rename=mode==='rename',deleting=mode==='delete'||mode==='delete-selected';
      const label=rename?'Rename conversation':deleting?(ids.length===1?'Delete conversation?':`Delete ${ids.length} conversations?`):'Conversation options';
      const actions=rename?`<input aria-label="Conversation name" maxlength="100" value="${esc(title(t))}">${control('apply',text('rename-save'),'','primary')}`:
        deleting?`<p>${ids.length===1?'This conversation':`These ${ids.length} conversations`} will be removed from this profile on this device.</p>${control('remove','Delete','','danger')}`:
        '<div class="action-list">'+[
          ['select','check',text('select-chats')],['pin','pin',t.pinned?'Unpin':text('pin')],
          ['rename','edit',text('rename')],['delete','trash','Delete']
        ].map(([kind,symbol,text])=>control(kind,icon(symbol)+'<span>'+text+'</span>','','text')).join('')+'</div>';
      panel.insertAdjacentHTML('beforeend',window.WorkoutUI.sheet({variant:'quick',nativeDialog:true,
        className:'ask-menu',headingHidden:mode==='options',title:label,
        body:mode==='options'?actions:actions+control('cancel','Cancel','','secondary')}));
      const menu=panel.querySelector('dialog');
      const name=menu.querySelector('input');
      const anchor=mode==='options'&&list.querySelector(`[data-kind=manage][data-value="${CSS.escape(t.id)}"]`);
      function position(){
        const rect=anchor.getBoundingClientRect(),viewport=window.visualViewport;
        const top=(viewport?.offsetTop||0)+12,bottom=top+(viewport?.height||innerHeight)-24;
        const left=(viewport?.offsetLeft||0)+12,right=left+(viewport?.width||innerWidth)-24;
        menu.style.maxHeight=Math.max(44,bottom-top)+'px';
        const y=rect.bottom+4+menu.offsetHeight<=bottom?rect.bottom+4:rect.top-4-menu.offsetHeight;
        menu.style.top=Math.max(top,Math.min(y,bottom-menu.offsetHeight))+'px';
        menu.style.left=Math.max(left,Math.min(rect.right-menu.offsetWidth,right-menu.offsetWidth))+'px';
      }
      function done(){
        if(anchor){
          window.removeEventListener('resize',position);
          window.visualViewport?.removeEventListener('resize',position);
          window.visualViewport?.removeEventListener('scroll',position);
        }
        menu.close();menu.remove();
      }
      menu.oncancel=e=>{e.preventDefault();done();};
      menu.onclick=e=>{
        e.stopPropagation();
        const action=e.target.closest('button')?.dataset.kind;
        if(!action){
          const rect=menu.getBoundingClientRect();
          if(e.target===menu && (e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom))done();
          return;
        }
        if(action==='apply'&&!name.value.trim()){name.focus();return;}
        if(action==='remove'&&!remove(ids)){
          if(!menu.querySelector('[role=alert]'))menu.querySelector('.sheet-content').insertAdjacentHTML('afterbegin',
            '<p role="alert">Chats could not be deleted. Check device storage or reload to see the latest conversations.</p>');
          return;
        }
        done();
        if(action==='rename'||action==='delete')return manage(t,action);
        if(action==='cancel')return;
        if(action==='select')return toggle(t.id);
        if(action==='remove')return finishSelection();
        if(action==='pin')t.pinned=!t.pinned;
        if(action==='apply')t.name=name.value.trim();
        save();
        draw();
        (list.querySelector('button')||input).focus({preventScroll:true});
      };
      if(anchor)menu.dataset.options='';
      menu.showModal();
      if(anchor){
        position();
        window.addEventListener('resize',position);
        window.visualViewport?.addEventListener('resize',position);
        window.visualViewport?.addEventListener('scroll',position);
      }
      if(deleting)menu.querySelector('[data-kind=cancel]').focus();
      if(name){
        name.select();
        name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)menu.querySelector('[data-kind=apply]').click();};
      }
      if(motion())menu.animate([{opacity:0,transform:'scale(.96)'},{opacity:1,transform:'none'}],{duration:160});
    }
    const thread=el=>getThreads().find(t=>t.id===el?.dataset.value);
    panel.onclick=e=>{
      e.stopPropagation();
      if(held&&e.detail!==0){held=false;return;}
      if(e.target===panel && e.clientX>=panel.getBoundingClientRect().right)return close();
      const b=e.target.closest('button');
      if(!b)return;
      if(b.dataset.kind==='toggle')return toggle(b.dataset.value);
      if(b.dataset.kind==='finish-selection')return finishSelection();
      if(b.dataset.kind==='delete-selected'&&selected.size)return manage(null,'delete-selected');
      if(b.dataset.kind==='manage')manage(thread(b));
      if(b.dataset.kind==='new')close(null);
      if(b.dataset.kind==='back')close();
      if(b.dataset.kind==='open')close(b.dataset.value);
    };
    panel.oncancel=e=>{e.preventDefault();if(selecting)finishSelection();else close();};
    panel.oncontextmenu=e=>{
      const b=e.target.closest('.ask-line button');
      if(!b)return;
      e.preventDefault();
      if(!selecting && !held && !start && e.pointerType!=='touch')manage(thread(b));
    };
    function clearGesture(){clearTimeout(hold);start=null;}
    panel.onpointerdown=e=>{
      if(!e.isPrimary){clearGesture();return;}
      held=false;
      clearGesture();
      if(e.button!==0 || e.target.closest('input,.ask-menu'))return;
      start={id:e.pointerId,x:e.clientX,y:e.clientY};
      const b=e.target.closest('[data-kind=open]');
      if(b)hold=setTimeout(()=>{held=true;toggle(b.dataset.value);},500);
    };
    panel.onpointermove=e=>{
      if(start?.id===e.pointerId && Math.hypot(e.clientX-start.x,e.clientY-start.y)>8)clearTimeout(hold);
    };
    panel.onpointerleave=()=>clearTimeout(hold);
    panel.onpointercancel=clearGesture;
    list.addEventListener('scroll',()=>clearTimeout(hold),{passive:true});
    panel.onpointerup=e=>{
      if(start?.id!==e.pointerId)return;
      const swipe=!held && start.x-e.clientX>52 && start.x-e.clientX>Math.abs(e.clientY-start.y)*1.4;
      clearGesture();
      if(swipe)close();
    };
    input.oninput=draw;
    draw();
    document.body.append(panel);
    panel.showModal();
    slide(false);
  }
  window.WorkoutAxoDrawer={open};
})();
