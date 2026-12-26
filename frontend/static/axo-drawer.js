/* A modal drawer keeps the tab bar and the underlying thread inert. */
(() => {
  'use strict';
  let drawer;
  const motion=()=>!window.WorkoutMotion.reduced();
  function open({threads,current,title,control,icon,esc,select,save}) {
    if(drawer || window.WorkoutMotion.tabBusy())return;
    const panel=drawer=document.createElement('dialog');
    panel.className='ask-drawer';
    panel.setAttribute('aria-label','Conversations');
    const iconControl=(kind,symbol,label)=>control(kind,icon(symbol),'','icon',`aria-label="${label}"`);
    panel.innerHTML=`<header>${iconControl('back','back','Back to Axo')}<h2 tabindex="-1" autofocus>Conversations</h2>${iconControl('new','newMessage','New conversation')}</header>
      <label>${icon('search')}<input type="search" placeholder="Search conversations" aria-label="Search conversations"></label>
      <div class="ask-list"></div>`;
    const input=panel.querySelector('input'), list=panel.querySelector('.ask-list');
    function draw(){
      const q=input.value.trim().toLowerCase();
      const filtered=threads.filter(t=>!q||[title(t),t.prompt,t.draft,...(t.past||[]).map(p=>p.question)]
        .some(s=>s?.toLowerCase().includes(q)));
      const group=(label,rows)=>rows.length?`<h3>${label}</h3>`+rows.map(t=>`<div class="ask-line">
        ${control('open',esc(title(t)),t.id,'text',t===current?'aria-current="true"':'')}
        ${control('manage',icon('more'),t.id,'icon',`aria-label="Options for ${esc(title(t))}"`)}</div>`).join(''):'';
      list.innerHTML=group('Pinned',filtered.filter(t=>t.pinned))+group('Conversations',filtered.filter(t=>!t.pinned))||
        `<p class="muted">${q?'No matching conversations':'No conversations yet'}</p>`;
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
      if(!t || closing || panel.querySelector('dialog'))return;
      const rename=mode==='rename',remove=mode==='delete';
      const label=rename?'Rename conversation':remove?'Delete conversation?':'Conversation options';
      const actions=rename?`<input aria-label="Conversation name" maxlength="100" value="${esc(title(t))}">${control('apply','Save')}`:
        remove?`<p>This removes the conversation from this device. Your workouts and plans stay saved.</p>${control('remove','Delete','','danger')}`:
        control('pin',t.pinned?'Unpin':'Pin')+control('rename','Rename')+control('delete','Delete','','danger');
      panel.insertAdjacentHTML('beforeend',window.WorkoutUI.sheet({variant:'quick',nativeDialog:true,
        className:'ask-menu',title:label,body:actions+control('cancel','Cancel')}));
      const menu=panel.querySelector('dialog');
      const name=menu.querySelector('input');
      function done(){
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
        done();
        if(action==='rename'||action==='delete')return manage(t,action);
        if(action==='cancel')return;
        if(action==='pin')t.pinned=!t.pinned;
        if(action==='apply')t.name=name.value.trim();
        if(action==='remove')threads.splice(threads.indexOf(t),1);
        save(action==='remove'?t:null);
        draw();
        (list.querySelector('button')||input).focus({preventScroll:true});
      };
      menu.showModal();
      if(name){
        name.select();
        name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)menu.querySelector('[data-kind=apply]').click();};
      }
      if(motion())menu.animate([{opacity:0,transform:'scale(.96)'},{opacity:1,transform:'none'}],{duration:160});
    }
    const thread=el=>threads.find(t=>t.id===el?.dataset.value);
    panel.onclick=e=>{
      e.stopPropagation();
      if(held){held=false;return;}
      if(e.target===panel && e.clientX>=panel.getBoundingClientRect().right)return close();
      const b=e.target.closest('button');
      if(!b)return;
      if(b.dataset.kind==='manage')manage(thread(b));
      if(b.dataset.kind==='new')close(null);
      if(b.dataset.kind==='back')close();
      if(b.dataset.kind==='open')close(b.dataset.value);
    };
    panel.oncancel=e=>{e.preventDefault();close();};
    panel.oncontextmenu=e=>{
      const b=e.target.closest('[data-kind=open]');
      if(b){e.preventDefault();clearTimeout(hold);manage(thread(b));}
    };
    panel.onpointerdown=e=>{
      held=false;
      if(e.target.closest('input,.ask-menu'))return;
      start={x:e.clientX,y:e.clientY};
      const b=e.target.closest('[data-kind=open]');
      if(b)hold=setTimeout(()=>{held=true;manage(thread(b));},500);
    };
    panel.onpointermove=e=>{
      if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>8)clearTimeout(hold);
    };
    panel.onpointercancel=()=>{clearTimeout(hold);start=null;};
    panel.onpointerup=e=>{
      clearTimeout(hold);
      if(start && start.x-e.clientX>52 && start.x-e.clientX>Math.abs(e.clientY-start.y)*1.4)close();
      start=null;
    };
    input.oninput=draw;
    draw();
    document.body.append(panel);
    panel.showModal();
    slide(false);
  }
  window.WorkoutAxoDrawer={open};
})();
