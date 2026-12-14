/* Sites-only settings reuse the original OneDay dialog and existing navigation. */
(function(){'use strict';if(!window.__ONEDAY_SITES__)return;
const L=window.OneDayLite,{C}=L,E=C.esc,db=window.__SMART_PAGE__.database;
const names={tasks:'任务',notes:'笔记',logs:'时间日志',tags:'标签',links:'标签关联',sets:'设置',cal:'日历标记'};
L.openCloudImport=function(){
 const input=document.createElement('input');input.type='file';input.accept='.json,application/json';
 input.onchange=async()=>{const file=input.files?.[0];if(!file)return;if(file.size>128*1024*1024)return L.toast('备份文件请不超过 128 MB',null,true);
  try{if(L.store.state.pending)throw Error('还有内容正在保存，请等保存完成后导入');const backup=JSON.parse(await file.text());L.toast('正在检查备份和云端记录…');const preview=await db.previewImport(backup);let busy=false;
   const rows=Object.entries(preview.counts).map(([key,n])=>'<div class="settings-line"><span>'+E(names[key]||key)+'</span><strong>'+n+'</strong></div>').join('');
   const conflict=preview.conflicts.length?'<div class="callout danger-text" role="alert">发现 '+preview.conflicts.length+' 条同 ID、不同内容的记录。为保留已有内容，本次导入已阻止。<br>'+preview.conflicts.slice(0,4).map(r=>E((names[r.table]||r.table)+'：'+r.title)).join('<br>')+'</div>':'';
   const d=L.dialog({title:'导入已有 OneDay 备份',body:'<p class="hint">'+E(file.name)+'</p>'+rows+'<div class="callout" style="margin-top:14px">新增 <strong>'+preview.added+'</strong> 条 · 相同记录跳过 <strong>'+preview.skipped+'</strong> 条。已有记录不会被覆盖。</div>'+conflict+'<p class="hint" style="margin-top:14px">附件链接按原样保留。JSON 中的附件清单不包含文件本身，也不会把旧附件重新上传到这里。</p><p class="hint" id="importProgress" aria-live="polite"></p>',footer:'<button class="button" id="importCancel">取消</button><button class="button primary" id="importConfirm" '+(preview.conflicts.length?'disabled':'')+'>合并导入</button>',onClose:()=>{if(busy){d.error('正在导入，请等待结果；关闭页面可能中断当前批次。');return false;}},onMount:d=>{
    d.on('#importCancel','click',()=>d.close());d.on('#importConfirm','click',async e=>{if(busy)return;busy=true;e.currentTarget.disabled=true;d.q('#importCancel').disabled=true;d.q('#importProgress').textContent='正在与云端核对…';
     try{const result=await db.importBackup(backup,p=>d.q('#importProgress').textContent='已处理 '+p.done+' / '+p.total+' 条');await L.store.read();busy=false;d.close(true);L.toast('导入完成：新增 '+result.imported+' 条，相同记录跳过 '+result.skipped+' 条');}
     catch(err){busy=false;d.error(err);d.q('#importConfirm').disabled=false;d.q('#importCancel').disabled=false;}
    });
   }});
  }catch(e){L.handleError(e);}
 };input.click();
};
L.exportCloudBackup=async()=>{
 if(L.store.state.pending)throw Error('内容正在保存，请等确认后再备份');const backup=await db.exportBackup();L.download('OneDay-Sites-完整记录-'+C.localDay()+'.json',JSON.stringify(backup,null,2),'application/json');L.toast('已从云端导出完整记录与附件清单');
};
})();
