(()=>{
const toggle=document.querySelector('.nav-toggle'),nav=document.querySelector('#navigation');
function closeMenu(){toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Open menu');nav.classList.remove('open')}
toggle.addEventListener('click',()=>{if(nav.classList.contains('open'))closeMenu();else{nav.classList.add('open');toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-label','Close menu')}});
nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{const wasOpen=nav.classList.contains('open');closeMenu();if(wasOpen&&a.hash){const target=document.querySelector(a.hash),heading=target?.querySelector('h2,h1')||target;if(heading){heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true})}}}));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open')){closeMenu();toggle.focus()}});window.matchMedia('(min-width:851px)').addEventListener('change',closeMenu);
const tabs=[...document.querySelectorAll('.mode-tab')];
function activate(tab,focus=false){tabs.forEach(t=>{const active=t===tab;t.setAttribute('aria-selected',String(active));t.tabIndex=active?0:-1;document.getElementById(t.getAttribute('aria-controls')).hidden=!active});if(focus)tab.focus()}
tabs.forEach((tab,i)=>{tab.addEventListener('click',()=>activate(tab));tab.addEventListener('keydown',e=>{const next={ArrowRight:(i+1)%tabs.length,ArrowLeft:(i+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1}[e.key];if(next!==undefined){e.preventDefault();activate(tabs[next],true)}})});
const dialog=document.querySelector('#image-dialog'),large=document.querySelector('#large-preview');let opener;
document.querySelectorAll('.zoom-image').forEach(a=>a.addEventListener('click',e=>{if(!dialog.showModal||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();opener=a;large.src=a.href;large.alt=a.querySelector('img').alt;dialog.showModal();document.querySelector('.dialog-close').focus()}));
dialog.querySelector('.dialog-close').addEventListener('click',()=>dialog.close());dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});dialog.addEventListener('close',()=>{opener?.focus();large.removeAttribute('src')});

})();
