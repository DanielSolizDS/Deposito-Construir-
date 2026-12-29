async function start() {
const response = await fetch(new URL('./catalogo.json?v=1', document.baseURI));
if (!response.ok) throw new Error('Catálogo indisponível');
const { departments: groups, products } = await response.json();
const items = new Map(groups.slice(0, 14).map(({name,legacyUnit,section,image,calculator}, index) =>
  [index, [name, legacyUnit, section, image, calculator]]));
for (const product of products) {
  const {name,section,image,calculator} = groups[product.department];
  items.set(product.sku, [product.name, product.unit, section, image, calculator, product, name]);
}
// Neste aparelho, a vitrine segue o que foi cadastrado em "Produtos e estoque" do caixa.
try {
  const stored = JSON.parse(localStorage.getItem('construir-commerce-v1') || 'null');
  for (const p of stored?.products ?? []) {
    // Se o código foi trocado no painel, o item antigo do catálogo de demonstração sai da vitrine.
    if (p.id?.startsWith('demo-') && p.id.slice(5) !== p.sku) items.delete(p.id.slice(5));
    if (!p.active) { items.delete(p.sku); continue; }
    const base = items.get(p.sku);
    const group = groups.find(g => g.name === p.category);
    const photo = String(p.image ?? '').startsWith('data:image/') ? p.image : null;
    const image = photo || base?.[3] || group?.image || 'hero_brand_showcase_1795455254099.jpg';
    items.set(p.sku, [p.name, p.unit, group?.section || base?.[2], image, group?.calculator ?? base?.[4],
      { sku: p.sku, priceCents: p.priceCents, description: base?.[5]?.description ?? '', soldOut: p.stock <= 0 },
      p.category]);
  }
} catch {
  // Sem cadastro legível neste aparelho: mostra o catálogo de demonstração.
}
// Voltando do caixa, recarrega para mostrar o cadastro atual.
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
window.addEventListener('storage', event => { if (event.key === 'construir-commerce-v1') location.reload(); });
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fractionalUnits = new Set(['m³', 'm²', 'm']);


const $=s=>document.querySelector(s);
const imageRoot='../src/assets/images/';
const src=image=>image.startsWith('data:')?image:imageRoot+image;
const wa='https://wa.me/5511912848698';
// Mensagem do WhatsApp em estilo caderneta: cada parte separada por uma linha pontilhada.
const dots='┈'.repeat(22);
const notebook=(title,parts)=>['*DEPÓSITO CONSTRUIR*','*'+title+'*',...parts.filter(Boolean)].join('\n'+dots+'\n')+'\n'+dots;
const field=(label,value)=>value?'*'+label+':* '+value:'';
const bullets=(label,list)=>list.length?'*'+label+':*\n'+list.map(item=>'• '+item).join('\n'):'';
let filter='all', query='', onlyFavorites=false, page=1, sort='default'; const pageSize=8;
function loadState(key,fallback){try{return JSON.parse(localStorage.getItem('construir-v4-'+key)||'null')??fallback}catch{return fallback}}
const safeIndex=i=>items.has(i);
const storedFav=loadState('favorites',[]),storedCart=loadState('cart',[]);
const fav=new Set(Array.isArray(storedFav)?storedFav.filter(safeIndex):[]);
const cart=new Map(Array.isArray(storedCart)?storedCart.filter(x=>Array.isArray(x)&&safeIndex(x[0])&&Number.isFinite(x[1])&&x[1]>0):[]);
function saveState(){try{localStorage.setItem('construir-v4-favorites',JSON.stringify([...fav]));localStorage.setItem('construir-v4-cart',JSON.stringify([...cart]));}catch{}$('#cart-count').textContent=cart.size;}
let toastTimer;function notify(message){const el=$('#toast');el.textContent=message;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,2800);}
saveState();
const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
function setFilter(next='all',search=''){filter=next;query=search;onlyFavorites=false;page=1;$('#favorites').setAttribute('aria-pressed','false');$('#search').value=search;document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));render();}
function measureBox(unit,q){
 const box=node('details','measure');box.append(node('summary','','Calcular pela medida'));
 const labels=['Comprimento (m)','Largura (m)'];if(unit==='m³')labels.push('Espessura (cm)');
 const inputs=labels.map(text=>{const l=node('label','',text);const i=node('input');i.type='number';i.min='0';i.step='any';i.inputMode='decimal';l.append(i);box.append(l);return i});
 const out=node('output','','A quantidade é preenchida com 10% de sobra.');box.append(out);
 box.addEventListener('input',()=>{const [c,l,e]=inputs.map(i=>Number(i.value));let v=c*l*(unit==='m³'?e/100:1)*1.1;if(!(v>0)){out.textContent='Preencha todas as medidas.';return}
  v=Math.max(Number(q.min),Math.ceil(v*10-1e-9)/10);q.value=String(v);out.textContent='Quantidade: '+v.toLocaleString('pt-BR')+' '+unit+' (com 10% de sobra)';});
 return box;
}
function productCard({item:[name,unit,cat,image,calc,product],i}){
  const card=node('article','card');const img=node('img');img.src=src(image);img.alt='';img.loading='lazy';
  const f=node('button','fav',fav.has(i)?'♥':'♡');f.type='button';f.setAttribute('aria-label','Favoritar '+name);f.setAttribute('aria-pressed',String(fav.has(i)));f.onclick=()=>{fav.has(i)?fav.delete(i):fav.add(i);saveState();render();};
  const body=node('div','card-body');body.append(node('span','card-unit',product ? product.sku + ' · ' + unit : unit),node('h3','',name));
  if(product) {
    body.append(node('p','price-note',brl.format(product.priceCents / 100) + ' / ' + unit),
      node('p','muted',product.description));
  }
  if(calc){const a=node('a','','Calcular medida ›');a.href='#calc-'+calc;body.append(a)}
  const row=node('div','quantity-row');const q=node('input');q.type='number';const fractional = !product || fractionalUnits.has(unit);
  q.min = product && unit === 'm³' ? '0.5' : fractional ? '0.1' : '1';
  q.step = fractional ? '0.1' : '1';q.value='1';q.setAttribute('aria-label','Quantidade de '+name);
  const add=node('button','primary','Adicionar');add.onclick=()=>{const n=Number(q.value);if(!q.checkValidity()||!Number.isFinite(n)||n<=0){q.reportValidity();return}const current=cart.get(i)||0;cart.set(i,Math.round((current+n)*100)/100);saveState();notify('Adicionado ao carrinho');};if(product?.soldOut){add.disabled=true;q.disabled=true;add.textContent='Sem estoque'}row.append(q,add);if(!product?.soldOut&&(unit==='m²'||unit==='m³'))body.append(measureBox(unit,q));body.append(row);card.append(img,f,body);return card;
}
function render(){
 const host=$('#cards');host.replaceChildren();let count=0; const visible=Array.from(items, ([i,item]) => ({item,i})).filter(({item:[name,unit,cat,,,product,group],i}) =>
  (product || (onlyFavorites && fav.has(i))) &&
  (filter==='all'||filter===cat) &&
  (!query||norm([name,unit,group,product?.sku,product?.description].join(' ')).includes(norm(query))) &&
  (!onlyFavorites||fav.has(i))); if(sort!=='default')visible.sort((a,b)=>a.item[0].localeCompare(b.item[0],'pt-BR')*(sort==='desc'?-1:1)); const pages=Math.max(1,Math.ceil(visible.length/pageSize));page=Math.min(Math.max(page,1),pages);
 visible.slice((page-1)*pageSize,page*pageSize).forEach(entry=>{count++;host.append(productCard(entry))});
 $('#result-count').textContent=visible.length+' produtos encontrados'+(visible.length?' · Página '+page+' de '+pages:'');if(!count)host.append(node('p','empty','Nenhum material encontrado. Altere a busca ou o filtro.'));const pagination=$('#pagination');pagination.replaceChildren();if(pages>1){for(let p=1;p<=pages;p++){const b=node('button','',String(p));b.type='button';b.setAttribute('aria-label','Página '+p);if(p===page)b.setAttribute('aria-current','page');b.onclick=()=>{page=p;render();$('#materiais').scrollIntoView({block:'start'})};pagination.append(b)}}
}
const menu=$('#category-menu'),departments=$('#departments');
groups.forEach(({name,image})=>{const b=node('button','',name);b.onclick=()=>{setFilter('all',name);$('.categories-menu').open=false;location.hash='materiais'};menu.append(b);
 const d=node('button','dept');const im=node('img');im.src=imageRoot+image;im.alt='';im.loading='lazy';d.append(im,node('span','',name));d.onclick=()=>{setFilter('all',name);location.hash='materiais'};departments.append(d)});
