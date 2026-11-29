// Shared by the public menu and the downloadable customer edition.
export function wireGuest(root,menu){
  const basket=new Map();
  let category='';
  const cards=[...root.querySelectorAll('[data-guest-item]')];
  const summary=root.querySelector('#selection');
  const search=root.querySelector('#search-menu');
  const budget=root.querySelector('#budget-menu');
  const normalize=text=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const money=n=>new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(n);
  function filter(){
    const query=normalize(search.value.trim());
    let visible=0;
    for(const card of cards){
      const i=menu.items[Number(card.dataset.guestItem)];
      card.hidden=!!((category&&category!==i.category)||(budget.value&&i.price>Number(budget.value))||!normalize([i.name,i.category,i.description||''].join(' ')).includes(query));
      if(!card.hidden)visible++;
    }
    root.querySelector('.zero-results').hidden=visible>0;
  }
  function node(tag,text){const el=document.createElement(tag);el.textContent=text;return el;}
  function recap(){
    summary.replaceChildren();
    if(!basket.size)return;
    summary.append(node('h3','Mi selección'));
    let amount=0;
    const lines=[];
    for(const [id,qty] of basket){
      const i=menu.items[id],line=qty+' × '+i.name;
      lines.push(line);amount+=i.price*qty;
      const row=document.createElement('div');row.className='row';
      const minus=node('button','−');minus.dataset.drop=id;minus.setAttribute('aria-label','Quitar una unidad de '+i.name);
      row.append(node('b',line),node('span',money(i.price*qty)),minus);summary.append(row);
    }
    const total=node('div','Total estimado ');total.className='sum';total.append(node('strong',money(amount)));summary.append(total);
    if(menu.phone){
      const message=['Hola, quisiera consultar disponibilidad en '+menu.name,...lines,'Total estimado: '+money(amount)].join('\n');
      const a=node('a','Consultar pedido por WhatsApp ↗');
      a.className='menu-anchor';a.href='https://wa.me/'+menu.phone+'?text='+encodeURIComponent(message);
      a.target='_blank';a.rel='noopener noreferrer';summary.append(a);
    }
  }
  root.querySelector('.menu-search').addEventListener('submit',e=>e.preventDefault());
  root.querySelector('.menu-search').addEventListener('input',filter);
  root.addEventListener('click',event=>{
    const b=event.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-category')){
      category=b.dataset.category;
      root.querySelectorAll('[data-category]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));
      filter();return;
    }
    if(!b.hasAttribute('data-pick')&&!b.hasAttribute('data-drop'))return;
    const adding=b.hasAttribute('data-pick'),id=Number(adding?b.dataset.pick:b.dataset.drop);
    const qty=Math.min(99,(basket.get(id)||0)+(adding?1:-1));
    if(qty>0)basket.set(id,qty);else basket.delete(id);
    recap();
    root.querySelector('.guest-status').textContent=menu.items[id].name+' · '+qty+' en tu selección.';
  });
  filter();
}
