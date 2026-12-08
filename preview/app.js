const items=[
['Areia','m³ • Metro cúbico','fundacao','prod_areia_construcao_1795455645268.jpg','volume'],
['Pedra brita','m³ • Metro cúbico','fundacao','prod_pedra_brita_1795455645527.jpg','volume'],
['Cimento e argamassa','Saco • Conforme embalagem','fundacao','prod_cimento_argamassa_1795455643951.jpg','area'],
['Pisos e porcelanatos','m² • Área de aplicação','acabamento','prod_porcelanato_piso_1795455644176.jpg','area'],
['Tintas e acabamento','L • Litros por embalagem','acabamento','prod_tinta_balde_1795455645280.jpg','area'],
['Cabos elétricos','m • Metro linear','instalacoes','prod_cabo_eletrico_1795455645103.jpg','linear'],
['Tubos e hidráulica','m • Metro linear / peça','instalacoes','prod_tubos_hidraulica_1795455645114.jpg','linear'],
['Ferragens e fixação','Unidade / embalagem','fundacao','prod_ferragens_fixacao_1795455644990.jpg','linear'],
['Telhas e coberturas','Peça • Área de cobertura','fundacao','prod_telha_cobertura_1795455644876.jpg','area'],
['Madeiras e esquadrias','Peça / metro linear','fundacao','prod_madeira_esquadria_1795455644838.jpg','linear'],
['Louças e metais','Unidade','acabamento','prod_loucas_metais_1795455645165.jpg',null],
['Ferramentas manuais','Unidade','instalacoes','prod_ferramenta_manual_1795455645124.jpg',null],
['Ferramentas elétricas','Unidade','instalacoes','prod_ferramenta_eletrica_1795455645030.jpg',null],
['Equipamentos de proteção','Unidade','instalacoes','prod_epi_seguranca_1795455648448.jpg',null]];

