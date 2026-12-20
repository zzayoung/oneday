(function(){'use strict';
const L=window.OneDayLite,{C,icon}=L,E=C.esc;
const eventTypes=['生日','特殊事件'];
let city=L.read('calendar.weather.city'),recent=null,history=new Map();
const dailyWeather='weather_code,rain_sum,snowfall_sum,wind_gusts_10m_max';
L.userDayEvents=date=>L.store.data.cal.filter(row=>{
 const saved=C.day(row['标记日期']);
 return eventTypes.includes(row['标记类型'])&&(saved===date||row['每年重复']&&saved<date&&saved.slice(5)===date.slice(5));
});
L.dayWeather=date=>recent?.days.get(date)||history.get(date.slice(0,7))?.days.get(date);
async function weatherJson(host,path,params){
 const res=await fetch('https://'+host+'.open-meteo.com/'+path+'?'+new URLSearchParams(params),{signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw Error('天气服务暂时不可用');
 return res.json();
}
L.loadCalendarWeather=function(date){
 if(!city)return;
 const today=C.localDay(),cutoff=C.plusDays(today,-14),month=date.slice(0,7),first=month+'-01',last=C.plusDays(C.shiftMonth(first,1),-1);
 const place=city,common={latitude:city.latitude,longitude:city.longitude,timezone:city.timezone};
 const load=(cache,host,path,params)=>{
  weatherJson(host,path,params).then(({daily})=>{
   if(!Array.isArray(daily?.time))throw Error('天气数据暂不可用');
   for(const [i,value] of daily.time.entries()){
    if(!C.validDate(value))continue;
    const code=daily.weather_code?.[i],gust=daily.wind_gusts_10m_max?.[i];
    const snow=daily.snowfall_sum?.[i]>=.05||[71,73,75,77,85,86].includes(code);
    const rain=(daily.rain_sum?.[i]||0)+(daily.showers_sum?.[i]||0)>=.05||[51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99].includes(code);
    const wind=gust>=45,condition=snow?(rain?'雨雪':'下雪'):rain?'下雨':code===0?'晴天':code===1||code===2?'多云':code===3?'阴天':code===45||code===48?'雾':'';
    const label=[condition,wind&&'大风'].filter(Boolean).join(' · ');
    if(label||code!=null||daily.snowfall_sum?.[i]!=null||daily.rain_sum?.[i]!=null)cache.days.set(value,{label,known:true});
   }
  }).catch(()=>{cache.failed=true;}).finally(()=>{if(city===place){L.render();}});
 };
 if(last>=C.plusDays(today,-16)&&first<=C.plusDays(today,15)&&(!recent||recent.until<Date.now())){
  recent={until:Date.now()+1800000,days:new Map()};
  load(recent,'api','v1/forecast',{...common,daily:dailyWeather+',showers_sum',past_days:16,forecast_days:16});
 }
 if(first<=cutoff&&!history.has(month)){
  const cache={days:new Map()};history.set(month,cache);
  load(cache,'archive-api','v1/archive',{...common,daily:dailyWeather,start_date:first,end_date:last<cutoff?last:cutoff});
 }
};
L.openCalendarWeather=function(){
 L.dialog({title:'城市天气',body:'<div class="form-stack"><p class="hint">'+(city?'当前城市：'+E(city.name):'选择城市后，月历会自动显示天气效果。城市设置保存在本设备。')+'</p><form data-weather-search class="row"><input class="input" aria-label="城市名称" placeholder="输入城市名" maxlength="80" required><button class="button" type="submit">搜索</button></form><div data-city-results></div><p class="hint">天气来源 <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>。未来天气为预报。</p></div>',footer:city?'<button class="button" data-weather-off>关闭自动天气</button>':'',onMount:d=>{
  const update=value=>{city=value;recent=null;history=new Map();L.save('calendar.weather.city',city);L.render();d.close();};
  let choices=[];
  d.on('[data-weather-search]','submit',event=>{
   event.preventDefault();const form=event.currentTarget;
   L.run(async()=>{
    const name=form.querySelector('input').value.trim();if(name.length<2)throw Error('请输入至少两个字符');
    const data=await weatherJson('geocoding-api','v1/search',{name,count:8,language:'zh'});
    choices=(data.results||[]).filter(row=>Number.isFinite(row.latitude)&&Number.isFinite(row.longitude)&&row.timezone);
    const target=d.q('[data-city-results]');if(!target)return;
    target.innerHTML=choices.map((row,i)=>'<button class="menu-item" data-weather-choice="'+i+'">'+E([row.name,row.admin1,row.country].filter(Boolean).join(' · '))+'</button>').join('')||'<p class="hint">未找到城市，可试试拼音。</p>';
   },form.querySelector('button'));
  });
  d.element.addEventListener('click',e=>{const b=e.target.closest('[data-weather-choice]');if(b){const {name,latitude,longitude,timezone}=choices[Number(b.dataset.weatherChoice)];update({name,latitude,longitude,timezone});}});
  d.on('[data-weather-off]','click',()=>update(null));
 }});
};

L.openDayEvents=function(date){
 let editing=null;
 const dialog=L.dialog({title:date+' · 特殊事件',body:'<div class="form-stack"><div data-day-event-list></div><form class="form-stack" data-event-form><label class="form-label">事件名称<input class="input" maxlength="100" placeholder="例如 小林生日" required data-event-title></label><label class="form-label">类型<select class="input" data-event-type><option>特殊事件</option><option>生日</option></select></label><label class="row"><input type="checkbox" data-event-repeat> 每年重复</label><div class="row"><button type="submit" class="button primary" data-event-save>添加事件</button><button type="button" class="button" data-event-reset hidden>取消编辑</button></div></form></div>',onMount:d=>{
  const paint=()=>{d.q('[data-day-event-list]').innerHTML=L.userDayEvents(date).map(row=>'<div class="day-event-record"><div><strong>'+E(row['标记标题'])+'</strong><small>'+E(row['标记类型'])+(row['每年重复']?' · 每年重复':'')+'</small></div><div class="row"><button type="button" class="button" data-event-edit="'+E(C.id(row))+'">编辑</button><button type="button" class="button danger-text" data-event-delete="'+E(C.id(row))+'">删除</button></div></div>').join('')||'<p class="hint">这天还没有手动事件。</p>';};
  const edit=row=>{editing=row;d.q('[data-event-title]').value=row?.['标记标题']||'';d.q('[data-event-type]').value=row?.['标记类型']||'特殊事件';d.q('[data-event-repeat]').checked=!!row?.['每年重复'];d.q('[data-event-save]').textContent=row?'保存修改':'添加事件';d.q('[data-event-reset]').hidden=!row;};
  d.on('[data-event-reset]','click',()=>edit(null));
  d.on('[data-event-type]','change',e=>{if(e.target.value==='生日')d.q('[data-event-repeat]').checked=true;});
  d.element.addEventListener('click',e=>{
   const b=e.target.closest('[data-event-edit]');
   if(b){edit(L.store.get('cal',b.dataset.eventEdit));d.q('[data-event-title]').focus();return;}
   const del=e.target.closest('[data-event-delete]');
   if(del)L.run(async()=>{
    const id=del.dataset.eventDelete,row=L.store.get('cal',id);
    if(!row)return;
    if(!await L.confirm('删除事件','确定删除「'+(row['标记标题']||'该事件')+'」吗？','删除',true))return;
    await L.store.remove('cal',id);
    if(editing&&C.id(editing)===id)edit(null);
    paint();L.render();L.toast('事件已删除');
   },del);
  });
  d.on('[data-event-form]','submit',e=>{
   e.preventDefault();L.run(async()=>{
    const title=d.q('[data-event-title]').value.trim(),type=d.q('[data-event-type]').value;
    if(!title||!eventTypes.includes(type))throw Error('请填写事件名称');
    const props={'标记日期':{date:editing?.['标记日期']||date+'T00:00:00Z'},'标记类型':{select:type},'标记标题':{text:title},'每年重复':{checkbox:d.q('[data-event-repeat]').checked}};
    if(editing)await L.store.patch('cal',C.id(editing),props,editing);else await L.store.add('cal',props);
    edit(null);paint();L.toast('事件已保存');
   },d.q('[data-event-save]'));
  });
  paint();
 }});
 return dialog;
};
})();
