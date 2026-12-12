(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root&&root.OneDayLite){root.OneDayLite.calendarMeta=api;api.install(root.OneDayLite);}
})(typeof window!=='undefined'?window:null,function(){
 'use strict';
 // State Council arrangements are intentionally explicit and year-scoped.
 const ranges=[
  ['2025-01-01','2025-01-01','元旦'],['2025-01-28','2025-02-04','春节'],['2025-04-04','2025-04-06','清明节'],['2025-05-01','2025-05-05','劳动节'],['2025-05-31','2025-06-02','端午节'],['2025-10-01','2025-10-08','国庆中秋'],
  ['2026-01-01','2026-01-03','元旦'],['2026-02-15','2026-02-23','春节'],['2026-04-04','2026-04-06','清明节'],['2026-05-01','2026-05-05','劳动节'],['2026-06-19','2026-06-21','端午节'],['2026-09-25','2026-09-27','中秋节'],['2026-10-01','2026-10-07','国庆节']
 ];
 const workdays=new Set(['2025-01-26','2025-02-08','2025-04-27','2025-09-28','2025-10-11','2026-01-04','2026-02-14','2026-02-28','2026-05-09','2026-09-20','2026-10-10']);
 const terms=['小寒','大寒','立春','雨水','惊蛰','春分','清明','谷雨','立夏','小满','芒种','夏至','小暑','大暑','立秋','处暑','白露','秋分','寒露','霜降','立冬','小雪','大雪','冬至'];
 const termDays={2025:[5,20,3,18,5,20,4,20,5,21,5,21,7,22,7,23,7,23,8,23,7,22,7,21],2026:[5,20,4,18,5,20,5,20,5,21,5,21,7,23,7,23,7,23,8,23,7,22,7,22],2027:[5,20,4,19,6,21,5,20,6,21,6,21,7,23,8,23,8,23,8,23,7,22,7,22]};
 function valid(date){if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;const d=new Date(date+'T00:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===date;}
 function holiday(date){if(!valid(date))return null;if(workdays.has(date))return {kind:'workday',text:'调休上班'};const r=ranges.find(x=>date>=x[0]&&date<=x[1]);return r?{kind:'holiday',text:r[2]}:null;}
 function solarTerm(date){if(!valid(date))return '';const year=Number(date.slice(0,4)),month=Number(date.slice(5,7)),day=Number(date.slice(8)),list=termDays[year];if(!list)return '';const index=(month-1)*2;return list[index]===day?terms[index]:list[index+1]===day?terms[index+1]:'';}
 function lunar(date,formatter){if(!valid(date))return '';try{if(arguments.length<2)formatter=new Intl.DateTimeFormat('zh-CN-u-ca-chinese',{month:'long',day:'numeric',timeZone:'Asia/Shanghai'});if(!formatter||typeof formatter.formatToParts!=='function'||(typeof formatter.resolvedOptions==='function'&&formatter.resolvedOptions().calendar!=='chinese'))return '';const parts=formatter.formatToParts(new Date(date+'T04:00:00Z')),month=parts.find(p=>p.type==='month'),day=parts.find(p=>p.type==='day'),n=Number(day&&day.value);if(!month||!Number.isInteger(n)||n<1||n>30)return '';if(n===1)return month.value;const names=['','初一','初二','初三','初四','初五','初六','初七','初八','初九','初十','十一','十二','十三','十四','十五','十六','十七','十八','十九','二十','廿一','廿二','廿三','廿四','廿五','廿六','廿七','廿八','廿九','三十'];return names[n];}catch(e){return '';}}
 function compactMarker(kind){return {holiday:'休',workday:'班',weekend:'周',leave:'假',custom:'标'}[kind]||'';}
 function weekWeights(days,today){const row=Math.floor(days.indexOf(today)/7);return Array.from({length:Math.ceil(days.length/7)},(_,i)=>i===row?'minmax(76px,1.14fr)':'minmax(68px,1fr)').join(' ');}
 function weatherParticles(weather){
  const kinds=weather==='雨雪'?['rain','snow']:weather==='下雪'?['snow']:weather==='下雨'?['rain']:[];
  if(!kinds.length)return '';
  const count=kinds.length===2?8:6;
  const particles=Array.from({length:count},(_,i)=>{
   const kind=kinds[i%kinds.length],snow=kind==='snow',speed=snow?3.6+Math.random()*2.5:0.9+Math.random()*0.8;
   const x=(i+0.2+Math.random()*0.6)*100/count,size=snow?4+Math.random()*3:7+Math.random()*7;
   const drift=snow?Math.random()*16-8:3+Math.random()*6,phase=Math.random();
   return '<i class="calendar-particle '+kind+'" style="--start:'+x.toFixed(2)+'%;--fall:'+speed.toFixed(2)+'s;--delay:'+(-speed*phase).toFixed(2)+'s;--size:'+size.toFixed(1)+'px;--drift:'+drift.toFixed(1)+'px;--rest:'+(14+phase*72).toFixed(1)+'%;--opacity:'+(0.38+Math.random()*0.34).toFixed(2)+'"></i>';
  }).join('');
  return '<div class="calendar-weather" aria-hidden="true">'+particles+'</div>';
 }
 function install(L){const C=L.C,E=C.esc;
  L.renderCalendar=function(rows){const ds=L.UI.date,today=C.localDay(),days=C.monthDays(ds),weights=weekWeights(days,today),currentWeek=Math.floor(days.indexOf(today)/7),dow=['一','二','三','四','五','六','日'];
   const planning=L.dayPlanningEnabled?.();
   L.loadCalendarWeather?.(days[0]);
   if(days.at(-1).slice(0,7)!==days[0].slice(0,7))L.loadCalendarWeather?.(ds);
   if(days.at(-1).slice(0,7)!==ds.slice(0,7))L.loadCalendarWeather?.(days.at(-1));
   const all=L.tasks(),byTask=C.indexLogs(L.store.data.logs),worked=C.workDays(L.store.data.notes||[]);
   const cells=days.map((date,index)=>{const start=new Date(date+'T00:00:00').getTime(),end=new Date(C.plusDays(date,1)+'T00:00:00').getTime(),sum=C.summary(all,byTask,Date.now(),[start,end]),ms=sum.unique,pct=Math.max(0,Math.min(100,ms/(8*60*60*1000)*100)),timed=new Set(sum.rows.map(row=>C.id(row.task))),count=rows.filter(t=>planning?C.dayLane(t,date,today,timed.has(C.id(t))||worked.get(date)?.has(C.id(t))):C.onDay(t,date)).length;
    const thisWeek=Math.floor(index/7)===currentWeek,weekStart=thisWeek&&index%7===0,weather=L.dayWeather?.(date)?.label,events=(L.userDayEvents?.(date)||[]).map(row=>row['标记标题']),eventNames=events.join('、');
    const user=C.calendarLabel(date,L.store.data.cal),official=holiday(date),label=user.kind!=='none'&&user.kind!=='weekend'?user:official||user,term=solarTerm(date),moon=lunar(date),details=[thisWeek?'本周':'',label.text,term,moon,weather,eventNames].filter(Boolean).join(' · '),classes=['day','marker-'+label.kind,date.slice(0,7)!==ds.slice(0,7)?'other':'',date===ds?'selected':'',date===today?'today':'',date<today?'past':date>today?'future':'',thisWeek?'current-week':''].filter(Boolean).join(' ');
    return '<div class="'+classes+'" role="gridcell" tabindex="0" data-act="day" data-date="'+date+'" data-marker-kind="'+E(label.kind)+'" aria-selected="'+(date===ds)+'" aria-label="'+date+'，'+E(details)+'，'+count+' 项任务，执行 '+E(C.duration(ms))+'" style="--water:'+pct.toFixed(1)+'%">'
      +'<div class="day-water-fill" data-exec-ms="'+ms+'" title="执行 '+E(C.duration(ms))+'"></div>'+weatherParticles(weather)+'<div class="day-heading">'
      +(label.kind!=='none'?'<span class="day-marker '+E(label.kind)+'" title="'+E(label.text)+'"><span class="calendar-marker-full">'+E(label.text)+'</span><span class="calendar-marker-compact">'+E(compactMarker(label.kind))+'</span></span>':'')
      +(weekStart?'<span class="calendar-current-label">本周</span>':date===today?'<span class="calendar-today-icon" title="今天" aria-label="今天">'+L.icon('today',12)+'</span>':'')+'<span class="day-number">'+Number(date.slice(8))+'</span></div>'
      +(events.length?'<div class="calendar-day-events" aria-hidden="true">'+events.slice(0,2).map(title=>'<span class="calendar-event-mark" title="'+E(title)+'">'+E(title)+'</span>').join('')+'</div>':'')
      +'<div class="calendar-day-meta"><div class="calendar-day-details"><div class="calendar-lunar" title="'+E([term,moon].filter(Boolean).join(' · '))+'">'+E(term||moon)+'</div>'
      +(['holiday','workday'].includes(label.kind)?'<div class="calendar-holiday-caption" aria-hidden="true">'+E(label.text)+'</div>':'')+'</div>'
      +'<div class="calendar-day-counts" aria-hidden="true">'+(events.length>1?'<span class="calendar-event-more" title="'+E(eventNames)+'">'+(events.length>2?'<span class="calendar-more-desktop">+'+(events.length-2)+'</span>':'')+'<span class="calendar-more-mobile">+'+(events.length-1)+'</span></span>':'')+'<span class="calendar-task-count'+(count?'':' empty')+'" title="'+count+' 项任务">'+count+' 项</span></div></div></div>';}).join('');
   return '<div class="calendar-layout"><section class="calendar-main"><i class="calendar-reflection" aria-hidden="true"></i><div class="weekdays">'+dow.map((x,i)=>'<span class="'+(i>4?'weekend':'')+'">周'+x+'</span>').join('')+'</div><div class="month-grid calendar-weighted" role="grid" aria-label="'+ds.slice(0,7)+'月历" style="--weeks:'+days.length/7+';--calendar-rows:'+weights+'">'+cells+'</div></section></div>';
  };
 }
 return {holiday,solarTerm,lunar,weekWeights,install};
});
