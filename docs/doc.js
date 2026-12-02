// Modo claro / oscuro
(function(){
  var raiz=document.documentElement, b=document.getElementById('tema');
  if(b) b.addEventListener('click',function(){
    var oscuro=raiz.getAttribute('data-theme')==='dark'||(!raiz.getAttribute('data-theme')&&matchMedia('(prefers-color-scheme: dark)').matches);
    raiz.setAttribute('data-theme',oscuro?'light':'dark');
  });
})();

// Índice: resalta la sección visible
(function(){
  var links=[].slice.call(document.querySelectorAll('.indice a'));
  if(!('IntersectionObserver' in window)||!links.length) return;
  var mapa={};links.forEach(function(a){mapa[a.getAttribute('href').slice(1)]=a});
  var obs=new IntersectionObserver(function(es){
    es.forEach(function(e){ if(e.isIntersecting){ links.forEach(function(a){a.classList.remove('activo')}); var a=mapa[e.target.id]; if(a) a.classList.add('activo'); } });
  },{rootMargin:'-80px 0px -70% 0px'});
  Object.keys(mapa).forEach(function(id){var el=document.getElementById(id); if(el) obs.observe(el)});
})();

// Visor de diagramas: ventana mediana con zoom, arrastre y pellizco en el celular
(function(){
  var visor=document.createElement('div');
  visor.className='visor';visor.setAttribute('role','dialog');visor.setAttribute('aria-modal','true');
  visor.innerHTML='<div class="marco"><div class="cabeza"><span class="titulo"></span><button class="cerrar" aria-label="Cerrar">×</button></div>'+
    '<div class="lienzo"><img alt=""></div>'+
    '<div class="barra"><button data-z="-1" aria-label="Alejar">−</button><span>100%</span><button data-z="1" aria-label="Acercar">+</button><button data-z="0" aria-label="Ajustar">⤢</button></div></div>';
  document.body.appendChild(visor);
  var lienzo=visor.querySelector('.lienzo'), img=visor.querySelector('img'), pct=visor.querySelector('.barra span'), tit=visor.querySelector('.titulo');
  var s=1,x=0,y=0,volver=null,punteros={},previo=null;
  function caja(){return lienzo.getBoundingClientRect()}
  function aplicar(){img.style.transform='translate('+x+'px,'+y+'px) scale('+s+')';pct.textContent=Math.round(s*100)+'%'}
  function ajustar(){var r=caja(),w=img.naturalWidth||1600,h=img.naturalHeight||1000;s=Math.min(r.width*.96/w,(r.height-70)/h);x=(r.width-w*s)/2;y=(r.height-70-h*s)/2+6;aplicar()}
  function zoom(f,cx,cy){var r=caja();cx=cx==null?r.width/2:cx-r.left;cy=cy==null?r.height/2:cy-r.top;var n=Math.min(8,Math.max(.05,s*f));x=cx-(cx-x)*n/s;y=cy-(cy-y)*n/s;s=n;aplicar()}
  function abrir(src,t,btn){volver=btn;tit.textContent=t||'';visor.classList.add('abierto');document.body.style.overflow='hidden';img.onload=ajustar;img.src=src;if(img.complete)ajustar();visor.querySelector('.cerrar').focus()}
  function cerrar(){visor.classList.remove('abierto');document.body.style.overflow='';if(volver)volver.focus()}
  document.querySelectorAll('figure.diag button').forEach(function(b){
    b.addEventListener('click',function(){abrir(b.dataset.src||b.querySelector('img').src,b.closest('figure').querySelector('figcaption').textContent,b)});
  });
  visor.querySelector('.cerrar').addEventListener('click',cerrar);
  visor.addEventListener('click',function(e){if(e.target===visor)cerrar()});
  visor.querySelectorAll('.barra button').forEach(function(b){b.addEventListener('click',function(){var z=+b.dataset.z;z===0?ajustar():zoom(z>0?1.25:.8)})});
  lienzo.addEventListener('wheel',function(e){e.preventDefault();zoom(e.deltaY<0?1.15:.87,e.clientX,e.clientY)},{passive:false});
  lienzo.addEventListener('pointerdown',function(e){punteros[e.pointerId]=[e.clientX,e.clientY];previo=null;lienzo.classList.add('arrastrando');lienzo.setPointerCapture(e.pointerId)});
  lienzo.addEventListener('pointermove',function(e){
    if(!punteros[e.pointerId])return;
    var ant=punteros[e.pointerId];punteros[e.pointerId]=[e.clientX,e.clientY];
    var ids=Object.keys(punteros);
    if(ids.length===1){x+=e.clientX-ant[0];y+=e.clientY-ant[1];aplicar()}
    else if(ids.length===2){
      var p=punteros[ids[0]],q=punteros[ids[1]],d=Math.hypot(p[0]-q[0],p[1]-q[1]),cx=(p[0]+q[0])/2,cy=(p[1]+q[1])/2;
      if(previo)zoom(d/previo,cx,cy);previo=d;
    }
  });
  function soltar(e){delete punteros[e.pointerId];previo=null;if(!Object.keys(punteros).length)lienzo.classList.remove('arrastrando')}
  lienzo.addEventListener('pointerup',soltar);lienzo.addEventListener('pointercancel',soltar);
  lienzo.addEventListener('dblclick',function(e){zoom(1.6,e.clientX,e.clientY)});
  addEventListener('keydown',function(e){
    if(!visor.classList.contains('abierto'))return;
    if(e.key==='Escape')cerrar(); else if(e.key==='+'||e.key==='=')zoom(1.25); else if(e.key==='-')zoom(.8); else if(e.key==='0')ajustar();
    else if(e.key.indexOf('Arrow')===0){var d=60;if(e.key==='ArrowLeft')x+=d;if(e.key==='ArrowRight')x-=d;if(e.key==='ArrowUp')y+=d;if(e.key==='ArrowDown')y-=d;aplicar()}
  });
  addEventListener('resize',function(){if(visor.classList.contains('abierto'))ajustar()});
})();
