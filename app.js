'use strict';
(() => {
  const $=s=>document.querySelector(s);
  const tabs=[...document.querySelectorAll('nav button')];
  const labels={new:'未学習',review:'復習',known:'覚えた'};
  const key='spi-vocab.v1';
  const records=window.cards||[];
  if(!records.length){
    $('main').textContent='カードを取得できませんでした。ページを再読み込みしてください。';
    $('#library').disabled=true;
    return;
  }
  const byWord=new Map(records.map(c=>[c.word,c]));
  const words=[...byWord.keys()];
  let stored={};
  try{stored=JSON.parse(localStorage.getItem(key))||{}}catch{$('#warning').hidden=false}
  const progress={meaning:stored.marks||{},reading:stored.readings||{}};
  let kind=stored.kind==='reading'?'reading':'meaning';
  const pins=new Set((Array.isArray(stored.pins)?stored.pins:[]).filter(w=>byWord.has(w)));
  let mode=stored.mode==='pinned'?'pinned':tabs.some(b=>b.dataset.mode===stored.mode)?stored.mode:'all';
  let shuffle=!!stored.shuffle;
  let deck=[],pos=0,back=false,end=false;
  const history=[];
  // Keep a snapshot of the source order while the learner works in short sets.
  let batch=null,subset=null;
  const validSet=a=>Array.isArray(a)&&a.length>0&&a.every(w=>byWord.has(w));
  const ordered=items=>words.filter(w=>items.includes(w));
  const scopeName=()=>subset?'検索結果':mode==='pinned'?'気になる':'';

  const status=w=>progress[kind][w]||'new';
  const pool=()=>words.filter(w=>mode==='all'||(mode==='pinned'?pins.has(w):mode===status(w)));
  function save(){
    try{
      localStorage.setItem(key,JSON.stringify({pins:[...pins],marks:progress.meaning,readings:progress.reading,kind,mode,shuffle,deck,pos,end,batch,subset}));
    }catch{$('#warning').hidden=false}
  }
  function mixWords(items){
    for(let i=items.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [items[i],items[j]]=[items[j],items[i]];
    }
    return items;
  }
  function reset(word,keepFirst=false,items=pool(),mix=shuffle){
    deck=mix?mixWords(items):items;
    if(keepFirst&&shuffle&&deck.includes(word))deck.unshift(...deck.splice(deck.indexOf(word),1));
    pos=Math.max(0,deck.indexOf(word));
    end=!deck.length;
    back=false;
    draw();
  }
  function setMode(name,word){
    batch=subset=null;
    mode=name;
    reset(word,true);
  }
  function sliceBatch(start){
    batch={source:batch?.source||deck,start};
    reset(undefined,false,batch.source.slice(start,start+10),false);
  }
  $('#ten').onclick=()=>{
    checkpoint(true);
    if(!batch)return sliceBatch(pos);
    const source=batch.source;
    batch=null;
    reset(deck[pos],false,source.slice(),false);
  };
  $('#more button').onclick=()=>{
    const d=$('#definition');
    d.scrollBy({top:Math.max(36,d.clientHeight-56),behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
  };
  function more(){
    const d=$('#definition');
    $('#more').hidden=end||!back||d.scrollHeight-d.clientHeight-d.scrollTop<=8;
  }
  $('#definition').addEventListener('scroll',more,{passive:true});
  new ResizeObserver(more).observe($('#definition'));
  function togglePin(word){
    if(pins.has(word))pins.delete(word);else pins.add(word);
    $('#pin').setAttribute('aria-pressed',pins.has(deck[pos]));
    save();
  }
  $('#pin').onclick=()=>{if(!end)togglePin(deck[pos])};
  function draw(){
    $('#ten').hidden=end||back||(!batch&&deck.length<=10);
    $('#ten').setAttribute('aria-pressed',!!batch);
    $('#ten').textContent=batch?'区切り解除':'10語ずつ';
    $('#ten').setAttribute('aria-label',batch?'10語ずつの練習を解除':'この語から10語ずつ練習');
    $('#face').classList.remove('rated');

    $('#pin').hidden=end;
    $('#pin').setAttribute('aria-pressed',!end&&pins.has(deck[pos]));
    $('#recorded').hidden=true;
    $('#undo').classList.remove('recent');
    const reading=kind==='reading';
    const reveal=reading?'読みを見る':'意味を見る';
    $('#practice').hidden=back&&!end;
    document.body.classList.toggle('reading-mode',reading);
    for(const b of $('#practice').children)b.setAttribute('aria-pressed',b.dataset.kind===kind);
    $('#reveal span').textContent=reveal;
    $('#undo span').textContent=history.at(-1)?.sortOnly?'元の位置へ':'判定を戻す';
    const count={new:0,review:0,known:0};
    words.forEach(w=>count[status(w)]++);
    $('#count').textContent=count.known+' / '+words.length+' 語';
    $('#percent').textContent=Math.floor(100*count.known/words.length)+'%';
    const topic=reading?'読み':'意味';
    $('#meter').textContent=topic+' '+(count.known&&count.known*100<words.length?'<1%':$('#percent').textContent);
    $('progress').setAttribute('aria-label',topic+'で覚えた '+$('#count').textContent+'、'+$('#percent').textContent);
    $('progress').max=words.length;
    $('progress').value=count.known;
    for(const b of tabs){
      const k=b.dataset.mode;
      b.setAttribute('aria-pressed',k===mode);
      b.querySelector('small').textContent=k==='all'?words.length:count[k];
    }
    $('#shuffle').setAttribute('aria-pressed',shuffle);
    $('#shuffle').disabled=end;
    $('#shuffle span').textContent=shuffle?'順番に戻す':'シャッフル';
    $('#undo').disabled=!history.length;
    $('#position').textContent=deck.length?(pos+1)+' / '+deck.length:'';
    $('#position').dataset.label=scopeName();
    $('#prev').disabled=$('#next').disabled=end;
    $('#card').hidden=end;
    $('#end').hidden=!end;
    $('#front').hidden=end||!back;
    $('#restart').hidden=!end;
    const last=!end&&pos===deck.length-1;
    $('#next').lastChild.textContent=last?'終了へ':'次へ';
    $('#next').setAttribute('aria-label',last?'終了へ':'次のカード');
    if(end){
      $('#reveal').hidden=$('#review').hidden=$('#known').hidden=true;
      const empty=!deck.length;
      $('#end h2').textContent=empty?({pinned:'気になる語はありません',review:'復習する単語はありません',known:'まだ覚えた単語はありません',new:'すべて学習済みです'})[mode]:'このセットは終了です';
      $('#end p').textContent=empty&&mode==='review'?reveal.slice(0,-2)+'見た後に「復習する」を押すと、ここで練習できます。':'全'+words.length+'語のうち、覚えた語は'+count.known+'語、復習は'+count.review+'語です。';
      $('#end').classList.toggle('result',!empty);
      const remaining=deck.filter(w=>status(w)==='new');
      const review=deck.filter(w=>status(w)==='review');
      const known=deck.length-review.length-remaining.length;
      const restart=$('#restart');
      if(!empty){
        $('#end h2').textContent=batch?deck.length+'語、ひと区切り':known===deck.length?'すべて覚えました':remaining.length?'ひと通り見ました':'ひと回りしました';
        $('#end p').replaceChildren();
        for(const [name,n] of [['覚えた',known],['復習',review.length],['未学習',remaining.length]]){
          const stat=document.createElement('span'),value=document.createElement('strong');
          value.textContent=n;
          stat.append(value,name);$('#end p').append(stat);
        }
      }
      if(batch&&batch.start+deck.length<batch.source.length){
        const start=batch.start+deck.length;
        restart.textContent='次の'+Math.min(10,batch.source.length-start)+'語へ';
        restart.onclick=()=>sliceBatch(start);
      }else if(batch){
        restart.textContent='通常の練習に戻る';
        restart.onclick=()=>setMode(mode);
      }else if(remaining.length||review.length){
        const pending=remaining.length?remaining:review;
        restart.textContent=(remaining.length?'未学習の':'復習する')+pending.length+'語をもう一度';
        restart.onclick=()=>{
          if(!subset&&mode!=='pinned')mode=remaining.length?'new':'review';
          reset(undefined,false,pending.slice());
        };
      }else{
        const next=empty?'all':count.review?'review':count.new?'new':'all';
        restart.textContent=next==='review'?'復習 '+count.review+'語を練習':next==='new'?'未学習へ進む':'すべての語から始める';
        restart.onclick=()=>setMode(next);
      }
    }else{
      const c=byWord.get(deck[pos]);
      $('#prev').disabled=pos===0;
      const state=status(c.word);
      $('#badge').dataset.state=state;
      $('#badge').textContent=labels[state];
      $('#word').textContent=c.word;
      $('#word').classList.toggle('short',c.word.length<=2);
      $('#word').classList.toggle('long',c.word.length>=5);
      $('#reading').textContent=back||!reading?c.reading:'';
      $('#meaning').textContent=back?c.meaning:'';
      const example=$('#example');
      example.replaceChildren();
      if(back){
        const at=c.example.indexOf(c.word);
        if(at<0)example.textContent=c.example;
        else{
          const mark=document.createElement('mark');
          mark.textContent=c.word;
          example.append(c.example.slice(0,at),mark,c.example.slice(at+c.word.length));
        }
      }
      $('#definition').hidden=!back;
      $('#definition').scrollTop=0;
      $('#card').classList.toggle('back',back);
      $('#card').setAttribute('aria-label',back?[c.word,c.reading,c.meaning,'例文',c.example,'単語に戻る'].join('。'):c.word+'。'+(reading?'':c.reading+'。')+reveal);
      if(scopeName())$('#card').setAttribute('aria-label',scopeName()+'。'+$('#card').getAttribute('aria-label'));
      const verb=matchMedia('(pointer:fine)').matches?'クリック':'タップ';
      $('#prompt').textContent=verb+(back?'して単語に戻る':'して'+reveal);
      $('#reveal').hidden=back;
      $('#review').hidden=$('#known').hidden=!back;
      const face=$('#face');
      face.classList.remove('animate');
      void face.offsetWidth;
      face.classList.add('animate');
    }
    more();save();
  }
  function flip(){
    if(end)return;
    back=!back;
    draw();
  }
  function step(delta){
    if(end||pos+delta<0)return;
    if(pos+delta===deck.length)end=true;
    else pos+=delta;
    back=false;
    draw();
  }
  for(const b of $('#practice').children)b.onclick=()=>{
    if(kind===b.dataset.kind)return;
    kind=b.dataset.kind;
    batch=null;
    reset(end?undefined:deck[pos],true,subset?.slice()||pool());
  };
  function checkpoint(sortOnly){
    history.push({kind,mode,shuffle,batch,subset,deck,pos,back,sortOnly,before:status(deck[pos])});
    if(history.length>50)history.shift();
  }
  function rate(value){
    if(end||!back)return;
    const w=deck[pos];
    checkpoint(false);
    progress[kind][w]=value;
    step(1);
    $('#undo').classList.add('recent');
    {
      const message=$('#recorded');
      const term=document.createElement('span');
      term.textContent=w;
      message.replaceChildren('前の語　',term,' → '+labels[value]);
      if(!end)$('#face').classList.add('rated');
      message.dataset.state=value;
      message.hidden=false;
    }
  }
  $('#undo').onclick=()=>{
    const old=history.pop();
    if(!old)return;
    ({kind,mode,shuffle,batch,subset,deck,pos,back}=old);
    if(!old.sortOnly)progress[kind][deck[pos]]=old.before;
    end=false;
    draw();
  };
  for(const b of tabs)b.onclick=()=>setMode(b.dataset.mode);
  $('#shuffle').onclick=()=>{
    checkpoint(true);shuffle=!shuffle;
    const current=deck[pos];
    const rearrange=items=>shuffle?mixWords(items.slice()):ordered(items);
    const next=rearrange(deck);
    if(shuffle)next.unshift(...next.splice(next.indexOf(current),1));
    if(batch){
      const {source,start}=batch;
      const tail=rearrange(source.slice(start+deck.length));
      batch={start,source:[...source.slice(0,start),...next,...tail]};
    }
    reset(current,false,next,false);
  };
  $('#front').onclick=()=>{flip();$('#card').focus({preventScroll:true})};
  // Ignore rapid repeat taps when the same space becomes a different action.
  let lastTap=null;
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('.actions'))lastTap=null;
  },true);
  $('.actions').addEventListener('click',e=>{
    if(e.pointerType!=='touch'||!e.target.closest('button'))return;
    if(lastTap&&e.timeStamp-lastTap.time<300&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<30){
      e.stopPropagation();
      return;
    }
    lastTap={time:e.timeStamp,x:e.clientX,y:e.clientY};
  },true);
  $('#card').onclick=$('#reveal').onclick=flip;
  const card=$('#card');
  let touch=null;
  card.addEventListener('touchstart',e=>{
    touch=e.touches.length===1?e.touches[0]:null;
  },{passive:true});
  card.addEventListener('touchcancel',()=>{touch=null},{passive:true});
  card.addEventListener('touchend',e=>{
    if(!touch||e.touches.length)return;
    const dx=e.changedTouches[0].clientX-touch.clientX;
    const dy=e.changedTouches[0].clientY-touch.clientY;
    touch=null;
    if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*2){
      e.preventDefault();
      step(dx<0?1:-1);
    }
  },{passive:false});
  $('#prev').onclick=()=>step(-1);
  $('#next').onclick=()=>step(1);
  $('#review').onclick=()=>rate('review');
  $('#known').onclick=()=>rate('known');
  function kana(str){
    return str.normalize('NFKC').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).toLowerCase();
  }
  function highlight(node,value,query){
    const normalized=kana(value);
    if(!query||!normalized.includes(query))return;
    const offsets=[0];
    let prefix='';
    for(const ch of value){
      prefix+=ch;
      offsets[kana(prefix).length]=prefix.length;
    }
    node.replaceChildren();
    let from=0;
    for(let i=normalized.indexOf(query);i>=0;i=normalized.indexOf(query,i+query.length)){
      const start=offsets[i],stop=offsets[i+query.length];
      if(start==null||stop==null)continue;
      const mark=document.createElement('mark');
      mark.textContent=value.slice(start,stop);
      node.append(value.slice(from,start),mark);
      from=stop;
    }
    node.append(value.slice(from));
  }
  let scope='all';
  for(const tab of tabs){
    const filter=document.createElement('button');
    filter.textContent=tab.firstChild.textContent.trim();
    filter.dataset.scope=tab.dataset.mode;
    filter.onclick=()=>{scope=filter.dataset.scope;search()};
    $('#scope').append(filter);
  }
  const pinned=document.createElement('button');
  pinned.textContent='気になる';
  pinned.dataset.scope='pinned';
  pinned.onclick=()=>{scope='pinned';search()};
  $('#scope').append(pinned);
  const covers=new Set();
  for(const b of $('#covers').children)b.onclick=()=>{
    const field=b.dataset.cover;
    if(covers.has(field))covers.delete(field);else covers.add(field);
    const y=$('#results').scrollTop;
    search();$('#results').scrollTop=y;
  };
  function search(){
    for(const b of $('#covers').children)b.setAttribute('aria-pressed',covers.has(b.dataset.cover));
    for(const filter of $('#scope').children)filter.setAttribute('aria-pressed',filter.dataset.scope===scope);
    const box=$('#results'),query=kana($('input').value.trim());
    box.replaceChildren();
    const matches=[];
    for(const c of records){
      if(scope==='pinned'?!pins.has(c.word):scope!=='all'&&status(c.word)!==scope)continue;
      if(query&&!kana([c.word,c.reading,c.meaning].join(' ')).includes(query))continue;
      matches.push(c.word);
      const b=document.createElement('button');
      const entry=document.createElement('span');
      entry.textContent=c.word;
      const reading=document.createElement('small');
      reading.textContent=c.reading;
      const badge=document.createElement('b');
      badge.textContent=labels[status(c.word)];
      badge.dataset.state=status(c.word);
      highlight(entry,c.word,query);
      highlight(reading,c.reading,query);
      entry.append(reading);
      const definition=document.createElement('span');
      definition.textContent=c.meaning;
      highlight(definition,c.meaning,query);
      entry.append(definition);
      b.append(entry,badge);
      const row=document.createElement('div');
      row.className='entry';
      const pin=document.createElement('button');
      pin.className='save-word';
      pin.append($('#pin svg').cloneNode(true));
      pin.setAttribute('aria-label',c.word+'を気になる語に登録');
      pin.setAttribute('aria-pressed',pins.has(c.word));
      pin.onclick=()=>{
        togglePin(c.word);
        pin.setAttribute('aria-pressed',pins.has(c.word));
        if(scope==='pinned')updateMatches();
      };
      row.append(b,pin);
      function conceal(field,node){
        if(!covers.has(field))return;
        node.classList.add('concealed');
        node.setAttribute('aria-hidden','true');
      }
      conceal('reading',reading);conceal('meaning',definition);
      const name=()=>b.setAttribute('aria-label',[c.word,reading.classList.contains('concealed')?'読み非表示':c.reading,definition.classList.contains('concealed')?'意味非表示':c.meaning,badge.textContent].join('、'));
      name();
      b.setAttribute('aria-expanded','false');
      b.onclick=()=>{
        const open=box.querySelector('button[aria-expanded=true]');
        if(open){
          open.setAttribute('aria-expanded','false');
          open.parentElement.querySelector('.preview').remove();
          if(open===b)return;
        }
        const hidden=b.querySelector('.concealed');
        if(hidden){
          hidden.classList.remove('concealed');
          hidden.removeAttribute('aria-hidden');
          name();return;
        }
        const preview=document.createElement('div');
        preview.className='preview';
        const example=document.createElement('p');
        example.textContent='例文　'+c.example;
        const start=document.createElement('button');
        start.textContent='この語から練習';
        start.onclick=()=>{
          $('dialog').close();
          if(!end)checkpoint(true);
          setMode('all',c.word);
        };
        preview.append(example,start);
        b.setAttribute('aria-expanded','true');
        row.append(preview);
        preview.scrollIntoView({block:'nearest'});
      };
      box.append(row);
    }
    function updateMatches(){
      const items=scope==='pinned'?matches.filter(w=>pins.has(w)):matches;
      const practice=$('#study-matches button');
      $('#covers').hidden=!items.length;
      $('#study-matches').hidden=(!query&&!['review','pinned'].includes(scope))||!items.length;
      const title=document.createElement('small');
      title.textContent=query?'検索結果':scope==='pinned'?'気になる':(kind==='reading'?'読み':'意味')+'の復習';
      practice.replaceChildren(title,items.length+'語を練習');
      practice.onclick=()=>{
        if(!end)checkpoint(true);
        $('dialog').close();
        mode=scope;batch=null;subset=query?items.slice():null;
        reset(undefined,false,items.slice());
      };
      $('#hits').textContent=items.length+' 語';
    }
    updateMatches();
    const note=document.createElement('p');
    if(!matches.length){
      const elsewhere=query&&scope!=='all'&&records.some(c=>kana([c.word,c.reading,c.meaning].join(' ')).includes(query));
      note.textContent=query?'「'+$('input').value.trim()+'」は見つかりません':scope==='pinned'?'しおりを押すと、ここに追加されます。':'この範囲に単語はありません。';
      const clear=document.createElement('button');
      clear.className='clear-search';
      clear.textContent=elsewhere?'すべてから探す':query?'検索を消す':'すべての単語を見る';
      clear.onclick=()=>{
        if(elsewhere||!query)scope='all';else $('input').value='';
        search();
      };
      box.append(note,clear);
    }else{
      note.textContent='学習記録はこのブラウザに保存されます';
      box.append(note);
    }
    box.scrollTop=0;
  }
  let scrollPosition=0;
  $('#results').addEventListener('scroll',()=>{
    if($('dialog').open)scrollPosition=$('#results').scrollTop;
  },{passive:true});
  $('#library').onclick=()=>{
    covers.clear();
    const previous=scrollPosition;
    search();
    $('dialog').showModal();
    $('#results').scrollTop=previous;
    if(matchMedia('(pointer:fine)').matches)$('input').focus();
  };
  $('input').oninput=search;
  $('input').onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();e.target.blur()}
  };
  const viewport=window.visualViewport;
  function fitLibrary(){
    if(!viewport||viewport.scale!==1)return;
    const dialog=$('dialog');
    dialog.style.setProperty('--available',viewport.height+'px');
    dialog.style.setProperty('--keyboard',Math.max(0,innerHeight-viewport.height-viewport.offsetTop)+'px');
  }
  viewport?.addEventListener('resize',fitLibrary);
  viewport?.addEventListener('scroll',fitLibrary);
  fitLibrary();
  document.addEventListener('keydown',e=>{
    if($('dialog').open||e.metaKey||e.ctrlKey||e.altKey||e.repeat)return;
    if(e.key===' '&&!end&&!e.target.closest('button:not(#card)')){e.preventDefault();flip()}
    if(e.key==='ArrowRight')step(1);
    if(e.key==='ArrowLeft')step(-1);
    if(e.key==='1')rate('review');
    if(e.key==='2')rate('known');
  });
  if(Array.isArray(stored.deck)&&stored.deck.length&&stored.deck.every(w=>byWord.has(w))&&stored.deck[stored.pos]&&(mode!=='all'||words.length===stored.deck.length||validSet(stored.subset)||validSet(stored.batch?.source))){
    if(validSet(stored.subset))subset=stored.subset;
    if(validSet(stored.batch?.source)&&Number.isInteger(stored.batch.start))batch=stored.batch;
    deck=stored.deck;
    pos=stored.pos;
    end=stored.end;
    draw();
  }else reset();
})();
