const SUIT=['萬','筒','索'];
const HONORS=['東','南','西','北','白','發','中'];

function normalize(value){
 if(value&&typeof value==='object')value=value.tile??value.id??value.type??value.label;
 if(value!=null&&Number.isInteger(Number(value))&&String(value).trim()!==''){
  const tile=Number(value);if(tile>=0&&tile<=36)return tile;
 }
 const match=String(value??'').match(/^([mps])([0-9])$/);
 if(match){const suit={m:0,p:1,s:2}[match[1]],rank=Number(match[2]);return rank===0?34+suit:suit*9+rank-1;}
 return -1;
}
const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function tileLabel(value){
 const tile=normalize(value);if(tile<0)return '不明な牌';
 const type=tile<34?tile:[4,13,22][tile-34];
 if(type<27)return `${tile>=34?'赤5':type%9+1}${SUIT[Math.floor(type/9)]}`;
 return HONORS[type-27];
}

const DIGITS=['一','二','三','四','五','六','七','八','九'];
const INK='#172825', GREEN='#3a645a', RED='#ad4137';
const marks=[
  [[32,35]], [[32,20],[32,49]], [[19,20],[32,35],[45,50]],
  [[20,20],[44,20],[20,49],[44,49]],
  [[19,20],[45,20],[32,35],[19,50],[45,50]],
  [[21,17],[43,17],[21,35],[43,35],[21,53],[43,53]],
  [[15,16],[32,16],[49,16],[21,36],[43,36],[21,54],[43,54]],
  [[20,13],[44,13],[20,27],[44,27],[20,42],[44,42],[20,56],[44,56]],
  [[16,16],[32,16],[48,16],[16,35],[32,35],[48,35],[16,54],[32,54],[48,54]]
];
const images=new Map();

function textMark(text, y, size, color){
  return `<text x="32" y="${y}" dominant-baseline="central" text-anchor="middle" font-family="Hiragino Mincho ProN,Yu Mincho,Noto Serif CJK JP,Noto Sans CJK JP,serif" font-size="${size}" font-weight="700" fill="${color}">${text}</text>`;
}
function face(tile){
  if(tile<0)return '<path d="M25 35h14" stroke="#697374" stroke-width="2" stroke-linecap="round"/>';
  const type=tile<34?tile:[4,13,22][tile-34], rank=type%9+1;
  const red=tile>=34;
  if(type>=27){
    if(type===31)return '<rect x="12" y="13" width="40" height="43" rx="5" fill="none" stroke="#55746e" stroke-width="3"/><rect x="16" y="17" width="32" height="35" rx="3" fill="none" stroke="#a9b9a8"/>';
    return textMark(HONORS[type-27],36,39,type===32?GREEN:type===33?RED:INK);
  }
  if(type<9)return textMark(DIGITS[rank-1],22,28,red?RED:INK)+textMark('萬',48,26,RED);
  if(type<18){
    const radius=rank===1?16:rank<=4?8.5:6.2;
    return marks[rank-1].map(([x,y],i)=>{
      const color=red||rank===5&&i===2||rank===7&&i<3||rank===9&&i>=3&&i<6?RED:(i%2===0?GREEN:INK);
      return `<g fill="none" stroke="${color}"><circle cx="${x}" cy="${y}" r="${radius}" stroke-width="${rank===1?3.4:2.3}"/><circle cx="${x}" cy="${y}" r="${radius*.61}" stroke-width="1.3"/><circle cx="${x}" cy="${y}" r="${radius*.24}" fill="${color}" stroke="none"/></g>`;
    }).join('');
  }
  if(rank===1){
    return '<path d="M13 52c12-3 17-10 20-22l5-9 10 2-5 6 4 8c1 10-9 17-23 16l-10 6 1-5z" fill="#336252"/><path d="M21 48c7-7 11-11 21-11-3 9-11 13-21 11z" fill="#b2c7a9"/><path d="M37 24h12l6 2-8 3" fill="#ad4137"/><circle cx="43" cy="24" r="1.6" fill="#192822"/><path d="M16 33c-3-7 2-12 9-15-2 5-3 10-9 15zm-2 24 37-2" fill="none" stroke="#557e65" stroke-width="2.5" stroke-linecap="round"/>';
  }
  const stem=rank<=4?17:rank<=7?11:10;
  return marks[rank-1].map(([x,y],i)=>{
    const color=red||rank===5&&i===2||rank===7&&i<3?RED:GREEN;
    return `<g transform="translate(${x} ${y})" fill="none" stroke="${color}" stroke-linecap="round"><path d="M0 ${-stem/2}v${stem}" stroke-width="5"/><path d="M-3 ${-stem*.32}h6m-6 ${stem*.64}h6" stroke-width="1.9"/><path d="M-1 ${-stem*.29}v${stem*.48}" stroke="#fbf5dd" stroke-opacity=".62" stroke-width="1"/></g>`;
  }).join('');
}

function artwork(tile, back){
  const key=back?'back':tile;
  if(!images.has(key)){
    const surface=back
      ? '<rect x="4" y="2" width="56" height="67" rx="6" fill="url(#glaze)" stroke="#668f79"/><rect x="9" y="7" width="46" height="57" rx="4" fill="none" stroke="#b2c3a3" stroke-opacity=".72"/><path d="M18 41 32 26l14 15-14 10z M24 40l8-7 8 7-8 5z" fill="none" stroke="#afc6aa" stroke-width="1.4"/>'
      : `<rect x="4" y="2" width="56" height="67" rx="6" fill="url(#glaze)" stroke="#ded2ad"/><path d="M11 5h41" stroke="#fff" stroke-linecap="round"/>${face(tile)}${tile>=34?'<path d="M48 58l3 3-3 3-3-3z" fill="#ad4137"/>':''}`;
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 80"><defs><linearGradient id="glaze" x2=".3" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="${back?'#426e5e':'#fffef8'}"/><stop offset="1" stop-color="${back?'#21463d':'#eae2c9'}"/></linearGradient></defs><rect x="4" y="5" width="56" height="72" rx="6" fill="${back?'#17392f':'#427465'}" stroke="#193c33"/><path d="M9 70h46v2H9z" fill="${back?'#69937a':'#c6b17f'}"/>${surface}</svg>`;
    images.set(key,`data:image/svg+xml,${encodeURIComponent(svg)}`);
  }
  return images.get(key);
}

export function renderTile(value,{compact=false,back=false}={}){
  const tile=normalize(value), label=back?'伏せた牌':tileLabel(value);
  const size=back?'tile-back':compact?'mj-tile-svg mj-tile-compact':'mj-tile-svg';
  return `<img class="${size}${tile<0&&!back?' mj-tile-invalid':''}" src="${artwork(tile,back)}" alt="${escape(label)}" aria-label="${escape(label)}" decoding="async" draggable="false">`;
}
