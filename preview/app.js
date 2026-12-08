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
function render(filter){const host=document.querySelector('#cards');host.replaceChildren();for(const [name,unit,cat,image,calc] of items){if(filter!=='all'&&filter!==cat)continue;const card=document.createElement('article');card.className='card';const img=document.createElement('img');img.src='../src/assets/images/'+image;img.alt=name;img.loading='lazy';const body=document.createElement('div');const heading=document.createElement('h3');heading.textContent=name;const detail=document.createElement('p');detail.textContent=unit;body.append(heading,detail);if(calc){const a=document.createElement('a');a.href='#calc-'+calc;a.textContent='Calcular medida ›';body.append(a)}card.append(img,body);host.append(card)}}
document.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-filter]').forEach(c=>c.setAttribute('aria-pressed',String(c===b)));render(b.dataset.filter)}));render('all');
function calculate(type,values){const l=Number(values.length),w=Number(values.width),d=Number(values.depth),r=Number(values.runs),extra=Number(values.waste);if(!Number.isFinite(l)||l<=0||!Number.isFinite(extra)||extra<0||extra>100)return NaN;let base;if(type==='volume')base=w>0&&d>0?l*w*d/100:NaN;else if(type==='area')base=w>0?l*w:NaN;else if(type==='linear')base=Number.isInteger(r)&&r>0?l*r:NaN;else return NaN;return base*(1+extra/100)}
document.querySelectorAll('[data-calc]').forEach(form=>{const type=form.dataset.calc;form.id='calc-'+type;const update=()=>{const result=calculate(type,Object.fromEntries(new FormData(form)));const unit={volume:'m³',area:'m²',linear:'m'}[type];form.querySelector('output').textContent=Number.isFinite(result)?new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(result)+' '+unit:'Informe medidas válidas.'};form.addEventListener('submit',e=>{e.preventDefault();update()});form.addEventListener('input',update);update()});