const $=s=>document.querySelector(s);
const imageRoot='../src/assets/images/';
const wa='https://wa.me/5511912848698';
let filter='all', query='', onlyFavorites=false, page=1, sort='default'; const pageSize=8;
function loadState(key,fallback){try{return JSON.parse(localStorage.getItem('construir-v4-'+key)||'null')??fallback}catch{return fallback}}
const safeIndex=i=>Number.isInteger(i)&&i>=0&&i<items.length;
const storedFav=loadState('favorites',[]),storedCart=loadState('cart',[]);
const fav=new Set(Array.isArray(storedFav)?storedFav.filter(safeIndex):[]);
const cart=new Map(Array.isArray(storedCart)?storedCart.filter(x=>Array.isArray(x)&&safeIndex(x[0])&&Number.isFinite(x[1])&&x[1]>0):[]);
function saveState(){try{localStorage.setItem('construir-v4-favorites',JSON.stringify([...fav]));localStorage.setItem('construir-v4-cart',JSON.stringify([...cart]));}catch{}$('#cart-count').textContent=cart.size;}
let toastTimer;function notify(message){const el=$('#toast');el.textContent=message;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,2800);}
saveState();
const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
function setFilter(next='all',search=''){filter=next;query=search;onlyFavorites=false;page=1;$('#favorites').setAttribute('aria-pressed','false');$('#search').value=search;document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));render();}
function render(){
 const host=$('#cards');host.replaceChildren();let count=0; const visible=items.map((item,i)=>({item,i})).filter(({item:[name,unit,cat],i})=>(filter==='all'||filter===cat)&&(!query||norm(name+' '+unit).includes(norm(query)))&&(!onlyFavorites||fav.has(i))); if(sort!=='default')visible.sort((a,b)=>a.item[0].localeCompare(b.item[0],'pt-BR')*(sort==='desc'?-1:1)); const pages=Math.max(1,Math.ceil(visible.length/pageSize));page=Math.min(Math.max(page,1),pages);
 visible.slice((page-1)*pageSize,page*pageSize).forEach(({item:[name,unit,cat,image,calc],i})=>{
  count++;const card=node('article','card');const img=node('img');img.src=imageRoot+image;img.alt=name;img.loading='lazy';
  const f=node('button','fav',fav.has(i)?'♥':'♡');f.type='button';f.setAttribute('aria-label','Favoritar '+name);f.setAttribute('aria-pressed',String(fav.has(i)));f.onclick=()=>{fav.has(i)?fav.delete(i):fav.add(i);saveState();render();};
  const body=node('div','card-body');body.append(node('span','card-unit',unit),node('h3','',name),node('p','price-note','Preço sob consulta'));
  if(calc){const a=node('a','','Calcular medida ›');a.href='#calc-'+calc;body.append(a)}
  const row=node('div','quantity-row');const q=node('input');q.type='number';q.min='0.01';q.step='any';q.value='1';q.setAttribute('aria-label','Quantidade de '+name);
  const add=node('button','primary','Adicionar');add.onclick=()=>{const n=Number(q.value);if(!q.checkValidity()||!Number.isFinite(n)||n<=0){q.reportValidity();return}const current=cart.get(i)||0;cart.set(i,Math.round((current+n)*100)/100);saveState();notify('Adicionado à lista de orçamento');};row.append(q,add);body.append(row);card.append(img,f,body);host.append(card);
 });
 $('#result-count').textContent=visible.length+' categorias encontradas'+(visible.length?' · Página '+page+' de '+pages:'');if(!count)host.append(node('p','empty','Nenhum material encontrado. Altere a busca ou o filtro.'));const pagination=$('#pagination');pagination.replaceChildren();if(pages>1){for(let p=1;p<=pages;p++){const b=node('button','',String(p));b.type='button';b.setAttribute('aria-label','Página '+p);if(p===page)b.setAttribute('aria-current','page');b.onclick=()=>{page=p;render();$('#materiais').scrollIntoView({block:'start'})};pagination.append(b)}}
}
const menu=$('#category-menu'),departments=$('#departments');
items.forEach(([name,unit,cat,image],i)=>{const b=node('button','',name);b.onclick=()=>{setFilter('all',name);$('.categories-menu').open=false;location.hash='materiais'};menu.append(b);
 const d=node('button','dept');const im=node('img');im.src=imageRoot+image;im.alt='';im.loading='lazy';d.append(im,node('span','',name));d.onclick=()=>{setFilter('all',name);location.hash='materiais'};departments.append(d)});
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>setFilter(b.dataset.filter));document.querySelectorAll('[data-reset]').forEach(a=>a.addEventListener('click',()=>setFilter()));
$('#search-form').addEventListener('submit',e=>{e.preventDefault();setFilter('all',$('#search').value.trim());location.hash='materiais'});
$('#favorites').onclick=()=>{filter='all';query='';$('#search').value='';onlyFavorites=!onlyFavorites;page=1;document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter==='all')));$('#favorites').setAttribute('aria-pressed',String(onlyFavorites));render();location.hash='materiais'};
const slides=[['hero_brand_showcase_1795455254099.jpg','Construir — Sua obra, nossa solução.'],['media_1795455314459_92dbd826.jpg','Materiais de construção'],['media_1795455314499_111348ec.jpg','Produtos para sua obra']];let slide=0;
function move(delta){slide=(slide+delta+slides.length)%slides.length;$('#banner-image').src=imageRoot+slides[slide][0];$('#banner-image').alt=slides[slide][1];$('#banner-position').textContent=String(slide+1).padStart(2,'0')+' / '+String(slides.length).padStart(2,'0')}
$('#prev-banner').onclick=()=>move(-1);$('#next-banner').onclick=()=>move(1);
function showDialog(type){const modal=$('#modal'),body=$('#modal-content');body.replaceChildren();$('#modal-title').textContent={cart:'Carrinho de orçamento',account:'Minha conta',admin:'Painel / PDV'}[type];
 if(type==='cart'){if(!cart.size)body.append(node('p','','Sua lista de orçamento está vazia. Adicione materiais no catálogo.'));else{const lines=[];for(const [i,q] of cart){const [name,unit]=items[i];const qty=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(q);const line=node('div','quote-line');line.append(node('span','',name+' — '+qty+' ('+unit+')'));const remove=node('button','','Remover');remove.onclick=()=>{cart.delete(i);saveState();updateQuoteSummary();showDialog('cart')};line.append(remove);body.append(line);lines.push(name+' — '+qty+' ('+unit+')')}const a=node('a','primary','Solicitar orçamento no WhatsApp');a.href=wa+'?text='+encodeURIComponent('Olá! Gostaria de um orçamento:\n'+lines.join('\n'));a.target='_blank';a.rel='noopener noreferrer';const go=node('a','secondary','Completar dados do orçamento');go.href='#orcamento';go.onclick=()=>{$('#modal').close();updateQuoteSummary()};body.append(go,a,node('p','muted','O envio abre o WhatsApp. Nenhum pedido ou pagamento é registrado neste site.'))}}
 else{body.append(node('p','','Este módulo faz parte do sistema original e precisa do servidor Node.js e do banco de dados. Nesta publicação, a função não está conectada.'));}if(!modal.open)modal.showModal();}