groups.slice(0,8).forEach(({name,image})=>{const card=node('button','home-cat');card.type='button';const im=node('img');im.src=imageRoot+image;im.alt='';im.loading='lazy';card.append(im,node('span','',name));card.onclick=()=>{setFilter('all',name);location.hash='materiais'};$('#home-cats').append(card)});
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>setFilter(b.dataset.filter));document.querySelectorAll('[data-reset]').forEach(a=>a.addEventListener('click',()=>setFilter()));
$('#search-form').addEventListener('submit',e=>{e.preventDefault();setFilter('all',$('#search').value.trim());location.hash='materiais'});
$('#favorites').onclick=()=>{filter='all';query='';$('#search').value='';onlyFavorites=!onlyFavorites;page=1;document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter==='all')));$('#favorites').setAttribute('aria-pressed',String(onlyFavorites));render();location.hash='materiais'};
const offers=[...document.querySelectorAll('.offer-slide')];let offer=0,offerPaused=false;
function showOffer(next){offer=(next+offers.length)%offers.length;$('#offers-track').style.transform='translateX(-'+offer*100+'%)';offers.forEach((el,i)=>el.inert=i!==offer);$('#offer-position').textContent=(offer+1)+' / '+offers.length}
offers.forEach(el=>el.addEventListener('click',()=>setFilter('all',el.dataset.category)));
$('#offer-prev').onclick=()=>showOffer(offer-1);$('#offer-next').onclick=()=>showOffer(offer+1);
const area=$('.offers');for(const [on,value] of [['pointerenter',true],['pointerleave',false],['focusin',true],['focusout',false]])area.addEventListener(on,()=>offerPaused=value);
if(!matchMedia('(prefers-reduced-motion: reduce)').matches)setInterval(()=>{if(!offerPaused&&!document.hidden)showOffer(offer+1)},4500);
showOffer(0);
// Apenas demonstra o fluxo para a loja avaliar: não pede dados de pagamento, não envia nem cobra nada.
function showCheckout(total){const body=$('#modal-content');body.replaceChildren();$('#modal-title').textContent='Pagamento (demonstração)';
  const form=node('form','demo-pay');form.append(node('p','demo-warning','Demonstração: nenhum valor será cobrado e nenhum pedido será registrado.'));
  const list=node('ul');for(const line of listLines())list.append(node('li','',line));form.append(list,node('p','demo-total','Total de referência: '+brl.format(total/100)));
  const group=node('fieldset');group.append(node('legend','','Como o cliente vai pagar?'));
  for(const [i,label] of ['Pix','Cartão de crédito','Boleto','Na retirada'].entries()){const row=node('label');const input=node('input');input.type='radio';input.name='method';input.value=label;input.checked=i===0;row.append(input,node('span','',label));group.append(row)}
  const submit=node('button','primary','Simular pagamento');submit.type='submit';const back=node('button','secondary','Voltar ao carrinho');back.type='button';back.onclick=()=>showDialog('cart');form.append(group,submit,back);
  form.onsubmit=e=>{e.preventDefault();const method=new FormData(form).get('method');$('#modal-title').textContent='Demonstração concluída';
    const done=node('button','primary','Fechar');done.type='button';done.onclick=()=>$('#modal').close();
    body.replaceChildren(node('p','demo-warning','Nada foi cobrado. Este é só um exemplo de como vai ficar.'),node('p','','Forma escolhida: '+method+' · Total: '+brl.format(total/100)),node('p','muted','Na loja real, o cliente paga pelo Mercado Pago e o pedido é liberado depois da confirmação.'),done)};
  body.append(form);
}
function showDialog(type){const modal=$('#modal'),body=$('#modal-content');body.replaceChildren();$('#modal-title').textContent={cart:'Seu carrinho',account:'Minha conta',admin:'Painel / PDV'}[type];
 if(type==='cart'){if(!cart.size)body.append(node('p','','Seu carrinho está vazio. Escolha os materiais na loja.'));else{const lines=[];for(const [i,q] of cart){const [name,unit,,image]=items.get(i);const qty=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(q);const line=node('div','quote-line');const thumb=node('img','quote-thumb');thumb.src=src(image);thumb.alt='';line.append(thumb,node('span','',name+' — '+qty+' ('+unit+')'));const remove=node('button','','Remover');remove.onclick=()=>{cart.delete(i);saveState();updateQuoteSummary();showDialog('cart')};line.append(remove);body.append(line);lines.push(name+' — '+qty+' ('+unit+')')}const label=node('label','delivery','Como quer receber?');const delivery=node('select');for(const t of ['Entrega na obra','Retirada na loja'])delivery.append(node('option','',t));label.append(delivery);const a=node('a','primary','Fazer pedido pelo WhatsApp');const link=()=>a.href=wa+'?text='+encodeURIComponent(notebook('Novo pedido',['Olá! Quero fazer este pedido.',bullets('Itens',lines),field('Recebimento',delivery.value)]));delivery.onchange=link;link();a.target='_blank';a.rel='noopener noreferrer';if(window.CONSTRUIR_SERVER_URL&&/^https:\/\//.test(window.CONSTRUIR_SERVER_URL)){const buy=node('a','primary','Ir à loja de compra online');buy.href=window.CONSTRUIR_SERVER_URL.replace(/\/$/,'')+'/catalogo';body.append(buy,node('p','muted','Selecione os produtos e quantidades reais no catálogo da loja online. A lista de categorias desta apresentação não é um pedido.'));}const totals = Array.from(cart, ([sku, qty]) => {
  const product = items.get(sku)[5];
  return product ? Math.round(qty * product.priceCents) : null;
});if(totals.every(total => total !== null)) body.append(node('p','price-note','Subtotal estimado: '+brl.format(totals.reduce((sum,total)=>sum+total,0)/100)));
if(totals.every(total => total !== null)){const pay=node('button','primary','Pagar pelo site (demonstração)');pay.type='button';pay.onclick=()=>showCheckout(totals.reduce((sum,total)=>sum+total,0));body.append(pay)}
body.append(label,a,node('p','muted','Sem cadastro. O pagamento pelo site é uma demonstração: nada é cobrado. O pedido real é enviado pelo WhatsApp.'))}}
 else{if(type==='admin'){const local=node('a','primary','Abrir caixa (PDV local)');local.href='../local/#pdv';body.append(local,node('p','muted','Produtos, estoque, pedidos e caixa salvos neste navegador. Para receber compras de outros dispositivos, conecte o servidor da loja.'));}const base=window.CONSTRUIR_SERVER_URL; if(base&&/^https:\/\//.test(base)){if(type==='admin'){for(const [label,path] of [['Painel administrativo','/admin'],['Frente de caixa (PDV)','/admin/pdv']]){const a=node('a','primary',label);a.href=base.replace(/\/$/,'')+path;body.append(a);}}else{const a=node('a','primary','Acessar minha conta');a.href=base.replace(/\/$/,'')+'/conta';body.append(a);}}else{body.append(node('p','',type==='admin'?'O caixa local pode ser usado acima. Pagamento online e compartilhamento entre dispositivos dependem do servidor da loja.':'Para a conta de clientes e pagamentos online, configure a conexão com o servidor da loja.'));}}if(!modal.open)modal.showModal();}
document.querySelectorAll('[data-dialog]').forEach(b=>b.onclick=()=>showDialog(b.dataset.dialog));$('#close-modal').onclick=()=>$('#modal').close();render();
function calculate(type,values){const l=Number(values.length),w=Number(values.width),d=Number(values.depth),r=Number(values.runs),extra=Number(values.waste);if(!Number.isFinite(l)||l<=0||!Number.isFinite(extra)||extra<0||extra>100)return NaN;let base;if(type==='volume')base=w>0&&d>0?l*w*d/100:NaN;else if(type==='area')base=w>0?l*w:NaN;else if(type==='linear')base=Number.isInteger(r)&&r>0?l*r:NaN;else return NaN;return base*(1+extra/100)}
document.querySelectorAll('[data-calc]').forEach(form=>{const type=form.dataset.calc;form.id='calc-'+type;const transfer=node('button','outline-button','Usar no orçamento →');transfer.type='button';form.append(transfer);const update=()=>{const result=calculate(type,Object.fromEntries(new FormData(form)));transfer.disabled=!form.checkValidity()||!Number.isFinite(result)||result<=0;const unit={volume:'m³',area:'m²',linear:'m'}[type];form.querySelector('output').textContent=Number.isFinite(result)?new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(result)+' '+unit:'Informe medidas válidas.'};form.addEventListener('submit',e=>{e.preventDefault();update()});form.addEventListener('input',update);transfer.onclick=()=>{const result=calculate(type,Object.fromEntries(new FormData(form)));if(!form.checkValidity()||!Number.isFinite(result)||result<=0)return;const label={volume:'Volume estimado',area:'Área estimada',linear:'Comprimento estimado'}[type];const unit={volume:'m³',area:'m²',linear:'m'}[type];const field=$('#quote-form').elements.materials;field.value+=(field.value.trim()?'\n':'')+label+': '+new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(result)+' '+unit+' (com margem).';location.hash='orcamento';};update()});

const routes=['inicio','materiais','orcamento','calculadora','ofertas','sobre','contato'];
function listLines(){return Array.from(cart,([i,q])=>items.get(i)[0]+' — '+new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(q)+' ('+items.get(i)[1]+')');}
function updateQuoteSummary(){const lines=listLines();$('#quote-list-summary').textContent=lines.length?'Materiais adicionados: '+lines.join('; '):'Nenhum material adicionado pelo catálogo. Você também pode informar os materiais acima.';}
function route(){const hash=location.hash.slice(1);const target=hash.startsWith('calc-')?'calculadora':hash==='departamentos'?'materiais':routes.includes(hash)?hash:'inicio';document.querySelectorAll('[data-view]').forEach(v=>v.hidden=v.dataset.view!==target);document.body.dataset.route=target;document.querySelectorAll('.nav-row>a').forEach(a=>{if(a.getAttribute('href')==='#'+target)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});if(target==='orcamento')updateQuoteSummary();if(hash.startsWith('calc-')){const el=document.getElementById(hash);if(el)el.scrollIntoView({block:'start'});else window.scrollTo(0,0);}else window.scrollTo(0,0);}
window.addEventListener('hashchange',route);route();
const setMenu=open=>{$('#main-nav').classList.toggle('open',open);$('#menu-toggle').setAttribute('aria-expanded',String(open))};
$('#menu-toggle').onclick=()=>setMenu(!$('#main-nav').classList.contains('open'));
$('#main-nav').addEventListener('click',e=>{if(e.target.closest('a,.dropdown button'))setMenu(false)});
window.addEventListener('hashchange',()=>setMenu(false));
// Voltar: conta as telas abertas dentro do site; quem chegou por um link direto volta para o início.
let depth=history.state?.depth||0;
window.addEventListener('hashchange',()=>{if(history.state?.depth===undefined){depth+=1;history.replaceState({depth},'')}else depth=history.state.depth});
$('#back-button').onclick=()=>{if(depth>0)history.back();else location.hash='inicio'};
$('#quote-form').addEventListener('input',()=>{$('#quote-error').textContent=''});
$('#quote-form').addEventListener('submit',e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));const lines=listLines();const text=String(f.materials||'').trim();if(!String(f.name||'').trim()||(!text&&!lines.length)){$('#quote-error').textContent='Informe seu nome e pelo menos um material ou adicione itens no catálogo.';return}$('#quote-error').textContent='';const message=notebook('Pedido de orçamento',['Olá! Gostaria de um orçamento.',field('Nome',String(f.name).trim()),field('Recebimento',f.delivery),field('CEP/bairro',String(f.location||'').trim()),bullets('Materiais informados',text.split(/\r?\n|;/).map(t=>t.trim()).filter(Boolean)),bullets('Lista do catálogo',lines)]);/* Um clique só: abre o WhatsApp direto; se o navegador bloquear a nova aba, abre nesta. */const url=wa+'?text='+encodeURIComponent(message);const tab=window.open(url,'_blank');if(tab)tab.opener=null;else location.href=url;});

$('#clear-filters').onclick=()=>{sort='default';$('#sort-order').value='default';setFilter();};$('#sort-order').onchange=e=>{sort=e.target.value;page=1;render();};document.querySelector('.skip-link').onclick=e=>{e.preventDefault();$('#main-content').focus();};

}

start().catch(() => {
  const status = document.querySelector('#result-count');
  if (status) status.textContent = 'Não foi possível carregar o catálogo. Recarregue a página.';
});
