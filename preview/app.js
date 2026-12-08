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
let filter='all', query='', onlyFavorites=false;
const fav=new Set(), cart=new Map();
const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
function setFilter(next='all',search=''){filter=next;query=search;onlyFavorites=false;$('#favorites').setAttribute('aria-pressed','false');$('#search').value=search;document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));render();}
function render(){
 const host=$('#cards');host.replaceChildren();let count=0;
 items.forEach(([name,unit,cat,image,calc],i)=>{
  if(filter!=='all'&&filter!==cat||query&&!norm(name+' '+unit).includes(norm(query))||onlyFavorites&&!fav.has(i))return;
  count++;const card=node('article','card');const img=node('img');img.src=imageRoot+image;img.alt=name;img.loading='lazy';
  const f=node('button','fav',fav.has(i)?'♥':'♡');f.type='button';f.setAttribute('aria-label','Favoritar '+name);f.setAttribute('aria-pressed',String(fav.has(i)));f.onclick=()=>{fav.has(i)?fav.delete(i):fav.add(i);render()};
  const body=node('div','card-body');body.append(node('h3','',name),node('p','',unit),node('p','','Preço sob consulta'));
  if(calc){const a=node('a','','Calcular medida ›');a.href='#calc-'+calc;body.append(a)}
  const row=node('div','quantity-row');const q=node('input');q.type='number';q.min='0.01';q.step='any';q.value='1';q.setAttribute('aria-label','Quantidade de '+name);
  const add=node('button','primary','Orçar');add.onclick=()=>{const n=Number(q.value);if(!q.checkValidity()||!Number.isFinite(n)||n<=0){q.reportValidity();return}const current=cart.get(i)||0;cart.set(i,Math.round((current+n)*100)/100);$('#cart-count').textContent=cart.size;showDialog('cart')};row.append(q,add);body.append(row);card.append(img,f,body);host.append(card);
 });
 $('#result-count').textContent=count+' categorias encontradas';if(!count)host.append(node('p','empty','Nenhum material encontrado. Altere a busca ou o filtro.'));
}
const menu=$('#category-menu'),departments=$('#departments');
items.forEach(([name,unit,cat,image],i)=>{const b=node('button','',name);b.onclick=()=>{setFilter('all',name);$('.categories-menu').open=false;location.hash='materiais'};menu.append(b);
 const d=node('button','dept');const im=node('img');im.src=imageRoot+image;im.alt='';im.loading='lazy';d.append(im,node('span','',name));d.onclick=()=>{setFilter('all',name);location.hash='materiais'};departments.append(d)});
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>setFilter(b.dataset.filter));document.querySelectorAll('[data-reset]').forEach(a=>a.addEventListener('click',()=>setFilter()));
$('#search-form').addEventListener('submit',e=>{e.preventDefault();setFilter('all',$('#search').value.trim());location.hash='materiais'});
$('#favorites').onclick=()=>{filter='all';query='';$('#search').value='';onlyFavorites=!onlyFavorites;$('#favorites').setAttribute('aria-pressed',String(onlyFavorites));render();location.hash='materiais'};
const slides=[['hero_brand_showcase_1795455254099.jpg','Construir — Sua obra, nossa solução.'],['media_1795455314459_92dbd826.jpg','Materiais de construção'],['media_1795455314499_111348ec.jpg','Produtos para sua obra']];let slide=0;
function move(delta){slide=(slide+delta+slides.length)%slides.length;$('#banner-image').src=imageRoot+slides[slide][0];$('#banner-image').alt=slides[slide][1]}
$('#prev-banner').onclick=()=>move(-1);$('#next-banner').onclick=()=>move(1);
function showDialog(type){const modal=$('#modal'),body=$('#modal-content');body.replaceChildren();$('#modal-title').textContent={cart:'Carrinho de orçamento',account:'Minha conta',admin:'Painel / PDV'}[type];
 if(type==='cart'){if(!cart.size)body.append(node('p','','Sua lista de orçamento está vazia. Adicione materiais no catálogo.'));else{const lines=[];for(const [i,q] of cart){const [name,unit]=items[i];const qty=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(q);const line=node('div','quote-line');line.append(node('span','',name+' — '+qty+' ('+unit+')'));const remove=node('button','','Remover');remove.onclick=()=>{cart.delete(i);$('#cart-count').textContent=cart.size;showDialog('cart')};line.append(remove);body.append(line);lines.push(name+' — '+qty+' ('+unit+')')}const a=node('a','primary','Solicitar orçamento no WhatsApp');a.href=wa+'?text='+encodeURIComponent('Olá! Gostaria de um orçamento:\n'+lines.join('\n'));a.target='_blank';a.rel='noopener noreferrer';body.append(a,node('p','muted','O envio abre o WhatsApp. Nenhum pedido ou pagamento é registrado neste site.'))}}
 else{body.append(node('p','','Este módulo faz parte do sistema original e precisa do servidor Node.js e do banco de dados. Nesta publicação, a função não está conectada.'));}if(!modal.open)modal.showModal();}
document.querySelectorAll('[data-dialog]').forEach(b=>b.onclick=()=>showDialog(b.dataset.dialog));$('#close-modal').onclick=()=>$('#modal').close();render();
function calculate(type,values){const l=Number(values.length),w=Number(values.width),d=Number(values.depth),r=Number(values.runs),extra=Number(values.waste);if(!Number.isFinite(l)||l<=0||!Number.isFinite(extra)||extra<0||extra>100)return NaN;let base;if(type==='volume')base=w>0&&d>0?l*w*d/100:NaN;else if(type==='area')base=w>0?l*w:NaN;else if(type==='linear')base=Number.isInteger(r)&&r>0?l*r:NaN;else return NaN;return base*(1+extra/100)}
document.querySelectorAll('[data-calc]').forEach(form=>{const type=form.dataset.calc;form.id='calc-'+type;const update=()=>{const result=calculate(type,Object.fromEntries(new FormData(form)));const unit={volume:'m³',area:'m²',linear:'m'}[type];form.querySelector('output').textContent=Number.isFinite(result)?new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(result)+' '+unit:'Informe medidas válidas.'};form.addEventListener('submit',e=>{e.preventDefault();update()});form.addEventListener('input',update);update()});