document.querySelectorAll('[data-dialog]').forEach(b=>b.onclick=()=>showDialog(b.dataset.dialog));$('#close-modal').onclick=()=>$('#modal').close();render();
function calculate(type,values){const l=Number(values.length),w=Number(values.width),d=Number(values.depth),r=Number(values.runs),extra=Number(values.waste);if(!Number.isFinite(l)||l<=0||!Number.isFinite(extra)||extra<0||extra>100)return NaN;let base;if(type==='volume')base=w>0&&d>0?l*w*d/100:NaN;else if(type==='area')base=w>0?l*w:NaN;else if(type==='linear')base=Number.isInteger(r)&&r>0?l*r:NaN;else return NaN;return base*(1+extra/100)}
document.querySelectorAll('[data-calc]').forEach(form=>{const type=form.dataset.calc;form.id='calc-'+type;const transfer=node('button','outline-button','Usar no orçamento →');transfer.type='button';form.append(transfer);const update=()=>{const result=calculate(type,Object.fromEntries(new FormData(form)));transfer.disabled=!form.checkValidity()||!Number.isFinite(result)||result<=0;const unit={volume:'m³',area:'m²',linear:'m'}[type];form.querySelector('output').textContent=Number.isFinite(result)?new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(result)+' '+unit:'Informe medidas válidas.'};form.addEventListener('submit',e=>{e.preventDefault();update()});form.addEventListener('input',update);transfer.onclick=()=>{const result=calculate(type,Object.fromEntries(new FormData(form)));if(!form.checkValidity()||!Number.isFinite(result)||result<=0)return;const label={volume:'Volume estimado',area:'Área estimada',linear:'Comprimento estimado'}[type];const unit={volume:'m³',area:'m²',linear:'m'}[type];const field=$('#quote-form').elements.materials;field.value+=(field.value.trim()?'\n':'')+label+': '+new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(result)+' '+unit+' (com margem).';location.hash='orcamento';};update()});

const routes=['inicio','materiais','orcamento','calculadora','ofertas','sobre','contato'];
function listLines(){return Array.from(cart,([i,q])=>items[i][0]+' — '+new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(q)+' ('+items[i][1]+')');}
function updateQuoteSummary(){const lines=listLines();$('#quote-list-summary').textContent=lines.length?'Materiais adicionados: '+lines.join('; '):'Nenhum material adicionado pelo catálogo. Você também pode informar os materiais acima.';$('#quote-send').hidden=true;$('#quote-send').removeAttribute('href');}
function route(){const hash=location.hash.slice(1);const target=hash.startsWith('calc-')?'calculadora':hash==='departamentos'?'materiais':routes.includes(hash)?hash:'inicio';document.querySelectorAll('[data-view]').forEach(v=>v.hidden=v.dataset.view!==target);document.body.dataset.route=target;document.querySelectorAll('.nav-row>a').forEach(a=>{if(a.getAttribute('href')==='#'+target)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});if(target==='orcamento')updateQuoteSummary();if(hash.startsWith('calc-')){const el=document.getElementById(hash);if(el)el.scrollIntoView({block:'start'});else window.scrollTo(0,0);}else window.scrollTo(0,0);}
window.addEventListener('hashchange',route);route();
$('#quote-form').addEventListener('input',()=>{$('#quote-send').hidden=true;$('#quote-send').removeAttribute('href');$('#quote-error').textContent=''});
$('#quote-form').addEventListener('submit',e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));const lines=listLines();const text=String(f.materials||'').trim();if(!String(f.name||'').trim()||(!text&&!lines.length)){$('#quote-error').textContent='Informe seu nome e pelo menos um material ou adicione itens no catálogo.';return}$('#quote-error').textContent='';const message=['Olá! Gostaria de um orçamento.','Nome: '+String(f.name).trim(),'Recebimento: '+f.delivery,f.location?'CEP/bairro: '+f.location:'',text?'Materiais informados: '+text:'',lines.length?'Lista do catálogo:\n'+lines.join('\n'):''].filter(Boolean).join('\n');const a=$('#quote-send');a.href=wa+'?text='+encodeURIComponent(message);a.hidden=false;a.focus();});

$('#clear-filters').onclick=()=>{sort='default';$('#sort-order').value='default';setFilter();};$('#sort-order').onchange=e=>{sort=e.target.value;page=1;render();};document.querySelector('.skip-link').onclick=e=>{e.preventDefault();$('#main-content').focus();};
