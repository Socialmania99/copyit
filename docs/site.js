// Hero motion runs separately from navigation, galleries and the clipboard demo.
(() => {
  'use strict';
  const hero = document.querySelector('.index .hero');
  if (!hero) return;
  const sky = hero.querySelector('.sky-keys');
  const toggle = hero.querySelector('#motionToggle');
  const backdrop = hero.querySelector('.sky-track');
  const light = hero.querySelector('.sky-light');
  const sparkles = hero.querySelector('.sparkles');
  const ring = hero.querySelector('.cursor-orbit');
  const demo = hero.querySelector('.demo');
  const keys = Array.from(hero.querySelectorAll('.orbit'), (slot,i) => ({
    slot, art:slot.querySelector('.key'), depth:[41,33,53,46][i]
  }));
  if (!sky || !toggle || !light || !backdrop || !sparkles || !ring || !demo || keys.length!==4) return;
  const on = (el, type, fn) => el.addEventListener(type, fn);
  const storage = 'copyitHeroMotion';
  const system = window.matchMedia('(prefers-reduced-motion: reduce)');
  let choice = null;
  try { choice = localStorage.getItem(storage); } catch (_) {}
  let enabled = false, frame = 0, last = 0, point = null, touchActive = false;
  let x = 0, y = 0, fade = 0, haloX = 0, haloY = 0;
  const clamp = value => Math.min(1,Math.max(-1,value));
  const px = n => n.toFixed(2) + 'px';
  const move = (x,y) => 'translate3d('+px(x)+','+px(y)+',0)';
  const elements = [backdrop,sparkles,light,ring,...keys.map(k=>k.art)];

  function clearMotion() {
    cancelAnimationFrame(frame);
    point = null;
    frame = last = x = y = fade = 0;
    touchActive = false;
    for (const el of elements) {
      for(const prop of ['transform','opacity','--shine','--reflection']) el.style.removeProperty(prop);
    }
    hero.classList.remove('moving');
  }
  function setMode() {
    enabled = choice === 'on' || (choice !== 'off' && !system.matches);
    hero.dataset.motion = enabled ? 'on' : 'off';
    toggle.hidden = false;
    toggle.setAttribute('aria-pressed',String(enabled));
    toggle.querySelector('span').textContent = enabled ? 'Motion on' : 'Motion off';
    toggle.title = enabled ? 'Pause cursor and floating effects' : 'Enable cursor and floating effects';
    if (!enabled) clearMotion();
  }
  on(toggle,'click',() => {
    choice = enabled ? 'off' : 'on';
    try { localStorage.setItem(storage,choice); } catch (_) {}
    setMode();
    if(enabled) {
      const box = toggle.getBoundingClientRect();
      track(box.left+box.width/2,box.top+box.height/2,true);
    }
  });
  if (system.addEventListener) on(system,'change',setMode);
  setMode();

  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function settle() {
    if (!point && !frame && !fade) return;
    point = null;
    schedule();
  }
  // Respond to actual input, including embedded previews and hybrid devices.
  // Never cancel touch events: scrolling, zooming and links stay native.
  function track(clientX,clientY,touch) {
    if (!enabled || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
    point = {clientX,clientY,touch};
    schedule();
  }
  function pointer(e) {
    if (touchActive && e.type === 'mousemove') return;
    if (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents && e.type === 'mousemove') return;
    track(e.clientX,e.clientY,e.pointerType === 'touch');
  }
  on(window,'pointermove',pointer);
  on(window,'mousemove',pointer);
  on(window,'pointerdown',pointer);
  on(window,'pointerup',e => { if (e.pointerType === 'touch') settle(); });
  on(window,'pointercancel',settle);
  function touch(e) {
    if (e.touches.length !== 1) { settle(); return; }
    touchActive = true;
    track(e.touches[0].clientX,e.touches[0].clientY,true);
  }
  function endTouch() { touchActive = false; settle(); }
  on(hero,'touchstart',touch);
  on(hero,'touchmove',touch);
  on(window,'touchend',endTouch);
  on(window,'touchcancel',endTouch);
  on(document.documentElement,'mouseleave',settle);
  on(window,'blur',settle);
  on(window,'resize',clearMotion);
  on(window,'scroll',settle);
  on(document,'visibilitychange',clearMotion);
  on(window,'pagehide',clearMotion);

  function draw(time) {
    frame = 0;
    if (!enabled || !hero.isConnected) return;
    const bounds = hero.getBoundingClientRect();
    const field = sky.getBoundingClientRect();
    const demoTop = demo.getBoundingClientRect().top;
    if (!field.width || !field.height || demoTop <= 0 || bounds.top > innerHeight) {
      if(fade) clearMotion();
      return;
    }
    if (point && (point.clientY < bounds.top || point.clientY > bounds.bottom)) point = null;
    if (!point && !fade) return;
    const boxes = keys.map(k => k.slot.getBoundingClientRect());
    const viewportWidth = document.documentElement.clientWidth;
    const dt = last ? Math.max(1,time-last) : 18;
    last = time;
    const speed = 1-Math.exp(-dt/(point ? 66 : 104));
    const tx = point ? clamp((point.clientX-field.left)*2/field.width-1) : 0;
    const ty = point ? clamp((point.clientY-field.top)*2/field.height-1) : 0;
    const target = point ? 1 : 0;
    if (point) {
      const ease = fade ? 1-Math.exp(-dt/46) : 1;
      haloX += (point.clientX-bounds.left-haloX)*ease;
      haloY += (point.clientY-bounds.top-haloY)*ease;
    }
    x += (tx-x)*speed;
    y += (ty-y)*speed;
    fade += (target-fade)*speed;
    const done = Math.max(Math.abs(tx-x),Math.abs(ty-y),Math.abs(target-fade)) < .001 &&
      (!point || Math.hypot(point.clientX-bounds.left-haloX,point.clientY-bounds.top-haloY) < .2);
    if (done && !point) { clearMotion(); return; }
    if (done) { x=tx; y=ty; fade=target; last=0; }
    const narrow = field.width <= 700;
    const range = Math.min(1,field.width/1230);
    const depth = narrow ? Math.min(.23,field.width/2350) : range;
    const centerX = field.left+field.width*(x+1)*.5;
    const centerY = field.top+field.height*(y+1)*.5;
    hero.classList.add('moving');
    backdrop.style.transform = move(-x*27*range,-y*17*range);
    sparkles.style.transform = move(x*23*depth,y*16*depth);
    light.style.opacity = fade.toFixed(3);
    light.style.transform = move(haloX,haloY)+' translate(-50%,-50%)';
    ring.style.transform = move(haloX,haloY)+' translate(-50%,-50%)';
    ring.style.opacity = point && !point.touch && point.clientY > field.top-20 && point.clientY < demoTop ? '1' : '0';
    keys.forEach(({art,depth:amount},i) => {
      const box = boxes[i];
      if (!box.width) return;
      const rx = (centerX-box.left)/box.width-.5;
      const ry = (centerY-box.top)/box.height-.5;
      const near = Math.max(0,1-Math.hypot(rx,ry)/2.05)*fade;
      const lift = 1+near*(narrow ? .11 : .17);
      // Leave room for the rotation and scale at either edge of small screens.
      const dxMin = Math.min(0,box.width*.11-box.left);
      const dxMax = Math.max(0,viewportWidth-box.right-box.width*.11);
      const dx = Math.max(dxMin,Math.min(dxMax,(x*amount+clamp(rx)*near*12)*depth));
      const dy = (y*amount*.74+clamp(ry)*near*13)*depth;
      const tiltX = -y*10-clamp(ry)*near*25;
      const tiltY = x*14+clamp(rx)*near*26;
      art.style.transform = move(dx,dy)+' perspective(620px) rotateX('+tiltX.toFixed(1)+'deg) rotateY('+
        tiltY.toFixed(1)+'deg) rotateZ('+(x*(i%2 ? -6 : 6)).toFixed(1)+'deg) scale('+lift.toFixed(3)+')';
      art.style.setProperty('--shine',(near*.61).toFixed(3));
      art.style.setProperty('--reflection',(50-clamp(rx)*45).toFixed(1)+'%');
    });
    if (!done) schedule();
  }

  for (const button of hero.querySelectorAll('.intro .btn')) {
    on(button,'mousemove',e => {
      if (!enabled) return;
      const box = button.getBoundingClientRect();
      button.style.setProperty('--bx',px(e.clientX-box.left));
      button.style.setProperty('--by',px(e.clientY-box.top));
    });
  }
})();

(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const all = (s, root = document) => Array.from(root.querySelectorAll(s));
  const on = (el, type, fn) => el.addEventListener(type, fn);
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const preference = matchMedia('(prefers-color-scheme: dark)');
  const themeButton = $('#themeBtn');
  let useSystem = true;
  try { useSystem = !['light','dark'].includes(localStorage.getItem('copyitSiteTheme')); } catch {}
  function theme(value) {
    const dark = value === 'dark';
    root.dataset.theme = value;
    const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
    themeButton.title = label;
    themeButton.setAttribute('aria-label', label);
    $('meta[name="theme-color"]').content = dark ? '#0a0c14' : '#ffffff';
    all('img[data-dark]').forEach(img => {
      img.dataset.light ||= img.getAttribute('src');
      img.src = dark ? img.dataset.dark : img.dataset.light;
    });
  }
  theme(root.dataset.theme || (preference.matches ? 'dark' : 'light'));
  on(preference, 'change', e => { if (useSystem) theme(e.matches ? 'dark' : 'light'); });
  on(themeButton, 'click', () => {
    useSystem = false;
    const value = root.dataset.theme === 'dark' ? 'light' : 'dark';
    const apply = () => {
      theme(value);
      try { localStorage.setItem('copyitSiteTheme', value); } catch {}
    };
    if (!document.startViewTransition || reduced.matches || document.visibilityState === 'hidden') {
      apply();
      return;
    }
    const box = themeButton.getBoundingClientRect();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    const radius = Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
    root.style.setProperty('--theme-x', x+'px');
    root.style.setProperty('--theme-y', y+'px');
    root.style.setProperty('--theme-radius',radius+'px');
    document.startViewTransition(apply).ready.catch(()=>{});
  });

  const menu = $('#nav'), toggle = $('#toggle'), platforms = $('.platforms');
  function showMenu(open) {
    toggle.setAttribute('aria-expanded',String(open));
    menu.classList.toggle('visible',open);
    if (!open) platforms.open = false;
  }
  on(toggle,'click',() => showMenu(!menu.classList.contains('visible')));
  on(document,'click',e => {
    if (!platforms.contains(e.target)) platforms.open = false;
    if (e.target.closest('a') || !e.target.closest('.top')) showMenu(false);
  });
  on(document,'keydown',e => {
    if(e.key !== 'Escape') return;
    if (platforms.open) { platforms.open = false; $('summary',platforms).focus(); }
    else if (menu.classList.contains('visible')) { showMenu(false); toggle.focus(); }
  });
  on(document,'focusin',e => {
    if (!platforms.contains(e.target)) platforms.open = false;
    if (!e.target.closest('.top')) showMenu(false);
  });
  on($('#goUp'),'click',e => {
    e.preventDefault();
    window.scrollTo({top:0});
    $('.brand').focus({preventScroll:true});
    if (location.hash) history.replaceState(null,'',location.href.split('#')[0]);
  });

  let toastTimer;
  function notify(message) {
    clearTimeout(toastTimer);
    $('#toast').textContent = message;
    toastTimer = setTimeout(() => { $('#toast').textContent = ''; },2500);
  }
  async function copyValue(value,label) {
    try {
      await navigator.clipboard.writeText(value);
      notify(label + ' copied');
    } catch {
      window.prompt('Copy this ' + label.toLowerCase() + ' manually',value);
    }
  }
  all('[data-copy]').forEach(btn => on(btn,'click',() => copyValue(btn.dataset.copy,btn.textContent.trim().replace('Copy ','')+' address')));

  // The preview has no connection to the extension or the real clipboard history.
  if ($('#clips')) {
    const icons = {"text": "<svg class=\"ico text\" aria-hidden=\"true\" viewBox=\"0 0 24 24\"><path d=\"M4 8V5h16v3m-8-3v14m-4 0h8\"/></svg>", "link": "<svg class=\"ico link\" aria-hidden=\"true\" viewBox=\"0 0 24 24\"><path d=\"M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2\"/></svg>", "code": "<svg class=\"ico code\" aria-hidden=\"true\" viewBox=\"0 0 24 24\"><path d=\"m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16\"/></svg>", "copy": "<svg class=\"ico copy\" aria-hidden=\"true\" viewBox=\"0 0 24 24\"><path d=\"M11 9h9q1 0 1 1v10q0 1-1 1H10q-1 0-1-1V10q0-1 2-1ZM15 6V4q0-1-1-1H4q-1 0-1 1v10q0 1 1 1h2\"/></svg>", "star": "<svg class=\"ico star\" aria-hidden=\"true\" viewBox=\"0 0 24 24\"><path d=\"m12 3 3 6 6 .8-4.5 4.6 1 6.4-5.5-3-5.5 3 1-6.4L3 9.8 9 9z\"/></svg>", "pin": "<svg class=\"ico pin\" aria-hidden=\"true\" viewBox=\"0 0 24 24\"><path d=\"m14 3 7 7-2 1-4 4-1 5-10-10 5-1 4-4zM9 15l-6 6\"/></svg>", "check": "<svg class=\"ico check\" aria-hidden=\"true\" viewBox=\"0 0 24 24\"><path d=\"m4 12 5 5L20 6\"/></svg>", "image": "<svg class=\"ico image\" aria-hidden=\"true\" viewBox=\"0 0 24 24\"><path d=\"M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M16 8a1 1 0 1 0 2 0 1 1 0 1 0-2 0\"/></svg>"};
    const sample = [
      ['text','Team sync moved to Thursday at 4:30 PM.','work',true,false],
      ['image','Mediterranean cove','inspiration',false,true],
      ['code','const greet = (name) =>\n  "Hello, " + name + "!";','javascript',false,false],
      ['link','https://github.com/Socialmania99/Copyit','github',false,false],
      ['link','https://www.socialmania99.com/copyit/','tools',false,false],
      ['code','color: #185bff;\nborder-radius: 16px;','css',false,false]
    ].map(([kind,value,tag,pin,star]) => ({kind,value,tag,pin,star}));
    let clips = sample.map(c=>({...c}));
    let filter = 'all';
    const reset = $('#resetDemo');
    // The image is a bundled sample. No clipboard read permission is needed.
    async function copyImage(img) {
      try {
        const png = img.decode().then(() => new Promise((resolve,reject) => {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          canvas.getContext('2d').drawImage(img,0,0);
          canvas.toBlob(blob => blob ? resolve(blob) : reject(), 'image/png');
        }));
        await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
        notify('Image copied');
      } catch {
        notify('Use the image menu to copy or save this photo.');
      }
    }
    const search = $('#search'), container = $('#clips'), hide = $('#hide');
    const match = (clip,f) => f === 'all' || f === clip.kind || clip[f] === true;
    function render() {
      const q = search.value.trim().toLowerCase();
      const found = clips.filter(c => (c.value+' #'+c.tag+' '+c.kind).toLowerCase().includes(q));
      all('[data-filter]').forEach(btn => {
        btn.setAttribute('aria-pressed', String(filter === btn.dataset.filter));
        $('small',btn).textContent = found.filter(c => match(c,btn.dataset.filter)).length;
      });
      container.replaceChildren();
      found.filter(c => match(c,filter)).sort((a,b) => Number(b.pin)-Number(a.pin)).forEach(c => {
        const card = document.createElement('article');
        card.className = 'entry '+c.kind;
        const title = {text:'Text',link:'Link',code:'Code',image:'Image'}[c.kind];
        card.innerHTML = '<div class="entryhead"><i>'+icons[c.kind]+'</i>'+title+
          '<button aria-label="Pin clip" aria-pressed="'+c.pin+'">'+icons.pin+'</button>'+
          '<button aria-label="Star clip" aria-pressed="'+c.star+'">'+icons.star+'</button></div>'+
          '<p></p><div class="entryfoot"><span></span><button>'+icons.copy+' Copy</button></div>';
        const content = $('p',card);
        if(c.kind === 'image') {
          const photo = new Image();
          photo.alt = c.value;
          photo.src = 'cove.webp';
          content.append(photo);
        } else if (c.kind === 'code' && c.tag === 'javascript') {
          content.innerHTML = '<strong>const</strong> <b>greet</b> = (name) =&gt;\n  <span>"Hello, "</span> + name + <span>"!"</span>;';
        } else {
          content.textContent = c.value;
        }
        $('.entryfoot span',card).textContent = '#'+c.tag;
        all('.entryhead button',card).forEach((btn,i) => on(btn,'click',() => {
          const k = i ? 'star' : 'pin';
          c[k] = !c[k];
          reset.hidden = false;
          render();
          if (c.element.isConnected) all('.entryhead button',c.element)[i].focus({preventScroll:true});
          else $('[data-filter][aria-pressed=true]').focus({preventScroll:true});
        }));
        on($('.entryfoot button',card),'click',() => c.kind === 'image' ? copyImage($('img',content)) : copyValue(c.value,'Clip'));
        c.element = card;
        container.append(card);
      });
      if (!container.childElementCount) {
        const empty = document.createElement('p');
        empty.textContent = q ? 'No matching clips. Try another search or filter.' : 'No clips in this filter yet.';
        container.append(empty);
      }
    }
    on(reset,'click',() => {
      clips = sample.map(c=>({...c}));
      search.value = '';
      filter = 'all';
      container.classList.remove('obscured');
      hide.setAttribute('aria-pressed','false');
      reset.hidden = true;
      container.scrollTop = 0;
      render();
      notify('Demo reset');
    });
    on(search,'input',render);
    on($('.try'),'click',() => {
      search.focus({preventScroll:true});
      $('#demo').scrollIntoView({block:'start'});
    });
    all('[data-filter]').forEach(btn => on(btn,'click',() => {
      filter = btn.dataset.filter;
      render();
      container.scrollTop = 0;
    }));
    on(hide,'click',() => hide.setAttribute('aria-pressed',String(container.classList.toggle('obscured'))));
    const editor = $('#editor'), area = $('textarea',editor);
    on($('#add'),'click',() => { editor.showModal(); area.focus(); });
    on($('#cancel'),'click',() => editor.close());
    on(area,'input',() => area.setCustomValidity(''));
    on($('form',editor),'submit',e => {
      e.preventDefault();
      if (!area.value.trim()) { area.setCustomValidity('Enter some text.'); area.reportValidity(); return; }
      reset.hidden = false;
      clips.unshift({kind:'text',value:area.value,tag:'demo',pin:false,star:false});
      area.value = search.value = '';
      filter = 'all';
      editor.close();
      render();
      clips[0].element.scrollIntoView({block:'nearest'});
      notify('Clip saved in this demo');
    });
    on(document,'keydown',e => {
      if (e.key === '/' && !e.altKey && !e.ctrlKey && !e.metaKey && !$('dialog[open]') && !e.target.matches('input,textarea')) {
        e.preventDefault();
        search.focus();
        search.scrollIntoView({block:'center'});
      }
    });
    render();
  }

  // Enhance the full static page only after scripts load.
  const groups = $('.groups');
  if(groups) {
    const buttons = all('button',groups), items=all('#features .grid .card');
    const choose = button => {
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      items.forEach(item=>item.hidden=item.dataset.topic!==button.dataset.topic);
    };
    buttons.forEach(b=>on(b,'click',()=>choose(b)));
    groups.hidden=false;
    choose(buttons[0]);
  }
  const switches = $('.switches');
  if (switches) {
    const names=all('.gal-h'), galleries=all('#screens .gal'), buttons=all('button',switches);
    const show = selected => {
      buttons.forEach((b,i)=>{
        b.setAttribute('aria-pressed',String(i===selected));
        names[i].hidden = galleries[i].hidden = i!==selected;
        galleries[i].setAttribute('aria-label',names[i].textContent);
      });
    };
    switches.hidden = false;
    buttons.forEach((b,i)=>on(b,'click',()=>show(i)));
    show(0);
  }

  const viewer = $('#viewer'), image = $('img',viewer);
  const [close,prev,next] = all('button',viewer);
  let group = [], index = 0;
  function display(at) {
    index = (at + group.length) % group.length;
    const src = group[index];
    image.src = src.src;
    image.alt = $('#description').textContent = src.alt;
    $('#count').textContent = (index + 1) + ' / ' + group.length;
    prev.hidden = next.hidden = group.length < 2;
  }
  all('.zoom').forEach(button => on(button,'click',() => {
    group = all('.zoom img',button.closest('.gal') || button.closest('section'));
    display(group.indexOf($('img',button)));
    viewer.showModal();
  }));
  on(close,'click',() => viewer.close());
  on(prev,'click',() => display(index-1));
  on(next,'click',() => display(index+1));
  on(viewer,'keydown',e => {
    if(e.key === 'ArrowLeft') display(index-1);
    if(e.key === 'ArrowRight') display(index+1);
  });
  on(viewer,'click',e => {
    const box = viewer.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) viewer.close();
  });
  let touch;
  on(image,'touchstart',e => { touch = e.touches.length === 1 ? e.touches[0].clientX : null; });
  on(image,'touchend',e => {
    if(touch === null || e.touches.length) return;
    const d = touch-e.changedTouches[0].clientX;
    if(Math.abs(d)>50) display(index + Math.sign(d));
  });

  const guide = $('#docSearch'), toc = all('.toc a');
  const nodes = toc.map(a => document.getElementById(a.hash.slice(1)));
  function scrollState() {
    $('#goUp').classList.toggle('show',scrollY > 650);
    $('.top').classList.toggle('scrolled',scrollY > 50);
    if (!toc.length) return;
    const active = nodes.findLastIndex(n => !n.hidden && n.getBoundingClientRect().top < 165);
    toc.forEach((a,i) => {
      if (i === active) a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    });
  }
  on(window,'scroll',scrollState);
  scrollState();
  if (guide) {
    const filterGuide = () => {
      const q = guide.value.toLowerCase().trim();
      let count = 0;
      nodes.forEach((n,i) => {
        n.hidden = toc[i].hidden = !n.textContent.toLowerCase().includes(q);
        if (!n.hidden) count++;
      });
      $('.find span').textContent = q ? (count ? count+' topic'+(count===1?'':'s') : 'No matches') : '';
      $('.doc').hidden = !count;
      scrollState();
    };
    on(guide,'input',filterGuide);
    on(window,'hashchange',() => {
      const target = document.getElementById(location.hash.slice(1));
      if (target && target.hidden) { guide.value = ''; filterGuide(); target.scrollIntoView(); }
    });
  }
})();
